import { parseMonthValue, shiftMonthValue } from "../formatters/month";
import type { VatLegalEntity, VatSettingsPayload } from "./vat";

export const VAT_RATES = [0, 5, 8, 23] as const;
export type VatRate = (typeof VAT_RATES)[number];

export function isVatRate(value: unknown): value is VatRate {
  return typeof value === "number" && (VAT_RATES as readonly number[]).includes(value);
}

// Parse money as cents first. Reject exponent notation, excess decimals and unsafe integers.
export function moneyInputCents(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^-?\d{1,12}(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.replace(/^-/, "").split(".");
  const cents = (Number(whole) * 100 + Number(fraction.padEnd(2, "0"))) * (normalized.startsWith("-") ? -1 : 1);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function vatHistoryRange(month: string) {
  const from = shiftMonthValue(month, -11);
  if (!from) throw new Error("Wybierz poprawny miesiąc.");
  return { from, to: month };
}

export function isVatMonthRange(from: string, to: string) {
  const start = parseMonthValue(from), end = parseMonthValue(to);
  if (!start || !end || from > to) return false;
  return (end.year - start.year) * 12 + end.month - start.month < 36;
}

export type VatSettingsForm = {
  enabled: boolean;
  from: string;
  until: string;
  opening: string;
};

export function vatSettingsForm(company: VatLegalEntity): VatSettingsForm {
  return { enabled: company.vatPayerFrom !== null, from: company.vatPayerFrom ?? "", until: company.vatPayerUntil ?? "", opening: String(company.vatOpeningCarryForward) };
}

export function vatSettingsError(form: VatSettingsForm) {
  if (!form.enabled) return null;
  if (!parseMonthValue(form.from)) return "Wybierz pierwszy miesiąc rozliczania VAT.";
  if (form.until && (!parseMonthValue(form.until) || form.until < form.from)) return "Ostatni miesiąc nie może być wcześniejszy niż pierwszy.";
  const opening = moneyInputCents(form.opening);
  if (opening === null || opening < 0) return "Podaj nadwyżkę nie mniejszą niż 0, z dokładnością do grosza.";
  return null;
}

export function vatSettingsPayload(form: VatSettingsForm): VatSettingsPayload {
  const error = vatSettingsError(form);
  if (error) throw new Error(error);
  return form.enabled
    ? { vatPayerFrom: form.from, vatPayerUntil: form.until || null, vatOpeningCarryForward: moneyInputCents(form.opening)! / 100 }
    : { vatPayerFrom: null, vatPayerUntil: null, vatOpeningCarryForward: 0 };
}

const rateSources: Record<string, string> = {
  Payment: "Ustawiona dla wpłaty",
  Package: "Ustawiona dla pakietu",
  PeriodPackage: "Domyślna dla usługi okresowej",
  GroupPackage: "Domyślna dla zajęć grupowych",
  SessionPackage: "Domyślna dla treningów",
  NoPackage: "Domyślna dla wpłaty bez pakietu",
};

export function vatRateSourceLabel(source: string) {
  return Object.hasOwn(rateSources, source) ? rateSources[source] : "Stawka automatyczna";
}

export function formatVatPaymentDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Brak daty" : new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "medium", timeStyle: "short" }).format(date);
}
