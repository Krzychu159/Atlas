import type { CompanyExpense, ExpenseAttachmentKind } from "./expenses";

export const expenseDocumentAccept = "application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png";
export const expenseAdditionalDocumentLimit = 10;
export type ExpenseDocumentDraft = { id: string; file: File; kind: ExpenseAttachmentKind };

export function hasExpenseMainDocument(expense: CompanyExpense | null) {
  return Boolean(expense?.attachmentFileName || expense?.attachmentUrl);
}

export function getExpenseDocumentCount(expense: CompanyExpense) {
  return Number(hasExpenseMainDocument(expense)) + (expense.attachments?.length ?? 0);
}

export function expenseDocumentCountLabel(count: number) {
  const last = count % 10, lastTwo = count % 100;
  const noun = count === 1 ? "dokument" : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? "dokumenty" : "dokumentów";
  return `${count} ${noun}`;
}

export function expenseCountLabel(count: number) {
  const last = count % 10, lastTwo = count % 100;
  return `${count} ${count === 1 ? "wydatek" : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? "wydatki" : "wydatków"}`;
}

export function expenseDocumentKindLabel(kind: ExpenseAttachmentKind) {
  return kind === 0 ? "Faktura / korekta" : kind === 1 ? "Potwierdzenie przelewu" : "Inny dokument";
}

export function validateExpenseDocument(file: Pick<File, "name" | "type" | "size">) {
  if (!file.size) return "Wybrany plik jest pusty. Wybierz inny plik.";
  const type = file.type.toLowerCase();
  const recognized = ["application/pdf", "image/jpeg", "image/png"].includes(type);
  const extensionOnly = !type || type === "application/octet-stream";
  if (/\.webp$/i.test(file.name) || (!recognized && !(extensionOnly && /\.(pdf|jpe?g|png)$/i.test(file.name)))) {
    return "Dodaj dokument w formacie PDF, JPG lub PNG.";
  }
  return null;
}
