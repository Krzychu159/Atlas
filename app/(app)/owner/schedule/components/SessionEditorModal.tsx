"use client";

import { compactFieldLabelClassName } from "@/app/components/ui/field-density";
import { ModalOverlay } from "@/app/components/ui/modal";
import SessionToggle from "@/app/components/schedule/SessionToggle";
import SessionAccordion from "@/app/components/schedule/SessionAccordion";
import { groupSeatsLabel, isConsultationSession, isGroupTraining } from "@/app/lib/group-sessions";
import { userTrainingType, getSessionTrainingTypeValue } from "@/app/lib/user-messages";
import GroupSessionDetails from "@/app/components/schedule/GroupSessionDetails";
import LeadPicker from "@/app/components/leads/LeadPicker";
import SessionLeadContact from "@/app/components/leads/SessionLeadContact";
import type { SessionLead } from "@/app/lib/owner/leads";
import BookingThresholdField from "@/app/components/schedule/BookingThresholdField";
import { NativeDateInput } from "@/app/components/ui/native-date-input";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/app/components/ui/confirm-dialog";
import { PaymentPagination } from "@/app/components/payments/PaymentPagination";
import { getErrorMessage } from "@/app/lib/backend";
import { Button } from "@/app/components/ui/button";
import { CustomSelect } from "@/app/components/ui/custom-select";
import type { Client } from "@/app/lib/owner/clients";
import type { Location } from "@/app/lib/owner/locations";
import type { SessionRecurrence } from "@/app/lib/owner/sessions";
import type { Trainer } from "@/app/lib/owner/trainers";
import { OwnerRemoteSelect } from "../../components/OwnerRemoteSelect";
import {
  getClientDisplayName,
  getSuggestedSessionTitle,
  isActiveClientForSession,
  matchesClientSearch,
  normalizeSearch,
} from "../client-utils";
import { toDateTimeLocalValue } from "../date-utils";
import { sessionBillingTypeOptions, sessionTypeOptions, statusOptions } from "../options";
import {
  getDefaultFormValues,
  generatePublicSessionSlug,
  getSessionStatusLabel,
  getSessionTitle,
  isConsultationForm,
} from "../session-utils";
import type { ParticipantCorrection, SessionEditorSession, SessionFormValues } from "../types";
import SessionCorrectionHistory from "./SessionCorrectionHistory";
import { CorrectionParticipantRows, SessionCorrectionPanel } from "./SessionCorrectionPanel";
import GroupEnrollmentsSection from "./GroupEnrollmentsSection";
import SessionSettlementAlert, { type SessionSettlementAlertProps } from "./SessionSettlementAlert";

