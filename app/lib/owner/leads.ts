import { backendDelete, backendGet, backendPost, backendPut } from "../backend";
import type { PagedResult } from "./billing";

export const leadStatusLabels = {
  New: "Do kontaktu",
  Scheduled: "Konsultacja umówiona",
  Converted: "Klient",
  Rejected: "Rezygnacja lub brak kontaktu",
} as const;
export type LeadStatus = keyof typeof leadStatusLabels;
export type EditableLeadStatus = Exclude<LeadStatus, "Converted">;

export function readLeadStatus(value: string | null): LeadStatus | undefined {
  return value !== null && Object.hasOwn(leadStatusLabels, value) ? value as LeadStatus : undefined;
}

export type Lead = {
  id: number;
  firstName: string;
  lastName: string;
  fullName: string;
  phoneNumber: string;
  phoneContactUrl: string;
  email: string | null;
  source: "Meta" | "Manual";
  campaign: string | null;
  notes: string | null;
  status: LeadStatus;
  trainerId: number | null;
  trainerFullName: string | null;
  clientId: number | null;
  convertedAt: string | null;
  nextConsultationAt: string | null;
  lastConsultationAt: string | null;
  consultationsCount: number;
  createdAt: string;
  updatedAt: string;
};

export type SessionLead = Pick<Lead, "id" | "firstName" | "lastName" | "fullName" | "phoneNumber" | "phoneContactUrl" | "email" | "status" | "clientId">;
export type LeadConsultation = {
  sessionId: number; title: string | null; startAt: string; endAt: string; status: string;
  trainerId: number; trainerFullName: string | null; locationId: number; locationName: string | null;
};
export type LeadDetails = Lead & { consultations: LeadConsultation[] };
export type CreateLeadPayload = Pick<Lead, "firstName" | "lastName" | "phoneNumber" | "email" | "source" | "campaign" | "notes">;
export type UpdateLeadPayload = CreateLeadPayload & { status?: EditableLeadStatus };
export type ConvertLeadPayload = { locationId?: number | null; trainerId?: number | null; email?: string | null; goal?: string | null; notes?: string | null };
export type ConvertedLead = { leadId: number; clientId: number };

export type OwnerLeadsQuery = {
  page: number; pageSize: number; search?: string; status?: LeadStatus; trainerId?: number;
};
export type OwnerLeadsPage = PagedResult<Lead> & { items: Lead[] };

export async function getOwnerLeads(query: OwnerLeadsQuery, signal?: AbortSignal) {
  // Leads always cover the whole studio, regardless of the global location.
  const { page, pageSize, search, status, trainerId } = query;
  const result = await backendGet<OwnerLeadsPage>("leads", { page, pageSize, search, status, trainerId }, signal);
  if (!result || !Array.isArray(result.items) ||
    !Number.isSafeInteger(result.page) || result.page < 1 ||
    !Number.isSafeInteger(result.pageSize) || result.pageSize < 1 ||
    !Number.isSafeInteger(result.totalCount) || result.totalCount < 0 ||
    !Number.isSafeInteger(result.totalPages) || result.totalPages < 0) {
    throw new Error("Nie udało się odczytać listy leadów. Spróbuj ponownie.");
  }
  return result;
}

export function getOwnerLead(id: number, signal?: AbortSignal) {
  return backendGet<LeadDetails>(`leads/${id}`, undefined, signal);
}
export function createLead(payload: CreateLeadPayload) {
  return backendPost<Lead>("leads", payload);
}
export function updateLead(id: number, payload: UpdateLeadPayload) {
  return backendPut<Lead>(`leads/${id}`, payload);
}
export function archiveLead(id: number) {
  return backendDelete<void>(`leads/${id}`);
}
export function convertOwnerLead(id: number, payload: ConvertLeadPayload) {
  return backendPost<ConvertedLead>(`leads/${id}/convert`, payload);
}
