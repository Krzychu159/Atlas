import type { GroupSessionFields, GroupSessionSettings } from "../group-sessions";
import { backendDelete, backendGet, backendPatch, backendPost, backendPut } from "../backend";
import type {
  Client,
  ClientListPackage,
  ClientSubscription,
  ClientTrainingPlan,
  SubscriptionUsage,
  UpdateClientTrainingPlanPayload,
} from "../owner/clients";
import type { ClientBillingSummary, ClientPayment, CreateClientPackagePayload, CreateClientPaymentPayload, UpdatePaymentDatePayload } from "../owner/billing";
import type { OutlookSessionColors } from "../calendar/outlook-colors";
import type { completeSession } from "../owner/sessions";
import type { SessionLead } from "../owner/leads";

export function correctTrainerSessionBilling(sessionId: number, payload: Parameters<typeof completeSession>[1]) {
  return backendPost<unknown>(`trainer-portal/sessions/${sessionId}/complete`, payload);
}

export type TrainerPortalMe = {
  trainerId: number;
  userId: number;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  bio: string | null;
  status: string | null;
  experienceYears: number;
  locationIds: number[] | null;
  locationNames: string[] | null;
  outlookCategoryName?: string | null;
};

export type TrainerPortalSession = OutlookSessionColors & GroupSessionFields & {
  leadId?: number | null;
  lead?: SessionLead | null;
  locationId?: number;
  isPubliclyBookable?: boolean;
  publicCapacity?: number | null;
  plannedSessionType?: string | null;
  actualSessionType?: string | null;
  participants?: TrainerPortalSessionParticipant[] | null;
  outlookCategories?: string[] | null;
  sessionId: number;
  trainerId: number;
  trainerFullName: string;
  canEdit: boolean;
  title: string | null;
  note: string | null;
  startAt: string;
  endAt: string;
  clientFullName: string | null;
  locationName: string | null;
  status: string | null;
};

export type TrainerPortalSessionParticipant = {
  clientId: number;
  clientFullName: string | null;
  attendanceStatus: string | null;
  profileUrl?: string | null;
};

export type TrainerSessionParticipantPayload = {
  clientId: number;
  countsAgainstPackage: boolean;
  sessionsCharged: number;
  note?: string | null;
};

export type TrainerSessionParticipant = {
  trainerProfileUrl?: string | null;
  id: number;
  clientId: number;
  clientFullName: string;
  packageId: number | null;
  packageName: string | null;
  clientPackageId: number | null;
  attendanceStatus: string;
  countsAgainstPackage: boolean;
  isCountedFromPackage: boolean;
  sessionsCharged: number;
  plannedBillingType: string | null;
  actualBillingType: string | null;
  expectedUnitPrice: number | null;
  actualUnitPrice: number | null;
  balanceDifference: number | null;
  note: string | null;
};

export type TrainerSessionDetails = OutlookSessionColors & GroupSessionFields & {
  leadId?: number | null;
  lead?: SessionLead | null;
  id: number;
  title: string | null;
  note: string | null;
  startAt: string;
  endAt: string;
  trainerId: number;
  trainerFullName: string;
  canEdit: boolean;
  locationId: number | null;
  locationName: string | null;
  status: string;
  isPubliclyBookable: boolean;
  publicSlug: string | null;
  publicCapacity: number | null;
  publicAvailableSpots: number | null;
  plannedSessionType: string | null;
  actualSessionType: string | null;
  actualParticipantsCount: number | null;
  completedAt: string | null;
  participantsCount: number;
  clientsDisplayName: string | null;
  participants: TrainerSessionParticipant[] | null;
  createdAt: string;
  updatedAt: string;
  createdBy: number;
  locationParticipantsCount: number;
  locationLimit: number;
  isLocationLimitExceeded: boolean;
  outlookCategories: string[];
  isRecurring: boolean;
  recurringGroupId: string | null;
  recurrenceInstanceNumber: number | null;
};

export type TrainerSessionPayload = GroupSessionSettings & {
  title: string;
  note: string | null;
  startAt: string;
  endAt: string;
  trainerId: number;
  locationId: number;
  status: string;
  isPubliclyBookable: boolean;
  publicSlug: string | null;
  publicCapacity: number | null;
  plannedSessionType: string | null;
  outlookCategories: string[] | null;
  participants?: TrainerSessionParticipantPayload[] | null;
};

export type UpdateTrainerSessionPayload = Partial<TrainerSessionPayload> & { correctionReason?: string | null };

