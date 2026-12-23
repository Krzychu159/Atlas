import { backendGet, backendPost } from "../backend";
import type { ConvertedLead, ConvertLeadPayload, LeadDetails, OwnerLeadsPage, OwnerLeadsQuery } from "../owner/leads";

export type TrainerLeadsQuery = Omit<OwnerLeadsQuery, "trainerId">;
export type ConvertTrainerLeadPayload = Omit<ConvertLeadPayload, "trainerId">;

export async function getTrainerLeads(query: TrainerLeadsQuery, signal?: AbortSignal) {
  const { page, pageSize, search, status } = query;
  const result = await backendGet<OwnerLeadsPage>("trainer-portal/leads", { page, pageSize, search, status }, signal);
  if (!result || !Array.isArray(result.items) ||
    !Number.isSafeInteger(result.page) || result.page < 1 ||
    !Number.isSafeInteger(result.pageSize) || result.pageSize < 1 ||
    !Number.isSafeInteger(result.totalCount) || result.totalCount < 0 ||
    !Number.isSafeInteger(result.totalPages) || result.totalPages < 0) {
    throw new Error("Nie udało się odczytać listy leadów. Spróbuj ponownie.");
  }
  return result;
}
export function getTrainerLead(id: number, signal?: AbortSignal) {
  return backendGet<LeadDetails>(`trainer-portal/leads/${id}`, undefined, signal);
}
export function convertTrainerLead(id: number, payload: ConvertTrainerLeadPayload) {
  const { locationId, email, goal, notes } = payload;
  return backendPost<ConvertedLead>(`trainer-portal/leads/${id}/convert`, { locationId, email, goal, notes });
}
