import { ApiError, backendGet, backendPut, isAbortError } from "../backend";
import { parseMonthValue } from "../formatters/month";
import { isVatMonthRange, isVatRate, type VatRate } from "./vat-utils";

export type VatSettingsPayload = {
  vatPayerFrom: string | null;
  vatPayerUntil: string | null;
  vatOpeningCarryForward: number;
};
export type VatLegalEntity = VatSettingsPayload & { legalEntityId: number; legalEntityName: string };
export type VatRateTotal = { rate: VatRate; count: number; gross: number; net: number; vat: number };
export type VatWarnings = {
  paymentsWithoutReceiptCount: number;
  paymentsWithoutReceiptGross: number;
  expensesWithVatWithoutRateCount: number;
  nonPlnItemsCount: number;
};
export type VatMonth = {
  legalEntityId: number;
  legalEntityName: string;
  month: string;
  isVatPayer: boolean;
  isForecast: boolean;
  isPartialMonth: boolean;
  sales: VatRateTotal[];
  refunds: VatRateTotal[];
  outputVat: number;
  inputNet: number;
  inputVat: number;
  deductibleInputVat: number;
  inputExpenseCount: number;
  carryForwardIn: number;
  balance: number;
  vatPayable: number;
  carryForwardOut: number;
  paymentDueDate: string | null;
  warnings: VatWarnings;
};
export type VatSale = {
  kind: "Payment" | "Refund";
  paymentId: number | null;
  clientPackageId: number | null;
  date: string;
  clientId: number | null;
  clientName: string | null;
  packageName: string | null;
  gross: number;
  rate: VatRate;
  rateSource: string;
  net: number;
  vat: number;
  receiptNumber: string | null;
};
export type VatExpense = {
  expenseId: number;
  issueDate: string;
  vendorName: string;
  invoiceNumber: string | null;
  netAmount: number;
  vatAmount: number;
  vatRate: VatRate | null;
  vatDeductionPercent: number;
  deductibleVat: number;
  deductionMonthOverridden: boolean;
};
export type VatMonthDetails = { summary: VatMonth; sales: VatSale[]; expenses: VatExpense[] };
export type VatMonthHistory = { legalEntityId: number; legalEntityName: string; months: VatMonth[] };
export type VatPackage = {
  packageId: number;
  name: string;
  billingMode: "SessionBased" | "PeriodBased";
  billingType: number | string | null;
  vatRate: VatRate | null;
  effectiveVatRate: VatRate;
  rateSource: string;
};

function validId(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Wybierz ponownie pozycję z listy.");
}

// Never pass an unknown server message to the Owner, including validation field names.
async function vatOperation<T>(operation: () => Promise<T>, fallback: string): Promise<T> {
  try { return await operation(); }
  catch (error) {
    if (isAbortError(error) || (error instanceof DOMException && error.name === "AbortError")) throw error;
    if (error instanceof ApiError) {
      const message = error.status === 401 ? "Sesja wygasła. Zaloguj się ponownie."
        : error.status === 403 ? "Prognoza VAT jest dostępna tylko dla właściciela studia."
        : fallback;
      throw new ApiError(message, { status: error.status, path: error.path });
    }
    throw new Error(fallback);
  }
}

function requireData(condition: unknown): asserts condition {
  if (!condition) throw new Error("Nie udało się odczytać danych prognozy VAT.");
}
const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value);
const count = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
function checkCompany(company: VatLegalEntity) {
  requireData(company && Number.isSafeInteger(company.legalEntityId) && company.legalEntityId > 0 && typeof company.legalEntityName === "string");
  requireData(company.vatPayerFrom === null || (typeof company.vatPayerFrom === "string" && parseMonthValue(company.vatPayerFrom)));
  requireData(company.vatPayerUntil === null || (typeof company.vatPayerUntil === "string" && parseMonthValue(company.vatPayerUntil) && company.vatPayerFrom && company.vatPayerUntil >= company.vatPayerFrom));
  requireData(finite(company.vatOpeningCarryForward) && company.vatOpeningCarryForward >= 0);
}
function checkMonth(month: VatMonth, companyId: number) {
  requireData(month && month.legalEntityId === companyId && typeof month.legalEntityName === "string" && parseMonthValue(month.month));
  requireData(typeof month.isVatPayer === "boolean" && typeof month.isForecast === "boolean" && typeof month.isPartialMonth === "boolean");
  requireData([month.outputVat, month.inputNet, month.inputVat, month.deductibleInputVat, month.carryForwardIn, month.balance, month.vatPayable, month.carryForwardOut].every(finite));
  requireData(count(month.inputExpenseCount) && month.vatPayable >= 0 && month.carryForwardOut >= 0);
  requireData(Array.isArray(month.sales) && Array.isArray(month.refunds));
  for (const row of [...month.sales, ...month.refunds]) requireData(row && isVatRate(row.rate) && count(row.count) && [row.gross, row.net, row.vat].every(finite));
  requireData(month.paymentDueDate === null || (typeof month.paymentDueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(month.paymentDueDate)));
  requireData(!month.isVatPayer || month.paymentDueDate !== null);
  const warning = month.warnings;
  requireData(warning && count(warning.paymentsWithoutReceiptCount) && finite(warning.paymentsWithoutReceiptGross) && count(warning.expensesWithVatWithoutRateCount) && count(warning.nonPlnItemsCount));
}
function checkSale(sale: VatSale) {
  requireData(sale && ["Payment", "Refund"].includes(sale.kind) && typeof sale.date === "string" && Number.isFinite(Date.parse(sale.date)));
  requireData(sale.kind !== "Payment" || (Number.isSafeInteger(sale.paymentId) && sale.paymentId! > 0));
  requireData(isVatRate(sale.rate) && [sale.gross, sale.net, sale.vat].every(finite) && typeof sale.rateSource === "string");
}

