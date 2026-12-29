"use client";

import { ApiError } from "@/app/lib/backend";
import { userMessage } from "@/app/lib/user-messages";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CircleAlert, Plus, RefreshCw } from "lucide-react";
import { useOwnerRead } from "../components/use-owner-read";
import { OwnerReadState } from "../components/OwnerReadState";
import { Button } from "@/app/components/ui/button";
import { getCurrentUser } from "@/app/lib/auth/current-user";
import { getClients, getOwnerClients, type Client } from "@/app/lib/owner/clients";
import {
  matchesOwnerLocationId,
  useOwnerLocationFilter,
} from "@/app/lib/owner/location-filter";
import { getLocations, type Location } from "@/app/lib/owner/locations";
import { getOutlookStatus } from "@/app/lib/owner/outlook";
import {
  createSession,
  deleteSession,
  getSession,
  syncSessionToOutlook,
  createSessionSeries,
  getOwnerSessions,
  updateSession,
  type OwnerSession,
  type SessionRecurrence,
} from "@/app/lib/owner/sessions";
import { getTrainers, type Trainer } from "@/app/lib/owner/trainers";
import { getOwnerLead, type SessionLead } from "@/app/lib/owner/leads";
import { DateNavigator, ScheduleModeSwitch, ViewSwitch, type ScheduleMode } from "./components/ScheduleControls";
import { OwnerAvailabilityView } from "./components/availability/OwnerAvailabilityView";
import type { TrainingDraft } from "./components/availability/ConsultationModal";
import { isIsoDate } from "@/app/lib/availability-time";
import ScheduleFilters, { countScheduleFilters, ScheduleFiltersToggle } from "./components/ScheduleFilters";
import { OutlookRequiredState } from "./components/ScheduleStates";
import { DaySchedule, WeekSchedule } from "./components/ScheduleViews";
import { completeConsultation, correctCompletedSession, correctionErrorMessage, isConsultationForm, sessionSettlementAlert } from "@/app/(app)/owner/schedule/session-utils";
import type { SessionSettlementAlertProps } from "./components/SessionSettlementAlert";
import { notifyNotificationsChanged } from "@/app/lib/notifications";
import OutlookIssuesPanel from "./components/OutlookIssuesPanel";
import { notifySessionCorrected, useSessionCorrectionRevision } from "@/app/lib/session-corrections";
import SessionEditorModal from "./components/SessionEditorModal";
import {
  addDays,
  getPeriod,
  startOfWeek,
  toDateInputValue,
} from "./date-utils";
import {
  matchesStatusFilter,
  sortSessions,
  toSessionPayload,
} from "./session-utils";
import type {
  ScheduleView,
  SessionFormValues,
  SessionStatusFilter,
} from "./types";
import { showOwnerError, showOwnerInfo, showOwnerSuccess } from "../components/owner-toast";

const EMPTY_TRAINERS: Trainer[] = [];
const EMPTY_LOCATIONS: Location[] = [];
const EMPTY_CLIENTS: Client[] = [];
const EMPTY_SESSIONS: OwnerSession[] = [];
const ISSUES_SECTION_ID = "problemy-z-kalendarzem";

// Links from availability notifications: ?mode=availability&week=yyyy-MM-dd.
function weekParamDate(value: string | null) {
  return isIsoDate(value) ? new Date(`${value}T12:00:00`) : null;
}

