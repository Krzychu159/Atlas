import { backendDownload, backendGet } from "../backend";
import { withExpenseErrors } from "./expense-errors";
import type { ExpenseAttachmentKind } from "./expenses";

export type ExpenseReportQuery = { legalEntityId: number; year: number; month: number };

export type ExpenseReportAmounts = {
  netAmount: number;
  vatAmount: number;
  grossAmount: number;
  paidGrossAmount: number;
  unpaidGrossAmount: number;
};

export type ExpenseReportBreakdown = ExpenseReportAmounts & {
  key: string;
  label: string | null;
  count: number;
};

export type ExpenseReportDocument = {
  attachmentId: number | null;
  kind: ExpenseAttachmentKind;
  fileName: string | null;
  contentType: string | null;
  status: string | null;
};

export type ExpenseReportItem = {
  id: number;
  issueDate: string;
  paidAt: string | null;
  category: number;
  paymentStatus: number;
  locationId: number | null;
  locationName: string | null;
  vendorName: string | null;
  vendorNip: string | null;
  invoiceNumber: string | null;
  description: string | null;
  netAmount: number;
  vatAmount: number;
  grossAmount: number;
  currency: string | null;
  documents: ExpenseReportDocument[] | null;
};

export type ExpenseMonthlyReport = ExpenseReportAmounts & {
  legalEntityId: number;
  legalEntityName: string | null;
  legalEntityNip: string | null;
  year: number;
  month: number;
  from: string;
  to: string;
  expenseCount: number;
  currencies: string[] | null;
  documentCount: number;
  skippedDocumentCount: number;
  missingDocumentCount: number;
  byCategory: ExpenseReportBreakdown[] | null;
  byLocation: ExpenseReportBreakdown[] | null;
  expenses: ExpenseReportItem[] | null;
};

export type ExpensePacketSkippedDocument = {
  expenseId: number;
  attachmentId: number | null;
  status: string;
};

export function getExpenseMonthlyReport({ legalEntityId, year, month }: ExpenseReportQuery, signal?: AbortSignal) {
  return withExpenseErrors(backendGet<ExpenseMonthlyReport>("expenses/monthly-report", {
    legalEntityId, year, month,
  }, signal), "Nie udało się pobrać zestawienia kosztów. Spróbuj ponownie.");
}

export async function downloadExpenseMonthlyReport({ legalEntityId, year, month }: ExpenseReportQuery, signal?: AbortSignal) {
  const download = await withExpenseErrors(backendDownload("expenses/monthly-report/pdf", {
    legalEntityId, year, month,
  }, signal), "Nie udało się przygotować PDF. Spróbuj ponownie.");
  if (download.blob.type.split(";")[0].toLowerCase() !== "application/pdf" ||
      await download.blob.slice(0, 5).text() !== "%PDF-") {
    throw new Error("Nie udało się odczytać przygotowanego PDF. Spróbuj ponownie.");
  }
  return { ...download, ...readExpensePacketMetadata(download.headers) };
}

export function expensePacketFileName(report: ExpenseMonthlyReport) {
  const name = (report.legalEntityName || "dzialalnosc").toLowerCase().replace(/ł/g, "l")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
  return `koszty-${name || "dzialalnosc"}-${report.year}-${String(report.month).padStart(2, "0")}.pdf`;
}

// null distinguishes unavailable/invalid metadata from a confirmed zero or an empty list.
export function readExpensePacketMetadata(headers: Headers): {
  documentCount: number | null;
  skippedDocuments: ExpensePacketSkippedDocument[] | null;
} {
  const rawCount = headers.get("X-Expense-Packet-Documents");
  const count = rawCount !== null && /^\d+$/.test(rawCount.trim()) ? Number(rawCount) : NaN;
  const documentCount = Number.isSafeInteger(count) && count >= 0 ? count : null;
  const rawSkipped = headers.get("X-Expense-Packet-Skipped");
  if (rawSkipped === null) return { documentCount, skippedDocuments: null };
  const skippedDocuments: ExpensePacketSkippedDocument[] = [];
  if (!rawSkipped.trim()) return { documentCount, skippedDocuments };
  for (const entry of rawSkipped.split(",")) {
    const match = /^(\d+):(main|\d+):([A-Za-z]+)$/.exec(entry.trim());
    if (!match) return { documentCount, skippedDocuments: null };
    const expenseId = Number(match[1]);
    const attachmentId = match[2] === "main" ? null : Number(match[2]);
    if (!Number.isSafeInteger(expenseId) || expenseId <= 0 ||
        (attachmentId !== null && (!Number.isSafeInteger(attachmentId) || attachmentId <= 0))) {
      return { documentCount, skippedDocuments: null };
    }
    skippedDocuments.push({ expenseId, attachmentId, status: match[3] });
  }
  return { documentCount, skippedDocuments };
}

