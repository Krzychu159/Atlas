import test from "node:test";
import assert from "node:assert/strict";
import { load, hooks, find, deferred, settle } from "./owner-read-harness.mjs";
import { receiptReminderHooks } from "./payment-receipt-harness.mjs";

const payment = {
  id: 12, clientId: 7, clientName: "Anna Kowalska", clientPackageId: 71, packageName: "Zajęcia grupowe",
  amount: 120, currency: "PLN", method: 3, status: 2, confirmedAt: "2026-11-04T10:00:00Z",
  receiptRequired: true, receiptStatus: "ManualRequired",
};

function fixture({ confirmed = payment, issue, create, confirm } = {}) {
  const h = hooks(), calls = { create: 0, confirm: [], issue: [], busy: [] };
  const enrollment = {
    id: 1, sessionId: 10, clientId: 7, clientName: "Anna Kowalska", clientPackageId: 71,
    status: "AwaitingPayment", amountDue: 120, currency: "PLN", packageTotalPrice: 120, packageAmountPaid: 0,
    allowedActions: ["RecordPayment"], pendingPayments: [{ paymentId: 12, amount: 120, currency: "PLN", status: "PendingConfirmation" }],
  };
  const Component = load("app/(app)/owner/schedule/components/GroupEnrollmentsSection.tsx", {
    react: h.react,
    "react-dom": { createPortal: children => children },
    "@/app/components/payments/PaymentActionConfirmModal": load("app/components/payments/PaymentActionConfirmModal.tsx"),
    "@/app/components/payments/use-payment-receipt-reminder": receiptReminderHooks(h),
    "@/app/lib/session-corrections": { useClientPaymentRevision: () => 0, notifyClientPaymentChanged() {} },
    "@/app/lib/group-sessions": { groupSeatsLabel: () => "25 miejsc", isCancelledParticipant: () => false },
    "@/app/lib/period-packages": { formatPeriodAmount: value => `${value} zł` },
    "@/app/lib/owner/group-enrollments": {
      getGroupEnrollments: async () => ({ items: [enrollment], page: 1, pageSize: 25, totalCount: 1, totalPages: 1 }),
      getGroupEnrollment: async () => enrollment,
      groupEnrollmentStatus: () => "Oczekuje na płatność", groupEnrollmentError: () => "Nie udało się zapisać zmiany.",
    },
    "@/app/lib/owner/staff-payment-intent": { createStaffPaymentIntent: () => ({ execute: async () => { calls.create++; return { recovered: false, payment: create ? await create() : confirmed }; } }) },
    "@/app/lib/owner/billing": {
      ...load("app/lib/owner/billing.ts"),
      confirmClientPayment: async id => { calls.confirm.push(id); return confirm ? confirm() : confirmed; },
      issuePaymentReceipt: async id => { calls.issue.push(id); return issue ? issue() : { ...confirmed, receiptStatus: "Issued" }; },
    },
  }, { document: { body: {} }, window: { addEventListener() {}, removeEventListener() {} } }).default;
  const onBusyChange = value => calls.busy.push(value);
  const render = () => h.render(Component, {
    session: { id: 10, locationId: 2, status: "Planned", availableSeats: 25, startAt: "2026-11-05T12:00:00Z", participants: [] },
    canConfirm: true, onBusyChange,
  });
  return {
    h, calls, render,
    async start() { render(); h.commit(); await settle(); render(); },
    async add() {
      find(render(), node => node.props.children === "Dodaj wpłatę").props.onClick(); await settle();
      find(render(), node => node.props.title === "Dodaj wpłatę").props.onSubmit(); await settle();
    },
    async confirm() {
      find(render(), node => Array.isArray(node.props.children) && node.props.children[0] === "Potwierdź wpłatę ").props.onClick();
      find(render(), node => node.props.title === "Potwierdź otrzymaną wpłatę").props.onConfirm(); await settle();
    },
    reminder: () => find(render(), node => node.props.cancelLabel === "Zrobię to później"),
  };
}

for (const action of ["add", "confirm"]) {
  test(`group enrollment: ${action} opens the receipt reminder and deferring keeps the payment`, async () => {
    const f = fixture();
    await f.start(); await f[action]();
    assert.equal(f.reminder().props.payment.id, 12);
    assert.deepEqual(f.calls.issue, []);
    f.render(); f.h.commit();
    assert.equal(f.calls.busy.at(-1), true, "the parent window stays open while the receipt reminder is visible");
    f.reminder().props.onClose();
    assert.equal(f.reminder(), null);
    assert.equal(f.calls.create, action === "add" ? 1 : 0);
    assert.deepEqual(f.calls.confirm, action === "confirm" ? [12] : []);
    f.h.unmount();
  });

  test(`group enrollment: ${action} allows retrying only the receipt without duplicating a payment`, async () => {
    const pending = deferred();
    let attempts = 0;
    const f = fixture({ issue: async () => { if (++attempts === 1) throw new Error("offline"); return pending.promise; } });
    await f.start(); await f[action]();
    f.reminder().props.onConfirm(); await settle();
    assert.equal(f.reminder().props.error, "Nie udało się oznaczyć paragonu.");
    f.reminder().props.onConfirm(); f.reminder().props.onConfirm(); f.reminder().props.onClose();
    assert.equal(f.reminder().props.processing, true);
    pending.resolve({ ...payment, receiptStatus: "Issued" }); await settle();
    assert.equal(f.reminder(), null);
    assert.deepEqual(f.calls.issue, [12, 12]);
    assert.equal(f.calls.create, action === "add" ? 1 : 0);
    assert.deepEqual(f.calls.confirm, action === "confirm" ? [12] : []);
    f.h.unmount();
  });
}

test("group enrollment does not remind after a failed payment or when a receipt is not required", async () => {
  for (const action of ["add", "confirm"]) for (const options of [
    { confirmed: { ...payment, receiptRequired: false } },
    { confirmed: { ...payment, receiptStatus: "Issued" } },
    { create: async () => { throw new Error("offline"); }, confirm: async () => { throw new Error("offline"); } },
  ]) {
    const f = fixture(options);
    await f.start(); await f[action]();
    assert.equal(f.reminder(), null);
    assert.deepEqual(f.calls.issue, []);
    f.h.unmount();
  }
});
