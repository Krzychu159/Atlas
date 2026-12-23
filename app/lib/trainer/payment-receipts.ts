import type { ClientPayment } from "../owner/billing";
import { isPaymentConfirmed, isPaymentReceiptIssued } from "../payments/display";

export function needsTrainerPaymentReceipt(payment: ClientPayment) {
  return (
    payment.receiptRequired === true &&
    isPaymentConfirmed(payment) &&
    !isPaymentReceiptIssued(payment)
  );
}