export type TrainerPortalClient = {
  userId?: number | null;
  portalAccessStatus?: Client["portalAccessStatus"] | null;
  trainerId?: number | null;
  trainerFullName?: string | null;
  locationId?: number;
  activePackages?: ClientListPackage[] | null;
  clientId: number;
  activePackageId?: number | null;
  activeClientPackageId?: number | null;
  activeClientPackageName?: string | null;
  activePackageTotalSessions?: number | null;
  activePackageUsedSessions?: number | null;
  activePackageRemainingSessions?: number | null;
  activePackagePaymentStatus?: string | null;
  fullName: string | null;
  email: string | null;
  emailContactUrl: string | null;
  phoneNumber: string | null;
  phoneContactUrl: string | null;
  avatarUrl: string | null;
  goal: string | null;
  status: string | null;
  billingStatus: string | null;
  hasActivePackage?: boolean | null;
  isPackageActive?: boolean | null;
  activePackageName?: string | null;
  currentPackageName?: string | null;
  packageName?: string | null;
  packageSessionsUsed?: number | null;
  packageSessionsLimit?: number | null;
  usedSessions?: number | null;
  sessionsUsed?: number | null;
  sessionsLimit?: number | null;
  remainingSessions?: number | null;
  balance?: number | null;
  balanceAmount?: number | null;
  accountBalance?: number | null;
  currentBalance?: number | null;
  billingBalance?: number | null;
  currency?: string | null;
  balanceCurrency?: string | null;
  // Unpaid remainder of all client packages, same value as on the owner's list.
  totalAmountDue?: number | null;
  amountDueCurrency?: string | null;
  milestonesAchieved?: number | null;
  milestoneRewardsClaimed?: number | null;
  milestoneRewardsPending?: number | null;
  trainingStartDate: string | null;
  locationName: string | null;
  createdAt: string;
};

export type TrainerPortalClientDetails = {
  userId?: number | null;
  portalAccessStatus?: Client["portalAccessStatus"] | null;
  id: number;
  trainerId: number | null;
  activePackageId: number | null;
  activeClientPackageId?: number | null;
  activeClientPackageName?: string | null;
  activePackageTotalSessions?: number | null;
  activePackageUsedSessions?: number | null;
  activePackageRemainingSessions?: number | null;
  activePackagePaymentStatus?: string | null;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  email: string | null;
  emailContactUrl: string | null;
  phoneNumber: string | null;
  phoneContactUrl: string | null;
  avatarUrl: string | null;
  goal: string | null;
  notes: string | null;
  billingStatus: string | null;
  status: string | null;
  hasActivePackage?: boolean | null;
  isPackageActive?: boolean | null;
  activePackageName?: string | null;
  currentPackageName?: string | null;
  packageName?: string | null;
  packageSessionsUsed?: number | null;
  packageSessionsLimit?: number | null;
  usedSessions?: number | null;
  sessionsUsed?: number | null;
  sessionsLimit?: number | null;
  remainingSessions?: number | null;
  balance?: number | null;
  balanceAmount?: number | null;
  accountBalance?: number | null;
  currentBalance?: number | null;
  billingBalance?: number | null;
  currency?: string | null;
  balanceCurrency?: string | null;
  trainingStartDate: string | null;
  nextSessionAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: number | null;
  trainerFullName: string | null;
  locationId: number;
  locationName: string | null;
};

// The backend assigns the client to the signed-in trainer, so trainerId is never sent.
export type CreateTrainerClientPayload = {
  firstName: string;
  lastName: string;
  locationId: number;
  email?: string | null;
  phoneNumber?: string | null;
  goal?: string | null;
  notes?: string | null;
  trainingStartDate?: string | null;
  nextSessionAt?: string | null;
};

export type UpdateTrainerClientPayload = {
  trainerId?: number | null;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
  avatarUrl?: string | null;
  goal?: string | null;
  notes?: string | null;
  billingStatus?: string | null;
  status?: string | null;
  trainingStartDate?: string | null;
  nextSessionAt?: string | null;
  locationId?: number;
};

export type TrainerPortalDashboard = {
  me: TrainerPortalMe | null;
  activeClientsCount: number;
  todaySessionsCount: number;
  upcomingSessionsCount: number;
  todaySessions: TrainerPortalSession[] | null;
  upcomingSessions: TrainerPortalSession[] | null;
  recentClients: TrainerPortalClient[] | null;
};

export type UpdateTrainerPortalProfilePayload = {
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  experienceYears?: number;
};

export function getTrainerPortalDashboard(signal?: AbortSignal) {
  return backendGet<TrainerPortalDashboard>("trainer-portal/dashboard", undefined, signal);
}

export type TrainerPortalSettlementItem = {
  sessionId: number;
  startAt: string;
  endAt: string;
  title: string;
  sessionType: string;
  locationId: number | null;
  locationName: string;
  isCoveredByContract: boolean;
  contractId: number | null;
  contractNumber: string | null;
  hours: number;
  rate: number;
  rateType: string;
  amount: number;
  participantsCount: number;
};

