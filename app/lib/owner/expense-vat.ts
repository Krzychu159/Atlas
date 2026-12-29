import { isVatRate, moneyInputCents } from "./vat-utils";
import { parseMonthValue } from "../formatters/month";

export type ExpenseVatForm = {
  amountMode: "net" | "gross";
  amount: string;
  vatAmount: string;
  vatRate: string;
  vatDeductionPercent: string;
  vatDeductionMonth: string;
};

export function expenseAmounts(form: Pick<ExpenseVatForm, "amountMode" | "amount" | "vatAmount">) {
  const amount = moneyInputCents(form.amount), vat = moneyInputCents(form.vatAmount);
  if (amount === null || vat === null) return null;
  const net = form.amountMode === "net" ? amount : amount - vat;
  const gross = form.amountMode === "gross" ? amount : amount + vat;
  if (![net, gross].every(Number.isSafeInteger)) return null;
  return { netAmount: net / 100, vatAmount: vat / 100, grossAmount: gross / 100 };
}

// Only an explicit edit of the amount or rate suggests a new VAT amount.
// Loading a document, changing its description or switching net/gross never re-infers a rate.
export function suggestExpenseVat(amount: string, rate: string, mode: ExpenseVatForm["amountMode"]) {
  const cents = moneyInputCents(amount);
  if (cents === null || !rate || !isVatRate(Number(rate))) return null;
  const vat = mode === "net" ? Math.round(cents * Number(rate) / 100) : cents - Math.round(cents * 100 / (100 + Number(rate)));
  return String(vat / 100);
}

export function expenseVatFields(form: ExpenseVatForm, isUpdate = false) {
  const amounts = expenseAmounts(form);
  const rate = form.vatRate === "" ? null : Number(form.vatRate);
  const percent = Number(form.vatDeductionPercent);
  if (!amounts || (rate !== null && !isVatRate(rate)) || ![0, 50, 100].includes(percent) || (form.vatDeductionMonth && !parseMonthValue(form.vatDeductionMonth))) return null;
  return { ...amounts, vatRate: rate, vatDeductionPercent: percent, vatDeductionMonth: form.vatDeductionMonth || (isUpdate ? "" : null) };
}

export function previewDeductibleVat(vatAmount: number, percent: string) {
  return Math.round(Math.round(vatAmount * 100) * Number(percent) / 100) / 100;
}