export default function SessionEditorModal({
  open,
  session,
  anchorDate,
  defaultStartAt,
  defaultEndAt,
  defaultLocationId,
  trainers,
  locations,
  clients,
  loadClientOptions,
  defaultTrainerId,
  defaultLead,
  trainerAccess = false,
  allowPublicSessions = false,
  allowRecurringSessions = false,
  allowCorrectionHistory = false,
  isSaving,
  saveError,
  settlementError,
  onDelete,
  onSyncOutlook,
  onClose,
  onSubmit,
  onGroupEnrollmentChanged,
}: {
  open: boolean;
  session: SessionEditorSession | null;
  anchorDate: Date;
  defaultStartAt?: Date | null;
  /** With `defaultStartAt`: the end picked together with it (otherwise one hour later). */
  defaultEndAt?: Date | null;
  defaultLocationId?: number | null;
  trainers: Trainer[];
  locations: Location[];
  clients: Client[];
  loadClientOptions?: (search: string, page: number, locationId: number, signal: AbortSignal) => Promise<{ items: Client[]; totalCount: number; totalPages: number }>;
  defaultTrainerId?: number | null;
  defaultLead?: SessionLead | null;
  trainerAccess?: boolean;
  allowPublicSessions?: boolean;
  allowRecurringSessions?: boolean;
  allowCorrectionHistory?: boolean;
  isSaving: boolean;
  saveError?: string | null;
  settlementError?: SessionSettlementAlertProps | null;
  onDelete?: () => void;
  onSyncOutlook?: () => void;
  onClose: () => void;
  onSubmit: (values: SessionFormValues, recurrence?: SessionRecurrence) => void;
  onGroupEnrollmentChanged?: () => Promise<void>;
}) {
  const ownerCorrection = !trainerAccess && session?.status === "Completed" && session.canEdit !== false;
  const correctionAllowsParticipants = ownerCorrection && !isConsultationSession(session);
  const getInitialValues = (): SessionFormValues => {
    const initial = getDefaultFormValues({
      session,
      date: anchorDate,
      startAt: defaultStartAt,
      endAt: defaultEndAt,
      defaultLocationId,
      trainers: trainers.filter(trainer => trainer.status !== "Inactive"),
      locations,
      defaultTrainerId,
    });
    if (!session && defaultLead && !trainerAccess) {
      initial.plannedSessionType = "Consultation";
      initial.leadId = String(defaultLead.id);
    }
    return ownerCorrection ? { ...initial, correctionMode: correctionAllowsParticipants ? "participants" : "details" } : initial;
  };
  const [values, setValues] = useState<SessionFormValues>(getInitialValues);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [countsAgainstPackage, setCountsAgainstPackage] = useState(true);
  const [groupEnrollmentBusy, setGroupEnrollmentBusy] = useState(false);
  const [sessionsCharged, setSessionsCharged] = useState("1");
  const [repeat, setRepeat] = useState(false);
  const [frequency, setFrequency] = useState<SessionRecurrence["frequency"]>("Weekly");
  const [interval, setInterval] = useState("1");
  const [daysOfWeek, setDaysOfWeek] = useState<string[]>([]);
  const [ending, setEnding] = useState("count");
  const [occurrencesCount, setOccurrencesCount] = useState("12");
  const [endDate, setEndDate] = useState("");
  const [clientSearch, setClientSearch] = useState("");
  const [isSlugEdited, setIsSlugEdited] = useState(
    Boolean(session?.publicSlug),
  );
  const [isTitleEdited, setIsTitleEdited] = useState(() =>
    Boolean(session?.title),
  );

  const [clientPage, setClientPage] = useState(1);
  const [remoteClients, setRemoteClients] = useState<Client[]>([]);
  const [remoteTotal, setRemoteTotal] = useState(0);
  const [remoteKey, setRemoteKey] = useState("");
  const [clientLoadError, setClientLoadError] = useState<string | null>(null);
  const [clientAttempt, setClientAttempt] = useState(0);
  const consultationForm = isConsultationForm(values);
  const isGroupForm = !consultationForm && isGroupTraining({ ...session, isPubliclyBookable: values.isPubliclyBookable, plannedSessionType: values.plannedSessionType });
  const selectedLocationId = Number(values.locationId) || null;
  const needsLocation = Boolean(loadClientOptions) && !selectedLocationId;
  const clientLoadKey = JSON.stringify([open, selectedLocationId, isGroupForm, clientSearch.trim(), clientPage, clientAttempt]);
  const clientsLoading = Boolean(loadClientOptions) && !needsLocation && remoteKey !== clientLoadKey;
  useEffect(() => {
    if (!open || !loadClientOptions || isGroupForm || consultationForm || !selectedLocationId) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      loadClientOptions(clientSearch.trim(), clientPage, selectedLocationId, controller.signal).then(data => {
        if (controller.signal.aborted) return;
        if (clientPage > Math.max(1, data.totalPages)) { setClientPage(Math.max(1, data.totalPages)); return; }
        setRemoteClients(data.items); setRemoteTotal(data.totalCount); setClientLoadError(null); setRemoteKey(clientLoadKey);
      }).catch(error => {
        if (!controller.signal.aborted) { setRemoteClients([]); setClientLoadError(getErrorMessage(error, "Nie udało się pobrać klientów.")); setRemoteKey(clientLoadKey); }
      });
    }, clientSearch.trim() ? 300 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, loadClientOptions, isGroupForm, consultationForm, selectedLocationId, clientSearch, clientPage, clientLoadKey]);

  if (!open) return null;

  const readOnly = session?.canEdit === false || (trainerAccess && session != null && session.canEdit !== true);
  const correctionMode = ownerCorrection ? values.correctionMode ?? "details" : null;
  // During a participants or "not held" correction the other session data stays as it was.
  const detailsLocked = correctionMode === "participants" || correctionMode === "not-held";
  const correctingParticipants = correctionMode === "participants";
  const participantsLocked = correctionMode === "details" || correctionMode === "not-held";
  const ownerGroupSession = !trainerAccess && !consultationForm && session != null && (session.isGroupSession === true || isGroupTraining(session));
  const droppedParticipants = consultationForm && session != null && !isConsultationSession(session) ? session.participants?.length ?? 0 : 0;
  const billingType = values.actualSessionType ?? getSessionTrainingTypeValue(session || {});
  const billingTypeOptions = sessionBillingTypeOptions.some(option => option.value === billingType)
    ? sessionBillingTypeOptions
    : [{ value: billingType, label: billingType ? userTrainingType(billingType, "Obecny typ rozliczenia") : "Wybierz typ rozliczenia" }, ...sessionBillingTypeOptions];
  // A trainer's series may contain only individual and semi sessions.
  const trainerSeries = trainerAccess && allowRecurringSessions && !session && repeat;
  const allTypeOptions = sessionTypeOptions.some(option => option.value === values.plannedSessionType) ? sessionTypeOptions : [...sessionTypeOptions, { value: values.plannedSessionType, label: userTrainingType(values.plannedSessionType, "Obecny rodzaj zajęć") }];
  const typeOptions = values.leadId ? allTypeOptions.filter(option => option.value === "Consultation") : trainerSeries ? allTypeOptions.filter(option => option.value !== "Group") : allTypeOptions;
  const trainerOptions = trainers.filter(trainer => trainer.status !== "Inactive" || trainer.id === session?.trainerId).map((trainer) => ({
    value: String(trainer.id),
    label: trainer.fullName || `${trainer.firstName} ${trainer.lastName}`,
  }));
  const locationOptions = locations.map((location) => ({
    value: String(location.id),
    label: location.name || location.city || `Lokalizacja ${location.id}`,
  }));
  const selectedClientIds = new Set(values.participantIds);
  const selectedTrainerId = Number(values.trainerId);
  const selectedTrainer = trainers.find(
    (trainer) => trainer.id === selectedTrainerId,
  );
  const outlookCategoryPlaceholder =
    selectedTrainer?.outlookCategoryName?.trim() || "Np. Trening personalny, Opłacone";
  const clientQuery = normalizeSearch(clientSearch);
  const clientChoices = loadClientOptions ? (clientsLoading ? [] : [...(needsLocation ? [] : remoteClients), ...clients.filter(client => selectedClientIds.has(String(client.id)) && (needsLocation || !remoteClients.some(item => item.id === client.id)))]) : clients;
  const activeClients = clientChoices.filter(
    (client) =>
      trainerAccess || selectedClientIds.has(String(client.id)) ||
      isActiveClientForSession(client),
  );
  const orderedClients = [...activeClients].sort((first, second) => {
    const firstSelected = selectedClientIds.has(String(first.id));
    const secondSelected = selectedClientIds.has(String(second.id));

    if (firstSelected !== secondSelected) return firstSelected ? -1 : 1;

    const firstSameTrainer = first.trainerId === selectedTrainerId;
    const secondSameTrainer = second.trainerId === selectedTrainerId;

    if (firstSameTrainer !== secondSameTrainer) {
      return firstSameTrainer ? -1 : 1;
    }

    return getClientDisplayName(first).localeCompare(
      getClientDisplayName(second),
      "pl",
    );
  });
  const visibleClients = loadClientOptions ? orderedClients : orderedClients.filter(client => matchesClientSearch(client, clientQuery));

  function updateValue(
    key: Exclude<
      keyof SessionFormValues,
      "participantIds" | "isPubliclyBookable" | "participantsEdited"
    >,
    value: string,
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function updateStartAt(value: string) {
    setValues((current) => ({
      ...current,
      startAt: value,
      endAt: session ? current.endAt : getOneHourLaterDateTimeLocal(value) || current.endAt,
      publicSlug:
        current.isPubliclyBookable && !isSlugEdited
          ? generatePublicSessionSlug(current.title, value)
          : current.publicSlug,
    }));
  }

  function updateTitle(value: string) {
    setIsTitleEdited(true);
    setValues((current) => ({
      ...current,
      title: value,
      publicSlug:
        current.isPubliclyBookable && !isSlugEdited
          ? generatePublicSessionSlug(value, current.startAt)
          : current.publicSlug,
    }));
  }

  function updateSessionType(value: string) {
    if (values.leadId && value !== "Consultation") return;
    setValues(current => isConsultationForm({ plannedSessionType: value })
      // A consultation has no clients: clear the selection so nothing is booked by accident.
      ? { ...current, plannedSessionType: value, isPubliclyBookable: false, participantIds: [], participantsEdited: Boolean(session?.participants?.length) || current.participantsEdited }
      : { ...current, plannedSessionType: value, isPubliclyBookable: value === "Group" && current.isPubliclyBookable });
  }

  function togglePublicSession(checked: boolean) {
    setValues((current) => ({
      ...current,
      isPubliclyBookable: checked,
      plannedSessionType: checked ? "Group" : current.plannedSessionType,
      status: checked ? current.status || "Planned" : current.status,
      publicSlug:
        checked && !isSlugEdited
          ? generatePublicSessionSlug(current.title, current.startAt)
          : current.publicSlug,
    }));
  }

  // Switching the kind of correction drops edits that belong to another kind, so they are never mixed.
  function changeCorrectionMode(mode: NonNullable<SessionFormValues["correctionMode"]>) {
    setValues(current => ({
      ...getInitialValues(),
      correctionMode: mode,
      correctionReason: current.correctionReason,
      status: mode === "not-held" ? "Cancelled" : "Completed",
    }));
  }

  function updateParticipantCorrection(clientId: string, correction: ParticipantCorrection) {
    setValues(current => ({ ...current, participantsEdited: true, participantCorrections: { ...current.participantCorrections, [clientId]: correction } }));
  }

  function removeCorrectionParticipant(clientId: string) {
    setValues(current => ({ ...current, participantsEdited: true, participantIds: current.participantIds.filter(id => id !== clientId) }));
  }

  function participantName(clientId: string) {
    const participant = session?.participants?.find(item => String(item.clientId) === clientId);
    const client = [...remoteClients, ...clients].find(item => String(item.id) === clientId);
    return participant?.clientFullName || (client ? getClientDisplayName(client) : `Klient #${clientId}`);
  }

  function toggleParticipant(clientId: string) {
    if (participantsLocked) return;
    if ((isGroupForm || consultationForm) && !correctingParticipants) return;
    setValues((current) => {
      const participantIds = current.participantIds.includes(clientId)
        ? current.participantIds.filter((id) => id !== clientId)
        : [...current.participantIds, clientId];
      const suggestedTitle = getSuggestedSessionTitle(participantIds, clients);

      return {
        ...current,
        participantIds,
        participantsEdited: true,
        title:
          !session && !isTitleEdited && !current.isPubliclyBookable
            ? suggestedTitle
            : current.title,
      };
    });
  }

  return (
    <ModalOverlay onClose={groupEnrollmentBusy || isSaving ? undefined : onClose} className="backdrop-blur-[4px] md:p-6">

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (isSaving || groupEnrollmentBusy || readOnly) return;
          onSubmit(trainerAccess ? { ...values, newParticipantCountsAgainstPackage: countsAgainstPackage, newParticipantSessionsCharged: sessionsCharged } : values, allowRecurringSessions && !session && repeat && !consultationForm ? {
            frequency,
            interval: Number(interval),
            daysOfWeek: frequency === "Weekly" ? daysOfWeek : [],
            occurrencesCount: ending === "count" ? Number(occurrencesCount) : null,
            endDate: ending === "date" ? endDate : null,
          } : undefined);
        }}
        role="dialog" aria-modal="true" aria-label={session ? "Szczegóły i edycja zajęć" : "Dodaj zajęcia"}
        className="atlas-session-editor relative z-10 flex max-h-[92vh] w-full max-w-[980px] flex-col overflow-hidden rounded-[var(--radius-xl)] bg-surface-container shadow-ambient"
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-5 md:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-label text-primary-light">
                {session ? "Szczegóły sesji" : "Nowa sesja"}
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold">
                {session ? getSessionTitle(session) : "Dodaj sesję do grafiku"}
              </h2>
              {session ? (
                <p className="mt-2 text-sm text-on-surface-variant">
                  ID #{session.id} · {getSessionStatusLabel(session.status)}
                </p>
              ) : null}
            </div>

            <button
              type="button"
              disabled={isSaving || groupEnrollmentBusy}
              onClick={onClose}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant transition hover:text-on-surface"
              aria-label="Zamknij"
            >
              <X size={20} />
            </button>
          </div>

          {readOnly ? <p className="mt-4 text-sm text-on-surface-variant">Te zajęcia są dostępne tylko do podglądu.</p> : null}
          {consultationForm ? <div className="mt-4 rounded-[var(--radius-lg)] bg-surface-container-low px-4 py-3 text-sm">
            <span className="mr-2 rounded-full bg-primary/15 px-3 py-1 font-semibold text-primary-light">Konsultacja</span>
            <span className="text-on-surface-variant">Konsultacja wlicza się do czasu pracy trenera. Możesz przypisać do niej leada.</span>
            {droppedParticipants > 0 ? <p role="alert" className="mt-2 text-warning-light">Po zapisaniu z zajęć zostaną usunięci uczestnicy ({droppedParticipants}).</p> : null}
          </div> : null}
          {isGroupForm ? <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full bg-primary/15 px-3 py-1 font-semibold text-primary-light">Grupowe</span>
            <span className="text-on-surface-variant">{session && isGroupTraining(session) ? groupSeatsLabel(session) : "Uczestników potwierdzisz po zapisaniu zajęć" + (values.publicCapacity ? " · limit " + values.publicCapacity : "")}</span>
            {session && isGroupTraining(session) && session.isFullyBooked ? <span className="text-on-surface-variant">Brak miejsc</span> : null}
          </div> : null}
          {correctionMode ? <SessionCorrectionPanel
            mode={correctionMode}
            values={values}
            allowParticipants={correctionAllowsParticipants}
            billingType={billingType}
            billingTypeOptions={billingTypeOptions}
            disabled={isSaving || groupEnrollmentBusy}
            onModeChange={changeCorrectionMode}
            onStatusChange={status => updateValue("status", status)}
            onReasonChange={value => updateValue("correctionReason", value)}
            onBillingTypeChange={consultationForm ? null : value => updateValue("actualSessionType", value)}
          /> : null}
          <fieldset disabled={isSaving || groupEnrollmentBusy || readOnly || detailsLocked} className="mt-4 grid min-w-0 gap-3 md:grid-cols-2">
            <Field label="Tytuł" className="md:col-span-2">
              <input
                value={values.title}
                required={!consultationForm && (trainerAccess || values.isPubliclyBookable)}
                onChange={(event) => updateTitle(event.target.value)}
                placeholder={
                  consultationForm
                    ? "Konsultacja"
                    : values.isPubliclyBookable
                    ? "Np. Full Body"
                    : values.participantIds.length
                      ? getSuggestedSessionTitle(values.participantIds, clients)
                      : "Np. Anna N + Dominik S"
                }
                className="h-11 w-full rounded-[var(--radius-lg)] md:h-10 bg-surface-container-low px-4 text-sm outline-none"
              />
            </Field>

            <Field label="Start">
              <NativeDateInput
                type="datetime-local"
                required
                value={values.startAt}
                onChange={(event) => updateStartAt(event.target.value)}
                className="h-11 w-full rounded-[var(--radius-lg)] md:h-10 bg-surface-container-low px-4 text-sm outline-none"
              />
            </Field>

            <Field label="Koniec">
              <NativeDateInput
                type="datetime-local"
                value={values.endAt}
                onChange={(event) => updateValue("endAt", event.target.value)}
                className="h-11 w-full rounded-[var(--radius-lg)] md:h-10 bg-surface-container-low px-4 text-sm outline-none"
              />
            </Field>

            {trainerAccess ? <Field label="Trener">
              <CustomSelect
                value={values.trainerId}
                options={
                  trainerOptions.length
                    ? trainerOptions
                    : [{ value: "", label: "Brak trenerów" }]
                }
                onChange={(value) => updateValue("trainerId", value)}
              />
            </Field> : <OwnerRemoteSelect
              kind="trainers"
              label="Trener"
              value={values.trainerId}
              initialName={values.trainerId === String(session?.trainerId) ? session?.trainerFullName || undefined : trainerOptions.find(trainer => trainer.value === values.trainerId)?.label}
              locationId={selectedLocationId}
              preserveInactiveTrainer={Boolean(session)}
              allowAll={false}
              onChange={value => updateValue("trainerId", value)}
            />}

            <Field label="Lokalizacja">
              <CustomSelect
                value={values.locationId}
                options={
                  locationOptions.length
                    ? locationOptions
                    : [{ value: "", label: "Brak lokalizacji" }]
                }
                onChange={(value) => { updateValue("locationId", value); setClientPage(1); }}
              />
            </Field>

            {ownerCorrection ? null : <Field label="Status">
              <CustomSelect
                value={values.status}
                options={trainerAccess ? statusOptions.filter(option => ["", "Planned", "Active", "Cancelled", session?.status, ...(consultationForm && session ? ["Completed"] : [])].includes(option.value)).map(option => option.value ? option : { ...option, label: "Wybierz status" }) : session?.status === "Completed" ? statusOptions.filter((option) => ["Completed", "Planned", "Cancelled"].includes(option.value)) : statusOptions}
                onChange={(value) => updateValue("status", value)}
              />
            </Field>}

            <Field label="Rodzaj zajęć">
              <CustomSelect value={values.plannedSessionType} options={typeOptions} onChange={updateSessionType} />
            </Field>
          </fieldset>
          {consultationForm ? trainerAccess ? <>
            <SessionLeadContact lead={session?.lead} trainerAccess />
            {session?.leadId || session?.lead ? <p className="mt-2 text-sm text-on-surface-muted">Leada przypisanego do konsultacji może zmienić właściciel studia.</p> : null}
          </> : <LeadPicker value={values.leadId ?? ""} initialLead={session?.lead ?? defaultLead} disabled={isSaving || readOnly || detailsLocked} onChange={value => updateValue("leadId", value)} /> : null}
          <div className="mt-4 space-y-3">
            {consultationForm ? null : ownerGroupSession && session && !correctingParticipants ? <GroupEnrollmentsSection key={session.id + ":" + session.locationId} session={session} canConfirm={!readOnly && !isSaving} onChanged={onGroupEnrollmentChanged} onBusyChange={setGroupEnrollmentBusy} /> : <SessionAccordion title="Uczestnicy" summary={values.participantIds.length + (readOnly || participantsLocked ? " osób" : " wybranych")}>
              {correctingParticipants && session ? <div className="mb-3"><CorrectionParticipantRows session={session} values={values} disabled={isSaving || groupEnrollmentBusy} nameFor={participantName} onChange={updateParticipantCorrection} onRemove={removeCorrectionParticipant} /></div> : null}
              {isGroupForm && !session ? <p className="mb-3 text-sm text-on-surface-variant">Dodaj zajęcia, aby zapisać uczestników.</p> : null}
              {!readOnly && !isGroupForm && !participantsLocked ? <fieldset disabled={isSaving || groupEnrollmentBusy} className="min-w-0 space-y-4">
            <div className="space-y-3">
              {!trainerAccess && session?.status === "Completed" && (
                <span className="mb-3 block text-xs text-on-surface-variant">
                  Wybierz klienta z listy, aby dopisać go do zrealizowanej sesji.
                </span>
              )}
              {trainerAccess && isGroupForm ? <span className="mb-3 block text-xs text-on-surface-variant">Możesz dodawać uczestników z listy swoich klientów.</span> : null}
              {isGroupForm && (
                <span className="mb-3 block text-xs text-on-surface-variant">
                  Możesz zapisać zajęcia bez klientów. Przy edycji istniejące
                  zapisy pozostaną bez zmian, dopóki nie zmienisz wyboru
                  uczestników.
                </span>
              )}
              {trainerAccess && session?.participants ? <div className="mb-3 max-h-40 space-y-2 overflow-y-auto overscroll-contain">
                {session.participants.filter(participant => !clients.some(client => client.id === participant.clientId)).map(participant => <div key={participant.clientId} className="flex items-center justify-between gap-3 rounded-[var(--radius-lg)] bg-surface-container-low px-3 py-2">
                  <span className="text-sm">{participant.clientFullName || "Uczestnik bez nazwy"}</span>
                  <Button type="button" variant="secondary" onClick={() => toggleParticipant(String(participant.clientId))}>{selectedClientIds.has(String(participant.clientId)) ? "Usuń z zajęć" : "Przywróć wybór"}</Button>
                </div>)}
              </div> : null}
              <div className="rounded-[var(--radius-lg)] bg-surface-container-low p-2">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-md)] bg-surface-container px-3">
                    <Search size={16} className="shrink-0 text-primary-light" />
                    <input
                      value={clientSearch}
                      maxLength={loadClientOptions ? 100 : undefined}
                      onChange={(event) => { setClientSearch(event.target.value); setClientPage(1); }}
                      aria-label="Szukaj uczestnika"
                      placeholder="Szukaj klienta..."
                      className="min-w-0 flex-1 rounded-[var(--radius-md)] px-3 py-2 text-sm outline-none placeholder:text-on-surface-muted"
                    />
                  </div>
                  <span className="shrink-0 rounded-full bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface-variant">
                    {values.participantIds.length} wybranych
                  </span>
                </div>

                {needsLocation ? <p className="mt-2 rounded-[var(--radius-md)] bg-surface-container px-4 py-3 text-sm text-on-surface-muted">Wybierz lokalizację, aby zobaczyć jej klientów.</p> : null}
                {clientsLoading && loadClientOptions ? <p role="status" className="p-3 text-sm text-on-surface-muted">Pobieranie klientów…</p> : clientLoadError && loadClientOptions && !needsLocation ? <div role="alert" className="p-3 text-sm text-on-surface-muted">{clientLoadError}<Button type="button" variant="secondary" onClick={() => setClientAttempt(value => value + 1)}>Spróbuj ponownie</Button></div> : activeClients.length ? (
                  visibleClients.length ? (
                    <div className="mt-2 grid max-h-[260px] gap-2 overflow-y-auto overscroll-contain md:grid-cols-2">
                      {visibleClients.map((client) => {
                        const clientId = String(client.id);
                        const selected = selectedClientIds.has(clientId);
                        const otherLocation = selected && selectedLocationId != null && client.locationId != null && client.locationId !== selectedLocationId;

                        return (
                          <button
                            key={client.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleParticipant(clientId)}
                            className={[
                              "flex min-w-0 items-center justify-between gap-3 rounded-[var(--radius-md)] border px-3 py-2 text-left transition",
                              selected
                                ? "border-primary/60 bg-primary/10 text-on-surface"
                                : "border-transparent bg-surface-container text-on-surface-variant hover:border-white/10 hover:text-on-surface",
                            ].join(" ")}
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold">
                                {getClientDisplayName(client)}
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-on-surface-muted">
                                {client.email ||
                                  client.phoneNumber ||
                                  "Brak kontaktu"}
                              </span>
                              {otherLocation ? <span className="mt-0.5 block truncate text-xs font-semibold text-warning-light">Z innego studia</span> : null}
                            </span>
                            <span
                              className={[
                                "shrink-0 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider",
                                selected
                                  ? "bg-primary text-on-primary"
                                  : "bg-surface-container-low text-on-surface-muted",
                              ].join(" ")}
                            >
                              {selected ? "Wybrany" : "Dodaj"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-2 rounded-[var(--radius-md)] bg-surface-container px-4 py-3 text-sm text-on-surface-muted">
                      Brak wyników.
                    </div>
                  )
                ) : needsLocation ? null : (
                  <div className="mt-2 rounded-[var(--radius-md)] bg-surface-container px-4 py-3 text-sm text-on-surface-muted">
                    {loadClientOptions ? "Brak aktywnych klientów w tej lokalizacji." : "Brak aktywnych klientów do przypisania."}
                  </div>
                )}
                {loadClientOptions && !needsLocation && !clientsLoading && !clientLoadError && remoteTotal > 25 ? <PaymentPagination page={clientPage} pageSize={25} totalItems={remoteTotal} onPageChange={setClientPage} itemLabel="klientów" ariaLabel="Strony wyboru klientów" /> : null}
              </div>
            </div>
            {trainerAccess ? <>

          {(!session || values.participantIds.some(id => !session.participants?.some(participant => participant.clientId === Number(id)))) && values.participantIds.length > 0 ? <fieldset className="min-w-0 md:col-span-2"><legend className="mb-2 text-label text-on-surface-muted">Rozliczenie wybranych uczestników</legend>
            <div className="rounded-[var(--radius-lg)] bg-surface-container-low p-4">
              <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={countsAgainstPackage} onChange={event => setCountsAgainstPackage(event.target.checked)} className="h-5 w-5 accent-primary" />Wejścia z pakietu</label>
              <label className="mt-3 block text-sm text-on-surface-variant">Liczba wejść na uczestnika<input type="number" min="0" step="1" required value={sessionsCharged} onChange={event => setSessionsCharged(event.target.value)} className="mt-2 h-11 w-full rounded-[var(--radius-lg)] md:h-10 bg-surface-container px-4 text-on-surface" /></label>
            </div>
          </fieldset> : null}
          </> : null}

              </fieldset> : null}
              {session && isGroupTraining(session) && readOnly ? <GroupSessionDetails key={session.id + ":" + session.updatedAt} session={session} trainerAccess={trainerAccess} participantsOnly showSummary={false} wrapParticipants={false} /> : session && isGroupTraining(session) ? <SessionAccordion title="Szczegóły zapisów" summary={session.bookedSeats != null ? session.bookedSeats + " zapisanych" : undefined}>
                <GroupSessionDetails key={session.id + ":" + session.updatedAt} session={session} trainerAccess={trainerAccess} participantsOnly showSummary={false} wrapParticipants={false} />
              </SessionAccordion> : null}
          {session && !isGroupTraining(session) && !correctingParticipants && session.participants?.length ? (
            <div className="mt-6 rounded-[var(--radius-lg)] bg-surface-container-low p-4">
              <p className="text-label text-on-surface-muted">Uczestnicy</p>
              <div className="mt-3 grid max-h-[260px] gap-2 overflow-y-auto overscroll-contain md:grid-cols-2">
                {session.participants.map((participant) => (
                  <div
                    key={participant.id}
                    className="rounded-[var(--radius-md)] bg-surface-container px-3 py-2"
                  >
                    <p className="text-sm font-semibold text-on-surface">
                      {participant.clientFullName ||
                        `Klient #${participant.clientId}`}
                    </p>
                    <p className="mt-1 text-xs text-on-surface-muted">
                      {participant.packageName || "Brak pakietu"} ·{" "}
                      {participant.sessionsCharged} ses.
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
            </SessionAccordion>}
            {!readOnly || values.note.trim() ? <SessionAccordion title="Opis zajęć" summary={values.note.trim() ? "Uzupełniony" : undefined}>
              <fieldset disabled={isSaving || groupEnrollmentBusy || readOnly || detailsLocked} className="min-w-0">
            <Field
              label={isGroupForm ? "Opis zajęć" : "Notatka"}
              className="md:col-span-2"
            >
              <AutoGrowTextarea
                value={values.note}
                onChange={(note) => updateValue("note", note)}
                rows={4}
                className="w-full resize-none overflow-hidden rounded-[var(--radius-lg)] bg-surface-container-low px-4 py-3 text-sm outline-none"
              />
            </Field>
              </fieldset>
            </SessionAccordion> : null}
            {isGroupForm && (!readOnly || values.eventRules.trim() || values.publicCapacity || values.isPubliclyBookable) ? <SessionAccordion title="Zasady uczestnictwa i rezerwacji">
              <fieldset disabled={isSaving || groupEnrollmentBusy || readOnly || detailsLocked} className="grid min-w-0 gap-4 md:grid-cols-2">
            {isGroupForm ? <>
              {!readOnly || values.publicCapacity ? <Field label={values.isPubliclyBookable ? "Limit uczestników" : "Limit uczestników (bez limitu: pozostaw puste)"}>
                <input type="number" min="1" step="1" required={values.isPubliclyBookable} value={values.publicCapacity} onChange={event => updateValue("publicCapacity", event.target.value)} className="h-11 w-full rounded-[var(--radius-lg)] md:h-10 bg-surface-container-lowest px-4 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
              </Field> : null}
              {!readOnly || values.eventRules.trim() ? <Field label="Zasady uczestnictwa" className="md:col-span-2">
                <textarea rows={4} value={values.eventRules} onChange={event => updateValue("eventRules", event.target.value)} className="w-full rounded-[var(--radius-lg)] bg-surface-container-lowest px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
              </Field> : null}
              {values.isPubliclyBookable && (!readOnly || values.registrationClosesBeforeMinutes !== "" || values.cancellationClosesBeforeMinutes !== "") ? <>
              <BookingThresholdField label="Zamknięcie zapisów przed rozpoczęciem" value={values.registrationClosesBeforeMinutes} onChange={value => updateValue("registrationClosesBeforeMinutes", value)} />
              <BookingThresholdField label="Anulowanie przed rozpoczęciem" value={values.cancellationClosesBeforeMinutes} onChange={value => updateValue("cancellationClosesBeforeMinutes", value)} />
              </> : null}
            </> : null}
              </fieldset>
            </SessionAccordion> : null}
            {!readOnly || values.outlookCategories.trim() || (session?.status === "Completed" && (session.actualSessionType || session.plannedSessionType)) || values.isPubliclyBookable ? <SessionAccordion title="Ustawienia dodatkowe">
              <fieldset disabled={isSaving || groupEnrollmentBusy || readOnly || detailsLocked} className="grid min-w-0 gap-4 md:grid-cols-2">
            {session?.status === "Completed" && !ownerCorrection && (
              <>
                {!readOnly ? <Field label="Powód korekty" className="md:col-span-2">
                  <textarea required value={values.correctionReason || ""} rows={2}
                    onChange={(event) => updateValue("correctionReason", event.target.value)}
                    className="w-full resize-none rounded-[var(--radius-lg)] bg-surface-container-low px-4 py-3 text-sm outline-none" />
                  <span className="mt-2 block text-xs text-on-surface-variant">Korekta dotyczy tylko tego wystąpienia sesji. Rozliczenie zostanie przeliczone przez system.</span>
                </Field> : null}
                {values.status === "Completed" && !consultationForm && (!readOnly || values.actualSessionType || session.actualSessionType || session.plannedSessionType) && (
                  <Field label="Typ rozliczenia" className="md:col-span-2">
                    <CustomSelect value={billingType} options={billingTypeOptions} onChange={value => updateValue("actualSessionType", value)} />
                  </Field>
                )}
              </>
            )}

            {!readOnly || values.outlookCategories.trim() ? <Field label="Kategorie Outlook" className="md:col-span-2">
              <input
                value={values.outlookCategories}
                onChange={(event) =>
                  updateValue("outlookCategories", event.target.value)
                }
                placeholder={outlookCategoryPlaceholder}
                className="h-11 w-full rounded-[var(--radius-lg)] md:h-10 bg-surface-container-low px-4 text-sm outline-none"
              />
            </Field> : null}

          {allowPublicSessions && !trainerSeries && isGroupForm && (!readOnly || values.isPubliclyBookable) && (
            <div className="md:col-span-2">
              <div className="rounded-[var(--radius-lg)] bg-surface-container-low p-4 md:col-span-2">
                <label className="flex cursor-pointer items-center justify-between gap-4">
                  <span>
                    <span className="block font-semibold">
                      Zajęcia publiczne
                    </span>
                    <span className="mt-1 block text-xs text-on-surface-variant">
                      Widoczne w publicznym grafiku. Klienci mogą zapisywać się
                      samodzielnie.
                    </span>
                  </span>
                  <SessionToggle label="Zajęcia publiczne" checked={values.isPubliclyBookable} disabled={isSaving || groupEnrollmentBusy || readOnly} onChange={togglePublicSession} />
                </label>
              </div>
            </div>
          )}
            {allowPublicSessions && values.isPubliclyBookable && (
              <>
                <Field label="Publiczny link">
                  <input
                    required
                    value={values.publicSlug}
                    onChange={(event) => {
                      setIsSlugEdited(true);
                      updateValue("publicSlug", event.target.value);
                    }}
                    placeholder="full-body-2026-09-10-18-00"
                    className="h-11 w-full rounded-[var(--radius-lg)] md:h-10 bg-surface-container-low px-4 text-sm outline-none"
                  />
                </Field>
              </>
            )}

          {allowRecurringSessions && !session && !consultationForm && (
            <div className="rounded-[var(--radius-lg)] bg-surface-container-low p-4 md:col-span-2">
              <label className="flex cursor-pointer items-center justify-between gap-4 font-semibold">
                Powtarzaj
                <SessionToggle label="Powtarzaj zajęcia" checked={repeat} disabled={isSaving || groupEnrollmentBusy || readOnly} onChange={checked => {
                  setRepeat(checked);
                  if (checked && trainerAccess) setValues(current => current.plannedSessionType === "Group" || current.isPubliclyBookable ? { ...current, plannedSessionType: "", isPubliclyBookable: false } : current);
                }} />
              </label>
              {trainerAccess ? <p className="mt-2 text-xs leading-5 text-on-surface-variant">Serie możesz tworzyć z treningów indywidualnych i semi. Zajęcia grupowe planuje właściciel studia. Seria zapisze się w Twoim kalendarzu Outlook.</p> : null}
              {repeat && (
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Field label="Częstotliwość">
                    <CustomSelect value={frequency}
                      options={[{ value: "Daily", label: "Codziennie" }, { value: "Weekly", label: "Co tydzień" }]}
                      onChange={(value) => setFrequency(value as SessionRecurrence["frequency"])} />
                  </Field>
                  <Field label={frequency === "Weekly" ? "Co ile tygodni" : "Co ile dni"}>
                    <input type="number" min="1" max="12" step="1" required value={interval}
                      onChange={(event) => setInterval(event.target.value)}
                      className="h-11 w-full rounded-[var(--radius-lg)] md:h-10 bg-surface-container px-4 text-sm outline-none" />
                  </Field>
                  {frequency === "Weekly" && (
                    <fieldset className="min-w-0 md:col-span-2">
                      <legend className="mb-2 text-label text-on-surface-muted">Dni tygodnia</legend>
                      <div className="flex flex-wrap gap-2">
                        {[["Monday", "Pon"], ["Tuesday", "Wt"], ["Wednesday", "Śr"], ["Thursday", "Czw"], ["Friday", "Pt"], ["Saturday", "Sob"], ["Sunday", "Niedz"]].map(([day, label]) => (
                          <label key={day} className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-md)] bg-surface-container px-3 py-3 text-sm">
                            <input type="checkbox" checked={daysOfWeek.includes(day)} className="accent-primary"
                              onChange={(event) => setDaysOfWeek((current) => event.target.checked ? [...current, day] : current.filter((item) => item !== day))} />
                            {label}
                          </label>
                        ))}
                      </div>
                      <p className="mt-2 text-xs text-on-surface-variant">Bez wyboru: dzień tygodnia daty rozpoczęcia.</p>
                    </fieldset>
                  )}
                  <Field label="Zakończenie">
                    <CustomSelect value={ending}
                      options={[{ value: "count", label: "Liczba wystąpień" }, { value: "date", label: "Data końcowa" }]}
                      onChange={setEnding} />
                  </Field>
                  {ending === "count" ? (
                    <Field label="Liczba wystąpień">
                      <input type="number" min="2" max="104" step="1" required value={occurrencesCount}
                        onChange={(event) => setOccurrencesCount(event.target.value)}
                        className="h-11 w-full rounded-[var(--radius-lg)] md:h-10 bg-surface-container px-4 text-sm outline-none" />
                    </Field>
                  ) : (
                    <Field label="Data końcowa (włącznie)">
                      <NativeDateInput type="date" required min={values.startAt.slice(0, 10)} value={endDate}
                        onChange={(event) => setEndDate(event.target.value)}
                        className="h-11 w-full rounded-[var(--radius-lg)] md:h-10 bg-surface-container px-4 text-sm outline-none" />
                    </Field>
                  )}
                </div>
              )}
            </div>
          )}

              </fieldset>
            </SessionAccordion> : null}
            {allowCorrectionHistory && !trainerAccess && session ? <SessionAccordion title="Historia">{() => <SessionCorrectionHistory sessionId={session.id} />}</SessionAccordion> : null}
          </div>
        </div>

        {settlementError ? <SessionSettlementAlert {...settlementError} /> : saveError ? <p role="alert" className="border-t border-white/5 bg-error-container/20 px-5 py-3 text-sm text-error-light md:px-6">{saveError}</p> : null}
        <div className="flex flex-col-reverse gap-3 border-t border-white/5 bg-surface-container px-5 py-4 sm:flex-row sm:justify-end md:px-6">
          {session && !readOnly && (onDelete || onSyncOutlook) ? <div className="flex flex-col-reverse gap-3 sm:mr-auto sm:flex-row">
            {onDelete ? <Button type="button" variant="ghost" icon={<Trash2 size={16} />} disabled={isSaving || groupEnrollmentBusy} onClick={() => setConfirmDelete(true)} className="text-error-light">Usuń sesję</Button> : null}
            {onSyncOutlook ? <Button type="button" variant="ghost" icon={<RefreshCw size={16} />} disabled={isSaving || groupEnrollmentBusy} onClick={onSyncOutlook}>Wyślij do Outlooka</Button> : null}
          </div> : null}
          <Button type="button" variant="secondary" disabled={isSaving || groupEnrollmentBusy} onClick={onClose}>
            Zamknij
          </Button>
          <Button
            type="submit"
            icon={session ? <Save size={16} /> : <Plus size={16} />}
            disabled={isSaving || groupEnrollmentBusy || readOnly}
          >
            {isSaving
              ? "Zapisywanie..."
              : correctionMode === "participants"
                ? "Zapisz korektę i przelicz wejścia"
                : correctionMode === "not-held"
                  ? values.status === "Planned" ? "Przywróć do zaplanowanych" : "Oznacz jako nieodbytą"
              : session
                ? "Zapisz zmiany"
                : repeat && allowRecurringSessions && !consultationForm
                  ? "Dodaj serię"
                  : consultationForm ? "Dodaj konsultację" : "Dodaj sesję"}
          </Button>
        </div>
      </form>
      {confirmDelete && session && onDelete ? (
        <ConfirmDialog
          title="Usunąć sesję z grafiku?"
          description="Sesja zniknie z grafiku i z kalendarza Outlook."
          confirmLabel="Usuń sesję"
          busyLabel="Usuwanie…"
          icon={<Trash2 size={20} />}
          tone="danger"
          busy={isSaving}
          onConfirm={() => { setConfirmDelete(false); onDelete(); }}
          onClose={() => setConfirmDelete(false)}
        />
      ) : null}
    </ModalOverlay>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={className}>
      <span className={`mb-1.5 block ${compactFieldLabelClassName}`}>
        {label}
      </span>
      {children}
    </label>
  );
}

function AutoGrowTextarea({
  value,
  onChange,
  rows,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  rows: number;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      rows={rows}
      className={className}
    />
  );
}

function getOneHourLaterDateTimeLocal(value: string) {
  if (!value) return null;

  const start = new Date(value);

  if (Number.isNaN(start.getTime())) return null;

  start.setHours(start.getHours() + 1);

  return toDateTimeLocalValue(start);
}