export type TrainerPortalSettlement = {
  trainerId: number;
  // The supplied Swagger example does not establish location nullability.
  locationId: number | null;
  trainerFullName: string;
  year: number;
  month: number;
  totalHours: number;
  totalSessions: number;
  totalAmount: number;
  contractedTotalHours: number;
  contractedTotalSessions: number;
  contractedTotalAmount: number;
  nonContractedTotalHours: number;
  nonContractedTotalSessions: number;
  // Informational only: not part of totalAmount (the payout). Missing on older backends.
  nonContractedTotalAmount?: number | null;
  isPaid: boolean;
  paidAt: string | null;
  items: TrainerPortalSettlementItem[];
  nonContractedItems: TrainerPortalSettlementItem[];
};

export type TrainerSettlementSummary = Omit<TrainerPortalSettlement, "items" | "nonContractedItems">;
export function getTrainerSettlementSummary(year: number, month: number, signal?: AbortSignal) {
  return backendGet<TrainerSettlementSummary | null>("trainer-portal/settlement/summary", { year, month }, signal);
}

export function getTrainerPortalSettlement(year: number, month: number) {
  return backendGet<TrainerPortalSettlement | null>("trainer-portal/settlement", {
    year,
    month,
  });
}

export function getTrainerPortalClients(signal?: AbortSignal) {
  return backendGet<TrainerPortalClient[]>("trainer-portal/clients", undefined, signal);
}

export function getTrainerPortalClient(clientId: number, signal?: AbortSignal) {
  return backendGet<TrainerPortalClientDetails>(
    `trainer-portal/clients/${clientId}`, undefined, signal,
  );
}

export function createTrainerPortalClient(payload: CreateTrainerClientPayload) {
  return backendPost<TrainerPortalClientDetails>("trainer-portal/clients", payload);
}

export function updateTrainerPortalClient(
  clientId: number,
  payload: UpdateTrainerClientPayload,
) {
  return backendPatch<TrainerPortalClientDetails>(
    `trainer-portal/clients/${clientId}`,
    payload,
  );
}

export function getTrainerPortalSessions(signal?: AbortSignal, range?: { from: string; to: string }) {
  return backendGet<TrainerPortalSession[]>("trainer-portal/sessions", range, signal);
}

export function getTrainerPortalSession(sessionId: number, signal?: AbortSignal) {
  return backendGet<TrainerSessionDetails>(`trainer-portal/sessions/${sessionId}`, undefined, signal);
}

export function createTrainerPortalSession(payload: TrainerSessionPayload) {
  return backendPost<unknown>("trainer-portal/sessions", payload);
}

export type TrainerSessionRecurrence = {
  frequency: "Daily" | "Weekly";
  interval: number;
  daysOfWeek: string[];
  occurrencesCount: number | null;
  endDate: string | null;
};

export type TrainerSessionSeriesResult = {
  recurringGroupId: string;
  frequency: TrainerSessionRecurrence["frequency"];
  interval: number;
  occurrencesCount: number;
  outlookSeriesSynced: boolean;
  outlookSyncWarning: string | null;
  sessions: unknown[];
};

export type TrainerSessionSeriesSyncResult = {
  recurringGroupId: string;
  outlookSeriesSynced: boolean;
  outlookSyncWarning: string | null;
};

export type TrainerSessionSeriesDeleteResult = {
  recurringGroupId: string;
  deletedSessionsCount: number;
  keptSessionsCount: number;
  outlookSeriesDeleted: boolean;
};

// The backend always assigns the series to the signed-in trainer.
export function createTrainerPortalSessionSeries(session: TrainerSessionPayload, recurrence: TrainerSessionRecurrence) {
  return backendPost<TrainerSessionSeriesResult>("trainer-portal/sessions/series", { session, recurrence });
}

export function syncTrainerPortalSessionSeriesOutlook(recurringGroupId: string) {
  return backendPost<TrainerSessionSeriesSyncResult>(`trainer-portal/sessions/series/${encodeURIComponent(recurringGroupId)}/sync-outlook`);
}

// Removes only future, not completed and not charged sessions; past ones stay in the series.
export function deleteTrainerPortalSessionSeries(recurringGroupId: string) {
  return backendDelete<TrainerSessionSeriesDeleteResult>(`trainer-portal/sessions/series/${encodeURIComponent(recurringGroupId)}`);
}

export function updateTrainerPortalSession(
  sessionId: number,
  payload: UpdateTrainerSessionPayload,
) {
  return backendPut<unknown>(
    `trainer-portal/sessions/${sessionId}`,
    payload,
  );
}

