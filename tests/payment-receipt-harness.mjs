import { load } from "./owner-read-harness.mjs";

export const paymentReceiptRules = load("app/lib/payments/receipts.ts", {
  "./display": load("app/lib/payments/display.ts"),
});

export const trainerReceiptRules = load("app/lib/trainer/payment-receipts.ts", {
  "../payments/receipts": paymentReceiptRules,
});

export function receiptReminderHooks(h) {
  return load("app/components/payments/use-payment-receipt-reminder.ts", {
    react: h.react,
    "@/app/lib/backend": { getErrorMessage: (_, fallback) => fallback },
    "@/app/lib/payments/receipts": paymentReceiptRules,
  });
}
