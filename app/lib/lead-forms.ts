import { ApiError, getErrorMessage } from "./backend";
import type { CreateLeadPayload, Lead, SessionLead, UpdateLeadPayload } from "./owner/leads";

export type LeadForm = {
  firstName: string; lastName: string; phoneNumber: string; email: string;
  source: Lead["source"]; campaign: string; notes: string; status: Lead["status"];
};
export type LeadFormErrors = Partial<Record<"firstName" | "lastName" | "phoneNumber" | "email", string>>;
export function leadForm(lead?: Lead | null): LeadForm {
  return {
    firstName: lead?.firstName ?? "", lastName: lead?.lastName ?? "", phoneNumber: lead?.phoneNumber ?? "",
    email: lead?.email ?? "", source: lead?.source ?? "Manual", campaign: lead?.campaign ?? "", notes: lead?.notes ?? "", status: lead?.status ?? "New",
  };
}
export function normalizeLeadPhone(value: string) {
  return value.trim().replace(/[\s()-]/g, "");
}
export function validLeadEmail(value: string) {
  return !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
export function validateLeadForm(form: LeadForm): LeadFormErrors {
  return {
    ...(!form.firstName.trim() ? { firstName: "Podaj imię." } : {}),
    ...(!form.lastName.trim() ? { lastName: "Podaj nazwisko." } : {}),
    ...(!/^\+?\d{6,15}$/.test(normalizeLeadPhone(form.phoneNumber)) ? { phoneNumber: "Podaj numer telefonu zawierający od 6 do 15 cyfr, np. +48 600 100 200." } : {}),
    ...(!validLeadEmail(form.email) ? { email: "Podaj poprawny adres e-mail albo zostaw to pole puste." } : {}),
  };
}
export function toLeadPayload(form: LeadForm): CreateLeadPayload {
  return { firstName: form.firstName.trim(), lastName: form.lastName.trim(), phoneNumber: normalizeLeadPhone(form.phoneNumber),
    email: form.email.trim() || null, source: form.source, campaign: form.campaign.trim() || null, notes: form.notes.trim() || null };
}
export function toLeadUpdatePayload(form: LeadForm): UpdateLeadPayload {
  return { ...toLeadPayload(form), ...(form.status === "Converted" ? {} : { status: form.status }) };
}
export function leadPhoneHref(lead: Pick<SessionLead, "phoneNumber"> & Partial<Pick<SessionLead, "phoneContactUrl">>) {
  if (lead.phoneContactUrl && /^tel:\+?\d{6,15}$/.test(lead.phoneContactUrl)) return lead.phoneContactUrl;
  const phone = normalizeLeadPhone(lead.phoneNumber);
  return /^\+?\d{6,15}$/.test(phone) ? `tel:${phone}` : undefined;
}
export function leadName(lead: Pick<SessionLead, "firstName" | "lastName" | "fullName">) {
  return lead.fullName || `${lead.firstName} ${lead.lastName}`.trim();
}
export function leadMutationError(error: unknown, action: "save" | "archive" | "convert") {
  const fallback = action === "archive" ? "Nie udało się usunąć leada z listy. Spróbuj ponownie."
    : action === "convert" ? "Nie udało się dodać leada do klientów. Spróbuj ponownie."
    : "Nie udało się zapisać danych kontaktowych. Sprawdź formularz i spróbuj ponownie.";
  if (!(error instanceof ApiError)) return getErrorMessage(error, fallback);
  if (error.status === 401) return "Sesja wygasła. Zaloguj się ponownie.";
  if (error.status === 403) return "Nie masz uprawnień do zmiany tych danych.";
  if (error.status === 404) return "Ten lead jest już niedostępny. Wróć do listy i odśwież ją.";
  if (error.status === 409 || (error.status === 400 && /already.*convert|już.*klient/i.test(error.message))) return "Ten lead może już być na liście klientów. Odśwież jego dane przed kolejną zmianą.";
  if (error.status === 400 && action === "archive") return "Ten lead ma zaplanowaną konsultację. Najpierw ją odwołaj lub odłącz leada od terminu.";
  if (error.status === 400 && action === "convert" && /location|lokalizacj/i.test(error.message)) return "Wybierz dostępną lokalizację. Trener musi w niej pracować.";
  if ((error.status === 400 || error.status === 422) && /phone|telefon/i.test(error.message)) return "Sprawdź numer telefonu. Powinien zawierać od 6 do 15 cyfr.";
  return getErrorMessage(error, fallback);
}
