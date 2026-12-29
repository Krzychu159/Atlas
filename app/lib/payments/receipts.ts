import type { ClientPayment } from "../owner/billing";
import { isPaymentConfirmed, isPaymentReceiptIssued } from "./display";

export function needsPaymentReceipt(payment: ClientPayment) {
  return (
    payment.receiptRequired === true &&
    isPaymentConfirmed(payment) &&
    !isPaymentReceiptIssued(payment)
  );
}