export default function SchedulePage() {
  const [view, setView] = useState<ScheduleView>("week");
  const { selectedLocationId } = useOwnerLocationFilter();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const mode: ScheduleMode = searchParams.get("mode") === "availability" ? "availability" : "sessions";
  const weekParam = searchParams.get("week");
  const [anchorDate, setAnchorDate] = useState(() => weekParamDate(weekParam) ?? new Date());
  const [availabilityRevision, setAvailabilityRevision] = useState(0);
  const appliedWeekParam = useRef(weekParam);
  useEffect(() => {
    if (appliedWeekParam.current === weekParam) return;
    appliedWeekParam.current = weekParam;
    const date = weekParamDate(weekParam);
    if (date) void Promise.resolve().then(() => { setAnchorDate(date); setView("week"); });
  }, [weekParam]);
  function setMode(next: ScheduleMode) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "availability") params.set("mode", "availability");
    else params.delete("mode");
    params.delete("week");
    const query = params.toString();
    router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
  }
  const outlook = useOwnerRead("outlook", getOutlookStatus, "Nie udało się sprawdzić połączenia z Outlookiem.");
  const connected = Boolean(outlook.data?.isConnected);
  const loadResources = useCallback(async (signal: AbortSignal) => {
    const [trainers, locations, clients, currentUser] = await Promise.all([
      getTrainers(signal), getLocations(signal), getClients(signal), getCurrentUser().catch(() => null),
    ]);
    const currentTrainer = trainers.find(trainer => trainer.status !== "Inactive" && (String(trainer.userId) === currentUser?.id || trainer.email.toLowerCase() === currentUser?.email.toLowerCase()));
    return { trainers, locations: locations.filter(item => item.isActive), clients, defaultTrainerId: currentTrainer?.id ?? null };
  }, []);
  const resources = useOwnerRead("schedule-resources", loadResources, "Nie udało się pobrać trenerów, klientów i lokalizacji.", 0, 0, connected);
  const trainers = resources.data?.trainers ?? EMPTY_TRAINERS;
  const locations = resources.data?.locations ?? EMPTY_LOCATIONS;
  const clients = resources.data?.clients ?? EMPTY_CLIENTS;
  const defaultTrainerId = resources.data?.defaultTrainerId ?? null;
  const [statusFilter, setStatusFilter] =
    useState<SessionStatusFilter>("without-cancelled");
  const [trainerFilter, setTrainerFilter] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilterCount = countScheduleFilters(statusFilter, trainerFilter);
  const [selectedSession, setSelectedSession] = useState<OwnerSession | null>(
    null,
  );
  const [createSessionDate, setCreateSessionDate] = useState(() => new Date());
  const [createSessionStartAt, setCreateSessionStartAt] = useState<Date | null>(null);
  // A training planned from a trainer's free time starts with that trainer, place and hours.
  const [createPreset, setCreatePreset] = useState<TrainingDraft | null>(null);
  const [createLead, setCreateLead] = useState<SessionLead | null>(null);
  const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
  const [pendingSessionId, setPendingSessionId] = useState<number | null>(null);
  const [isSavingSession, setIsSavingSession] = useState(false);
  const [sessionError, setSessionError] = useState<string | SessionSettlementAlertProps | null>(null);
  const [issueCount, setIssueCount] = useState<number | null>(null);
  const requestedSessionHandled = useRef<string | null>(null);
  const calendarRevision = useSessionCorrectionRevision();
  const [sessionRevision, setSessionRevision] = useState(0);

  const period = useMemo(() => getPeriod(view, anchorDate, mode === "availability"), [anchorDate, view, mode]);
  const scopedTrainers = useMemo(
    () =>
      trainers.filter((trainer) =>
        trainer.status !== "Inactive" && matchesOwnerLocationId(trainer, selectedLocationId),
      ),
    [selectedLocationId, trainers],
  );
  const availableTrainerIds = useMemo(() => trainers.filter(trainer => trainer.status !== "Inactive").map(trainer => trainer.id), [trainers]);
  const scopedLocations = useMemo(
    () =>
      selectedLocationId
        ? locations.filter((location) => location.id === selectedLocationId)
        : locations,
    [locations, selectedLocationId],
  );
  const loadClientOptions = useCallback(async (search: string, page: number, locationId: number, signal: AbortSignal) => {
    const result = await getOwnerClients({ page, pageSize: 25, search: search || undefined, locationId, isArchived: false, sort: "name" }, signal);
    return { items: result.items ?? [], totalCount: result.totalCount, totalPages: result.totalPages };
  }, []);
  const modalTrainers = useMemo(() => {
    const currentTrainer = trainers.find(
      (trainer) => trainer.id === defaultTrainerId && trainer.status !== "Inactive",
    );

    if (!currentTrainer) return scopedTrainers;

    return [
      currentTrainer,
      ...scopedTrainers.filter((trainer) => trainer.id !== currentTrainer.id),
    ];
  }, [defaultTrainerId, scopedTrainers, trainers]);
  const effectiveTrainerFilter = !trainerFilter || scopedTrainers.some(trainer => String(trainer.id) === trainerFilter) ? trainerFilter : "";
  const backendStatus = statusFilter === "all" || statusFilter === "without-cancelled" ? undefined : statusFilter;
  const sessionQuery = useMemo(() => ({ from: period.fromIso, to: period.toIso,
    trainerId: effectiveTrainerFilter ? Number(effectiveTrainerFilter) : undefined,
    locationId: selectedLocationId ?? undefined, status: backendStatus,
  }), [period.fromIso, period.toIso, effectiveTrainerFilter, selectedLocationId, backendStatus]);
  const readSessions = useCallback((signal: AbortSignal) => getOwnerSessions(sessionQuery, signal), [sessionQuery]);
  const sessionList = useOwnerRead(JSON.stringify(sessionQuery), readSessions, "Nie udało się pobrać sesji.", calendarRevision, 0, connected && mode === "sessions");
  const sessions = sessionList.data ?? EMPTY_SESSIONS;
  const isSessionsLoading = mode === "sessions" && sessionList.loading;
  const isResourcesLoading = resources.loading;
  const detailRead = useRef<AbortController | null>(null);
  useEffect(() => () => detailRead.current?.abort(), [sessionQuery]);
  async function loadSessions() {
    // Sessions also shape the availability view (busy time and free windows).
    setAvailabilityRevision((value) => value + 1);
    try { await sessionList.reload(); } catch { /* The section displays its read error. */ }
  }

  const visibleSessions = useMemo(
    () =>
      sortSessions(
        sessions.filter(
          (session) =>
            matchesOwnerLocationId(session, selectedLocationId) &&
            matchesStatusFilter(session, statusFilter),
        ),
      ),
    [selectedLocationId, sessions, statusFilter],
  );
  const weekDays = useMemo(() => {
    const weekStart = startOfWeek(anchorDate);

    return Array.from({ length: 6 }, (_, index) => addDays(weekStart, index));
  }, [anchorDate]);

  useEffect(() => {
    if (!trainerFilter) return;

    const selectedTrainerVisible = scopedTrainers.some(
      (trainer) => String(trainer.id) === trainerFilter,
    );

    if (!selectedTrainerVisible) {
      void Promise.resolve().then(() => setTrainerFilter(""));
    }
  }, [scopedTrainers, trainerFilter]);

  function movePeriod(direction: -1 | 1) {
    setAnchorDate((current) =>
      addDays(current, view === "week" ? 7 * direction : direction),
    );
  }

  function openCreateModal(date = anchorDate, startAt?: Date, preset: TrainingDraft | null = null) {
    detailRead.current?.abort();
    setPendingSessionId(null);
    setSelectedSession(null);
    setCreateLead(null);
    setCreateSessionDate(date);
    setCreateSessionStartAt(startAt ?? null);
    setCreatePreset(preset);
    setIsSessionModalOpen(true);
  }

  // Calendar issues in settings and session notifications link here with ?sessionId=…,
  // also while the schedule is already open.
  const requestedSessionParam = searchParams.get("sessionId");
  const requestedLeadParam = searchParams.get("leadId");
  useEffect(() => {
    if (!requestedLeadParam || !connected || !resources.data || requestedSessionParam) return;
    const id = Number(requestedLeadParam), controller = new AbortController();
    function clearParameter() {
      const rest = new URLSearchParams(window.location.search);
      if (rest.get("leadId") !== requestedLeadParam) return;
      rest.delete("leadId");
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest.size ? `?${rest}` : ""}`);
    }
    if (!/^\d+$/.test(requestedLeadParam) || !Number.isSafeInteger(id) || id <= 0) { clearParameter(); return; }
    getOwnerLead(id, controller.signal).then(lead => {
      if (controller.signal.aborted) return;
      if (lead.clientId || lead.status === "Converted") {
        showOwnerError(new Error("Ten lead jest już klientem. Wybierz go z listy klientów przy dodawaniu treningu."), "Ten lead jest już klientem.");
      } else {
        detailRead.current?.abort();
        setPendingSessionId(null); setSelectedSession(null); setCreatePreset(null);
        setCreateSessionDate(new Date()); setCreateSessionStartAt(null); setCreateLead(lead); setSessionError(null); setIsSessionModalOpen(true);
      }
      clearParameter();
    }).catch(error => {
      if (controller.signal.aborted) return;
      showOwnerError(error, "Nie udało się pobrać danych leada. Wróć do listy leadów i spróbuj ponownie.");
      clearParameter();
    });
    return () => controller.abort();
  }, [requestedLeadParam, requestedSessionParam, connected, resources.data]);
  useEffect(() => {
    if (!requestedSessionParam) { requestedSessionHandled.current = null; return; }
    if (!connected || requestedSessionHandled.current === requestedSessionParam) return;
    requestedSessionHandled.current = requestedSessionParam;
    const sessionId = Number(requestedSessionParam);
    const rest = new URLSearchParams(window.location.search);
    rest.delete("sessionId");
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest.size ? `?${rest}` : ""}`);
    if (!/^\d+$/.test(requestedSessionParam) || !Number.isSafeInteger(sessionId) || sessionId <= 0) return;
    void openEditModal({ id: sessionId });
  }, [connected, requestedSessionParam]);

  async function handleDeleteSession() {
    // A completed session is billed; it is corrected as "not held" instead of being deleted.
    if (!selectedSession || isSavingSession || selectedSession.status === "Completed") return;
    setSessionError(null);
    setIsSavingSession(true);
    try {
      await deleteSession(selectedSession.id);
      showOwnerSuccess("Sesja została usunięta z grafiku.");
      notifySessionCorrected();
      setIsSessionModalOpen(false);
      setSelectedSession(null);
      await loadSessions();
    } catch (err) {
      setSessionError(userMessage(err instanceof Error ? err.message : null, "Nie udało się usunąć sesji. Spróbuj ponownie."));
    } finally {
      setIsSavingSession(false);
    }
  }

  async function handleSyncSessionToOutlook() {
    if (!selectedSession || isSavingSession) return;
    setSessionError(null);
    setIsSavingSession(true);
    try {
      await syncSessionToOutlook(selectedSession.id);
      showOwnerSuccess("Sesja została wysłana do Outlooka.");
    } catch (err) {
      setSessionError(userMessage(err instanceof Error ? err.message : null, "Nie udało się wysłać sesji do Outlooka. Sprawdź połączenie z kalendarzem i spróbuj ponownie."));
    } finally {
      setIsSavingSession(false);
    }
  }

  async function openEditModal(session: Pick<OwnerSession, "id">) {
    setSessionError(null);
    detailRead.current?.abort();
    const controller = new AbortController();
    detailRead.current = controller;
    setPendingSessionId(session.id);
    try {
      const detailed = await getSession(session.id, controller.signal);
      if (controller.signal.aborted) return;
      setSelectedSession(detailed);
      setIsSessionModalOpen(true);
    } catch (err) {
      if (!controller.signal.aborted) showOwnerError(err, "Nie udało się pobrać szczegółów sesji.");
    } finally {
      if (detailRead.current === controller) setPendingSessionId(null);
    }
  }

  async function handleSaveSession(values: SessionFormValues, recurrence?: SessionRecurrence) {
    if (isSavingSession) return;
    if (selectedSession?.canEdit === false) { showOwnerError(new Error("Te zajęcia są dostępne tylko do podglądu."), "Te zajęcia są dostępne tylko do podglądu."); return; }
    setSessionError(null);
    if (selectedSession?.status === "Completed") {
      let mode: Awaited<ReturnType<typeof correctCompletedSession>>;
      try {
        setIsSavingSession(true);
        mode = await correctCompletedSession(selectedSession, values);
      } catch (err) {
        // Keep the entered correction so the owner can fix the cause and save again.
        setSessionError(sessionSettlementAlert(err, { completing: false, participantIds: values.participantIds, ownerAccess: true, title: "Nie można przeliczyć sesji" }) ?? correctionErrorMessage(err));
        setIsSavingSession(false);
        return;
      }
      try {
        showOwnerSuccess(mode === "not-held" ? "Sesja nie jest już rozliczona jako zrealizowana. Wejścia i salda klientów zostały przeliczone." : "Korekta została zapisana.");
        notifySessionCorrected();
        notifyNotificationsChanged();
        // A refresh failure must not turn a successful correction into a retry.
        try {
          const refreshed = await getSession(selectedSession.id);
          setSelectedSession(refreshed);
          setSessionRevision((current) => current + 1);
        } catch (err) {
          setIsSessionModalOpen(false);
          setSelectedSession(null);
          showOwnerError(err, "Korekta zapisana, ale nie udało się odświeżyć szczegółów.");
        }
        await loadSessions();
      } finally {
        setIsSavingSession(false);
      }
      return;
    }
    const completing = Boolean(selectedSession) && values.status === "Completed";
    try {
      setIsSavingSession(true);
      const completingConsultation = completing && isConsultationForm(values);
      // Save other edits with the current status, then complete through the dedicated endpoint.
      const payload = toSessionPayload(completingConsultation ? { ...values, status: selectedSession?.status || "" } : values, selectedSession);

      if (selectedSession && completingConsultation) {
        await updateSession(selectedSession.id, payload);
        await completeConsultation(selectedSession.id);
        notifySessionCorrected();
        notifyNotificationsChanged();
        showOwnerSuccess("Konsultacja została zakończona.", { id: "owner-session-updated" });
      } else if (selectedSession) {
        await updateSession(selectedSession.id, payload);
        if (completing) notifyNotificationsChanged();
        showOwnerSuccess("Sesja została zaktualizowana.", {
          id: "owner-session-updated",
        });
      } else if (recurrence) {
        const result = await createSessionSeries(payload, recurrence);
        if (result.outlookSeriesSynced === false) {
          showOwnerInfo(userMessage(result.outlookSyncWarning, "Seria treningów jest zapisana w ATLAS, ale nie pojawiła się w Outlooku. Ponów synchronizację w ustawieniach."), {
            id: "owner-session-series-warning",
          });
        } else {
          showOwnerSuccess("Seria sesji została dodana.", {
            id: "owner-session-series-created",
          });
        }
      } else {
        await createSession(payload);
        showOwnerSuccess(isConsultationForm(values) ? "Konsultacja została dodana." : "Sesja została dodana.", {
          id: "owner-session-created",
        });
      }

      await loadSessions();
      setIsSessionModalOpen(false);
      setSelectedSession(null);
    } catch (err) {
      // The reason stays in the session window until the owner fixes the package and saves again.
      const settlement = sessionSettlementAlert(err, { completing, participantIds: values.participantIds, ownerAccess: true });
      if (settlement) setSessionError(settlement);
      else showOwnerError(err, "Nie udało się zapisać sesji.", {
        id: "owner-session-save-error",
      });
      if (err instanceof ApiError) {
        await loadSessions();
        if (selectedSession) {
          try { setSelectedSession(await getSession(selectedSession.id)); setSessionRevision(current => current + 1); }
          catch (refreshError) { setIsSessionModalOpen(false); setSelectedSession(null); showOwnerError(refreshError, "Nie udało się odświeżyć szczegółów zajęć."); }
        }
      }
    } finally {
      setIsSavingSession(false);
    }
  }


  return (
    <>
      <div className="flex w-full flex-col gap-3 pb-10 md:gap-4">
        <div className="flex flex-col gap-3 md:gap-4 2xl:flex-row 2xl:items-end 2xl:justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-label text-primary-light max-md:hidden">Grafik</p>
              <h1 className="font-display text-[1.5rem] font-semibold leading-[0.95] tracking-tight md:mt-2 md:text-[2.25rem]">
                {mode === "availability" ? "Dyspozycje trenerów" : "Sesje treningowe"}
              </h1>
              <p className="mt-3 max-w-[680px] text-sm leading-6 text-on-surface-variant max-md:hidden">
                {mode === "availability"
                  ? "Kiedy trenerzy mogą prowadzić zajęcia, co mają już zaplanowane i gdzie mają wolne okna na konsultację."
                  : "Planuj sesje i zarządzaj nimi. Grafik jest połączony z kalendarzem Microsoft Outlook."}
              </p>
            </div>
            {connected ? (
              <Button
                icon={<Plus size={16} />}
                className="shrink-0 md:hidden"
                onClick={() => openCreateModal()}
                disabled={isResourcesLoading || resources.data === undefined}
              >
                Dodaj sesję
              </Button>
            ) : null}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="flex gap-2 max-md:order-2">
              <div className="min-w-0 flex-1 [&>div]:h-full">
                <ScheduleModeSwitch value={mode} onChange={setMode} />
              </div>
              <div className="min-w-0 flex-1 [&>div]:h-full">
                <ViewSwitch value={view} onChange={setView} />
              </div>
            </div>
            <div className="flex gap-2 max-md:order-3 md:hidden">
              {connected ? (
                <>
                  {mode === "sessions" ? <ScheduleFiltersToggle open={filtersOpen} activeCount={activeFilterCount} onOpenChange={setFiltersOpen} /> : null}
                  {mode === "sessions" ? <CalendarIssuesButton count={issueCount} /> : null}
                  <Button
                    variant="secondary"
                    size="icon"
                    className="h-12 w-12 shrink-0"
                    icon={<RefreshCw size={16} className={isSessionsLoading ? "animate-spin" : ""} />}
                    onClick={loadSessions}
                    disabled={isSessionsLoading}
                    aria-label="Odśwież grafik"
                    title="Odśwież grafik"
                  />
                </>
              ) : null}
            </div>
            <DateNavigator
              view={view}
              anchorDate={anchorDate}
              periodLabel={period.label}
              onDateChange={setAnchorDate}
              onMove={movePeriod}
            />
            {connected ? (
              <div className="hidden gap-2 md:ml-auto md:flex 2xl:ml-0">
                {mode === "sessions" ? <CalendarIssuesButton count={issueCount} /> : null}
                <Button
                  variant="secondary"
                  size="icon"
                  className="h-12 w-12"
                  icon={
                    <RefreshCw
                      size={16}
                      className={isSessionsLoading ? "animate-spin" : ""}
                    />
                  }
                  onClick={loadSessions}
                  disabled={isSessionsLoading}
                  aria-label="Odśwież grafik"
                  title="Odśwież grafik"
                />
                <Button
                  icon={<Plus size={16} />}
                  className="flex-1 sm:flex-none"
                  onClick={() => openCreateModal()}
                  disabled={isResourcesLoading || resources.data === undefined}
                >
                  Dodaj sesję
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        {connected && mode === "sessions" ? (
          <ScheduleFilters
            statusFilter={statusFilter}
            trainerFilter={trainerFilter}
            trainers={scopedTrainers}
            visibleCount={visibleSessions.length}
            mobileOpen={filtersOpen}
            onStatusFilterChange={setStatusFilter}
            onTrainerFilterChange={setTrainerFilter}
            onClear={() => {
              setStatusFilter("without-cancelled");
              setTrainerFilter("");
            }}
          />
        ) : null}

        <OwnerReadState loading={false} error={outlook.error} retry={outlook.retry} label="Sprawdzanie połączenia..." />
        {connected ? <>
          <OwnerReadState loading={false} error={resources.error} retry={resources.retry} label="Ładowanie danych grafiku..." />
          {mode === "sessions" ? <OwnerReadState loading={false} error={sessionList.error} retry={sessionList.retry} label="Ładowanie sesji..." /> : null}
        </> : null}
        {outlook.loading ? (
          <div className="card-shell p-6 text-on-surface-variant">
            Sprawdzanie połączenia z Microsoft Outlook...
          </div>
        ) : !connected ? (
          outlook.error ? null : <OutlookRequiredState />
        ) : mode === "availability" ? (
          <OwnerAvailabilityView
            view={view}
            anchorDate={anchorDate}
            locationId={selectedLocationId}
            initialTrainerId={effectiveTrainerFilter ? Number(effectiveTrainerFilter) : null}
            availableTrainerIds={availableTrainerIds}
            locations={scopedLocations}
            revision={availabilityRevision + calendarRevision}
            selfTrainerId={defaultTrainerId}
            openSelfRequest={searchParams.get("mine") === "1" ? `mine:${weekParam ?? ""}` : null}
            onSelectSession={(id) => void openEditModal({ id })}
            onCreateTraining={(draft) => openCreateModal(draft.startAt, draft.startAt, draft)}
            onSessionsChanged={() => { notifySessionCorrected(); }}
          />
        ) : view === "week" ? (
          <WeekSchedule
            days={weekDays}
            sessions={visibleSessions}
            isLoading={isSessionsLoading}
            selectedSessionId={isSessionModalOpen ? selectedSession?.id : null}
            pendingSessionId={pendingSessionId}
            onSelectSession={openEditModal}
            onCreateSession={openCreateModal}
          />
        ) : (
          <DaySchedule
            date={anchorDate}
            sessions={visibleSessions}
            isLoading={isSessionsLoading}
            selectedSessionId={isSessionModalOpen ? selectedSession?.id : null}
            pendingSessionId={pendingSessionId}
            onSelectSession={openEditModal}
            onCreateSession={openCreateModal}
          />
        )}
        {connected && mode === "sessions" ? <OutlookIssuesPanel id={ISSUES_SECTION_ID} onCountChange={setIssueCount} onOpenSession={id => void openEditModal({ id })} /> : null}
      </div>

      <SessionEditorModal
        allowCorrectionHistory
        allowRecurringSessions
        allowPublicSessions
        key={
          isSessionModalOpen
            ? selectedSession
              ? `session-${selectedSession.id}-${sessionRevision}`
              : `new-${toDateInputValue(createSessionDate)}${createPreset ? `-${createPreset.trainerId}-${createPreset.startAt.getTime()}` : ""}${createLead ? `-lead-${createLead.id}` : ""}`
            : "closed"
        }
        open={isSessionModalOpen}
        session={selectedSession}
        anchorDate={selectedSession ? anchorDate : createSessionDate}
        defaultStartAt={selectedSession ? null : createSessionStartAt}
        defaultEndAt={selectedSession ? null : createPreset?.endAt ?? null}
        defaultLocationId={selectedSession ? null : createPreset?.locationId ?? null}
        defaultLead={selectedSession ? null : createLead}
        trainers={modalTrainers}
        locations={scopedLocations}
        clients={clients}
        loadClientOptions={loadClientOptions}
        defaultTrainerId={createPreset?.trainerId ?? defaultTrainerId}
        isSaving={isSavingSession}
        saveError={typeof sessionError === "string" ? sessionError : null}
        settlementError={sessionError && typeof sessionError === "object" ? sessionError : null}
        onDelete={selectedSession && selectedSession.status !== "Completed" ? handleDeleteSession : undefined}
        onSyncOutlook={selectedSession && selectedSession.status !== "Cancelled" ? handleSyncSessionToOutlook : undefined}
        onClose={() => {
          if (isSavingSession) return;
          setSessionError(null);
          detailRead.current?.abort();
          setIsSessionModalOpen(false);
          setSelectedSession(null);
        }}
        onSubmit={handleSaveSession}
        onGroupEnrollmentChanged={async () => {
          if (!selectedSession) return;
          const [updated] = await Promise.all([getSession(selectedSession.id), loadSessions()]);
          setSelectedSession(updated);
        }}
      />
    </>
  );
}

function CalendarIssuesButton({ count, className = "" }: { count: number | null; className?: string }) {
  const hasIssues = (count ?? 0) > 0;
  const label = hasIssues ? `Problemy z kalendarzem: ${count}. Przejdź do listy` : "Brak problemów z kalendarzem";
  return (
    <Button
      variant="secondary"
      size="icon"
      className={["relative h-12 w-12 shrink-0", className].join(" ")}
      icon={<CircleAlert size={18} className={hasIssues ? "text-error-light" : "text-on-surface-muted"} />}
      disabled={!hasIssues}
      onClick={() => document.getElementById(ISSUES_SECTION_ID)?.scrollIntoView({ behavior: "smooth", block: "start" })}
      aria-label={label}
      title={label}
    >
      {hasIssues ? <span aria-hidden="true" className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-error ring-2 ring-surface-container-low" /> : null}
    </Button>
  );
}