export type TrainerGroupParticipantProfile = {
  clientId: number;
  fullName: string | null;
  attendanceStatus: string | null;
  sessionId: number;
  locationId: number;
};

export function getTrainerGroupParticipantProfile(sessionId: number, clientId: number, signal?: AbortSignal) {
  return backendGet<TrainerGroupParticipantProfile>(`trainer-portal/sessions/${sessionId}/participants/${clientId}/profile`, undefined, signal);
}

export function getTrainerPortalMe(signal?: AbortSignal) {
  return backendGet<TrainerPortalMe>("trainer-portal/me", undefined, signal);
}

export function updateTrainerPortalMe(
  payload: UpdateTrainerPortalProfilePayload,
) {
  return backendPatch<TrainerPortalMe>("trainer-portal/me", payload);
}

export function createTrainerPortalClientPackage(clientId: number, payload: CreateClientPackagePayload) {
  return backendPost<{ id: number } | void>(`trainer-portal/clients/${clientId}/packages`, payload);
}

export function activateTrainerPortalClientPackage(clientId: number, clientPackageId: number) {
  return backendPost<void>(`trainer-portal/clients/${clientId}/packages/${clientPackageId}/activate`);
}

export function getTrainerPortalClientSubscription(clientId: number, signal?: AbortSignal) {
  return backendGet<ClientSubscription>(
    `trainer-portal/clients/${clientId}/subscription`, undefined, signal,
  );
}

export function setTrainerPortalClientNextPackage(
  clientId: number,
  packageId: number,
) {
  return backendPut<ClientSubscription>(
    `trainer-portal/clients/${clientId}/subscription/next-package`,
    { packageId },
  );
}

export function cancelTrainerPortalClientSubscription(clientId: number) {
  return backendPost<ClientSubscription>(
    `trainer-portal/clients/${clientId}/subscription/cancel`,
  );
}

export function resumeTrainerPortalClientSubscription(clientId: number) {
  return backendPost<ClientSubscription>(
    `trainer-portal/clients/${clientId}/subscription/resume`,
  );
}

export function getTrainerPortalClientSubscriptionUsage(clientId: number, signal?: AbortSignal) {
  return backendGet<SubscriptionUsage>(
    `trainer-portal/clients/${clientId}/subscription/current-cycle/usage`, undefined, signal,
  );
}

export function getTrainerPortalClientBilling(clientId: number, signal?: AbortSignal) {
  return backendGet<ClientBillingSummary>(
    `trainer-portal/clients/${clientId}/billing`, undefined, signal,
  );
}

export function createTrainerPortalClientPayment(
  clientId: number,
  payload: CreateClientPaymentPayload,
) {
  return backendPost<ClientPayment>(
    `trainer-portal/clients/${clientId}/payments`,
    payload,
  );
}

export function getTrainerPortalPendingPayments(signal?: AbortSignal) {
  return backendGet<ClientPayment[]>("trainer-portal/payments/pending", undefined, signal);
}

export function updateTrainerPaymentDate(paymentId: number, payload: UpdatePaymentDatePayload) {
  return backendPatch<ClientPayment>(`trainer-portal/payments/${paymentId}/date`, payload);
}

export function confirmTrainerPortalPayment(paymentId: number) {
  return backendPost<ClientPayment>(
    `trainer-portal/payments/${paymentId}/confirm`,
  );
}

export function rejectTrainerPortalPayment(paymentId: number, reason?: string) {
  return backendPost<ClientPayment>(
    `trainer-portal/payments/${paymentId}/reject`,
    { reason: reason || null },
  );
}

export function getTrainerPortalPendingReceipts(signal?: AbortSignal) {
  return backendGet<ClientPayment[]>("trainer-portal/receipts/pending", undefined, signal);
}

export function issueTrainerPortalPaymentReceipt(paymentId: number) {
  return backendPost<ClientPayment>(
    `trainer-portal/payments/${paymentId}/receipt/issue`,
    { receiptNumber: null },
  );
}

export function cancelTrainerPortalPaymentReceipt(paymentId: number) {
  return backendPost<ClientPayment>(
    `trainer-portal/payments/${paymentId}/receipt/cancel`,
  );
}

export function getTrainerPortalClientTrainingPlan(clientId: number, signal?: AbortSignal) {
  return backendGet<ClientTrainingPlan>(
    `trainer-portal/clients/${clientId}/training-plan`, undefined, signal,
  );
}

export function updateTrainerPortalClientTrainingPlan(
  clientId: number,
  payload: UpdateClientTrainingPlanPayload,
) {
  return backendPut<ClientTrainingPlan>(
    `trainer-portal/clients/${clientId}/training-plan`,
    payload,
  );
}