export function getPreviousExpenseMonth(now = new Date()) {
  const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, "0")}`;
}

export function parseExpenseReportMonth(value: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]);
  return year >= 2000 && year <= 2100 && month >= 1 && month <= 12 ? { year, month } : null;
}

export function formatExpenseReportMonth(year: number, month: number) {
  return new Intl.DateTimeFormat("pl-PL", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, month - 1, 1)));
}

export function isExpenseDocumentIncluded(document: ExpenseReportDocument) {
  return document.status === "Pdf" || document.status === "Image";
}

export function getExpenseReportIssues(report: ExpenseMonthlyReport) {
  return (report.expenses ?? []).flatMap(expense => {
    const documents = expense.documents ?? [];
    const included = documents.filter(isExpenseDocumentIncluded);
    const skippedDocuments = documents.filter(document => !isExpenseDocumentIncluded(document));
    const missingDocuments = included.length === 0;
    const missingInvoice = !included.some(document => document.kind === 0);
    return missingDocuments || missingInvoice || skippedDocuments.length
      ? [{ expense, missingDocuments, missingInvoice, skippedDocuments }] : [];
  });
}

export function expenseDocumentProblem(status: string | null) {
  if (status === "Unsupported") return "Ten format nie trafi do PDF. Dodaj plik PDF, JPG lub PNG.";
  if (status === "NotStored") return "Dodano tylko link do dokumentu. Dodaj plik PDF, JPG lub PNG.";
  if (status === "Failed") return "Nie udało się otworzyć pliku. Sprawdź, czy nie jest uszkodzony lub zabezpieczony hasłem.";
  return "Nie można potwierdzić, czy ten dokument trafi do PDF. Sprawdź plik.";
}

export type ExpenseCurrencyTotals = ExpenseReportAmounts & { currency: string | null; count: number };

// Every group has one currency. Sum integer minor units to avoid accumulating floating-point errors.
export function getExpenseCurrencyTotals(expenses: ExpenseReportItem[]): ExpenseCurrencyTotals[] {
  const groups = new Map<string | null, ExpenseCurrencyTotals>();
  for (const expense of expenses) {
    const currency = expense.currency?.trim().toUpperCase() || null;
    const totals = groups.get(currency) ?? { currency, count: 0, netAmount: 0, vatAmount: 0,
      grossAmount: 0, paidGrossAmount: 0, unpaidGrossAmount: 0 };
    totals.count++;
    totals.netAmount += Math.round(expense.netAmount * 100);
    totals.vatAmount += Math.round(expense.vatAmount * 100);
    const gross = Math.round(expense.grossAmount * 100);
    totals.grossAmount += gross;
    if (expense.paymentStatus === 1) totals.paidGrossAmount += gross;
    else totals.unpaidGrossAmount += gross;
    groups.set(currency, totals);
  }
  return Array.from(groups.values(), totals => ({ ...totals,
    netAmount: totals.netAmount / 100, vatAmount: totals.vatAmount / 100,
    grossAmount: totals.grossAmount / 100, paidGrossAmount: totals.paidGrossAmount / 100,
    unpaidGrossAmount: totals.unpaidGrossAmount / 100,
  })).sort((a, b) => (a.currency ?? "").localeCompare(b.currency ?? "", "pl"));
}

export function groupExpenseReportItems(report: ExpenseMonthlyReport, by: "location" | "category") {
  const groups = new Map<string, { key: string; label: string; expenses: ExpenseReportItem[] }>();
  for (const expense of report.expenses ?? []) {
    const key = by === "location" ? String(expense.locationId ?? "none") : String(expense.category);
    const label = by === "location"
      ? expense.locationName || (report.byLocation ?? []).find(item => item.key === key)?.label ||
        (expense.locationId === null ? "Bez lokalizacji" : "Lokalizacja bez nazwy")
      : key;
    const group = groups.get(key) ?? { key, label, expenses: [] };
    group.expenses.push(expense);
    groups.set(key, group);
  }
  return Array.from(groups.values());
}
