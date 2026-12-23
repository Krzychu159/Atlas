import type { GroupSessionFields, GroupSessionSettings } from "../group-sessions";
import { backendDelete, backendGet, backendPost, backendPut } from "../backend";
import type { PagedResult } from "./billing";
import type { SessionLead } from "./leads";

export function getOwnerSessionPage(query: SessionFilterParams & { page: number; pageSize: number; order?: "asc" | "desc" }, signal?: AbortSignal) {
  return backendGet<PagedResult<OwnerSession>>("sessions/filter", query, signal);
}

export type OwnerSessionParticipant = {
  id: number;
  clientId: number;
  clientFullName: string | null;
  packageId: number | null;
  packageName: string | null;
  clientPackageId: number | null;
  attendanceStatus: string | null;
  countsAgainstPackage: boolean;
  isCountedFromPackage: boolean;
  sessionsCharged: number;
  plannedBillingType: string | null;
  actualBillingType: string | null;
  expectedUnitPrice: number;
  actualUnitPrice: number;
  balanceDifference: number;
  note: string | null;
};

export type OwnerSession = GroupSessionFields & {
  leadId?: number | null;
  lead?: SessionLead | null;
  canEdit?: boolean;
  isRecurring?: boolean;
  recurringGroupId?: string | null;
  recurrenceInstanceNumber?: number | null;
  isPubliclyBookable?: boolean;
  publicSlug?: string | null;
  publicCapacity?: number | null;
  id: number;
  title: string | null;
  note: string | null;
  startAt: string;
  endAt: string;
  trainerId: number;
  trainerFullName: string | null;
  locationId: number;
  locationName: string | null;
  status: string | null;
  plannedSessionType: string | null;
  actualSessionType: string | null;
  actualParticipantsCount: number | null;
  completedAt: string | null;
  participantsCount: number;
  clientsDisplayName: string | null;
  participants: OwnerSessionParticipant[] | null;
  createdAt: string;
  updatedAt: string;
  createdBy: number | null;
  locationParticipantsCount?: number;
  locationLimit?: number;
  isLocationLimitExceeded?: boolean;
  outlookCategories?: string[] | null;
  primaryOutlookCategory?: string | null;
  primaryOutlookCategoryColor?: string | null;
  outlookCategoryColors?: { name: string; color: string | null }[] | null;
};

type SessionFilterParams = {
  trainerId?: number;
  clientId?: number;
  locationId?: number;
  status?: string;
  from?: string;
  to?: string;
};

export type SessionParticipantPayload = {
  clientId: number;
  countsAgainstPackage: boolean;
  sessionsCharged: number;
  note?: string | null;
};

export type AddSessionParticipantPayload = SessionParticipantPayload & { clientPackageId?: number | null };

export function addSessionParticipant(sessionId: number, payload: AddSessionParticipantPayload) {
  return backendPost<OwnerSessionParticipant>(`sessions/${sessionId}/participants`, payload);
}

export type SessionPayload = GroupSessionSettings & {
  leadId?: number;
  removeLead?: boolean;
  correctionReason?: string;
  isPubliclyBookable?: boolean;
  publicSlug?: string | null;
  publicCapacity?: number | null;
  title?: string | null;
  note?: string | null;
  startAt: string;
  endAt: string;
  trainerId: number;
  locationId: number;
  status?: string | null;
  plannedSessionType?: string | null;
  outlookCategories?: string[] | null;
  participants?: SessionParticipantPayload[] | null;
};

export function getOwnerSessions(params?: SessionFilterParams, signal?: AbortSignal) {
  return backendGet<OwnerSession[]>("sessions/filter", {
    TrainerId: params?.trainerId,
    ClientId: params?.clientId,
    LocationId: params?.locationId,
    Status: params?.status,
    From: params?.from,
    To: params?.to,
  }, signal);
}

export function createSession(payload: SessionPayload) {
  return backendPost<OwnerSession>("sessions", payload);
}

export type SessionRecurrence = {
  frequency: "Daily" | "Weekly";
  interval: number;
  daysOfWeek: string[];
  occurrencesCount: number | null;
  endDate: string | null;
};

export function createSessionSeries(session: SessionPayload, recurrence: SessionRecurrence) {
  return backendPost<{
    recurringGroupId: string;
    frequency: SessionRecurrence["frequency"];
    interval: number;
    occurrencesCount: number;
    outlookSeriesSynced: boolean;
    outlookSyncWarning: string | null;
    sessions: OwnerSession[];
  }>("sessions/series", { session, recurrence });
}

export function updateSession(id: number, payload: SessionPayload) {
  return backendPut<OwnerSession>(`sessions/${id}`, payload);
}

export function syncSessionSeriesOutlook(recurringGroupId: string) {
  return backendPost<{
    outlookSeriesSynced: boolean;
    outlookSyncWarning?: string | null;
  }>(`sessions/series/${encodeURIComponent(recurringGroupId)}/sync-outlook`);
}

export function deleteSessionSeries(recurringGroupId: string) {
  return backendDelete<unknown>(`sessions/series/${encodeURIComponent(recurringGroupId)}`);
}

export function deleteSession(id: number) {
  return backendDelete<unknown>(`sessions/${id}`);
}

export function syncSessionToOutlook(id: number) {
  return backendPost<unknown>(`outlook/sync-session/${id}`);
}

export function getSession(id: number, signal?: AbortSignal) {
  return backendGet<OwnerSession>(`sessions/${id}`, undefined, signal);
}

// correctionReason is optional (max 500 characters); the backend sets the type of a consultation itself.
export function completeSession(id: number, payload: {
  actualSessionType?: string;
  correctionReason?: string;
  participants: (SessionParticipantPayload & { attendanceStatus: string })[];
}) {
  return backendPost<OwnerSession>(`sessions/${id}/complete`, payload);
}

export type SessionCorrection = {
  id: number;
  sessionId: number | null;
  originalSessionId: number;
  changeType: string | null;
  reason: string | null;
  beforeState: unknown;
  afterState: unknown;
  changedByUserId: number | null;
  changedByFullName?: string | null;
  createdAt: string;
};

export function getSessionCorrections(id: number, signal?: AbortSignal) {
  return backendGet<SessionCorrection[]>(`sessions/${id}/corrections`, undefined, signal);
}

export function getClientSessions(clientId: number, signal?: AbortSignal) {
  return backendGet<OwnerSession[]>("Sessions/filter", { ClientId: clientId }, signal);
}

export function getTrainerSessions(trainerId: number, signal?: AbortSignal) {
  return backendGet<OwnerSession[]>("Sessions/filter", {
    TrainerId: trainerId,
  }, signal);
}