export function getVatLegalEntities(signal?: AbortSignal) {
  return vatOperation(async () => {
    const data = await backendGet<VatLegalEntity[]>("owner/vat/legal-entities", undefined, signal);
    requireData(Array.isArray(data)); data.forEach(checkCompany); return data;
  }, "Nie udało się pobrać ustawień VAT firm. Spróbuj ponownie.");
}
export function updateVatSettings(id: number, payload: VatSettingsPayload) {
  validId(id);
  return vatOperation(async () => {
    const data = await backendPut<VatLegalEntity>(`owner/vat/legal-entities/${id}/settings`, payload);
    checkCompany(data); requireData(data.legalEntityId === id); return data;
  }, "Nie udało się zapisać ustawień VAT. Sprawdź miesiące i kwotę nadwyżki, a następnie spróbuj ponownie.");
}
export function getVatMonths(id: number, from: string, to: string, signal?: AbortSignal) {
  validId(id);
  if (!isVatMonthRange(from, to)) throw new Error("Wybierz poprawny zakres nie dłuższy niż 36 miesięcy.");
  return vatOperation(async () => {
    const data = await backendGet<VatMonthHistory>(`owner/vat/legal-entities/${id}/months`, { from, to }, signal);
    requireData(data && data.legalEntityId === id && Array.isArray(data.months));
    data.months.forEach(month => { checkMonth(month, id); requireData(month.month >= from && month.month <= to); });
    requireData(new Set(data.months.map(month => month.month)).size === data.months.length);
    return data;
  }, "Nie udało się pobrać historii prognozy VAT. Spróbuj ponownie.");
}
export function getVatMonth(id: number, month: string, signal?: AbortSignal) {
  validId(id);
  if (!parseMonthValue(month)) throw new Error("Wybierz poprawny miesiąc.");
  return vatOperation(async () => {
    const data = await backendGet<VatMonthDetails>(`owner/vat/legal-entities/${id}/months/${month}`, undefined, signal);
    requireData(data && data.summary); checkMonth(data.summary, id); requireData(data.summary.month === month);
    requireData(Array.isArray(data.sales) && Array.isArray(data.expenses)); data.sales.forEach(checkSale);
    for (const expense of data.expenses) requireData(expense && Number.isSafeInteger(expense.expenseId) && expense.expenseId > 0 && [expense.netAmount, expense.vatAmount, expense.deductibleVat].every(finite) && [0, 50, 100].includes(expense.vatDeductionPercent));
    return data;
  }, "Nie udało się pobrać prognozy VAT dla tego miesiąca. Spróbuj ponownie.");
}
export function getVatPackages(signal?: AbortSignal) {
  return vatOperation(async () => {
    const data = await backendGet<VatPackage[]>("owner/vat/packages", undefined, signal);
    requireData(Array.isArray(data));
    for (const item of data) requireData(item && Number.isSafeInteger(item.packageId) && item.packageId > 0 && typeof item.name === "string" && (item.vatRate === null || isVatRate(item.vatRate)) && isVatRate(item.effectiveVatRate) && typeof item.rateSource === "string");
    return data;
  }, "Nie udało się pobrać stawek VAT pakietów. Spróbuj ponownie.");
}
export function updateVatPackageRate(id: number, rate: VatRate | null) {
  validId(id);
  if (rate !== null && !isVatRate(rate)) throw new Error("Wybierz stawkę VAT z listy.");
  // The contract does not define the response. Refresh the authoritative lists after saving.
  return vatOperation(() => backendPut<unknown>(`owner/vat/packages/${id}/rate`, { vatRate: rate }), "Nie udało się zapisać stawki VAT pakietu. Spróbuj ponownie.");
}
export function updateVatPaymentRate(id: number, rate: VatRate | null) {
  validId(id);
  if (rate !== null && !isVatRate(rate)) throw new Error("Wybierz stawkę VAT z listy.");
  return vatOperation(() => backendPut<VatSale>(`owner/vat/payments/${id}/rate`, { vatRate: rate }), "Nie udało się zapisać stawki VAT wpłaty. Odśwież prognozę i spróbuj ponownie.");
}
