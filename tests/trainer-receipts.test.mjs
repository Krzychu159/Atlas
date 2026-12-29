import test from "node:test";
import assert from "node:assert/strict";
import { load, hooks, find, deferred, settle } from "./owner-read-harness.mjs";
import { receiptReminderHooks, trainerReceiptRules as receiptRules } from "./payment-receipt-harness.mjs";

test("trainer receipts use the trainer portal endpoints", async () => {
  const calls = [];
  const record = method => async (path, body) => { calls.push([method, path, body]); return {}; };
  const portal = load("app/lib/trainer/portal.ts", { "../backend": { backendGet: record("GET"), backendPost: record("POST"), backendPut: record("PUT"), backendPatch: record("PATCH"), backendDelete: record("DELETE") } });
  await portal.getTrainerPortalPendingReceipts();
  await portal.issueTrainerPortalPaymentReceipt(12);
  await portal.cancelTrainerPortalPaymentReceipt(12);
  assert.deepEqual(calls.shift().slice(0, 2), ["GET", "trainer-portal/receipts/pending"]);
  assert.deepEqual(calls.map(call => [call[0], call[1]]), [
    ["POST", "trainer-portal/payments/12/receipt/issue"],
    ["POST", "trainer-portal/payments/12/receipt/cancel"],
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0][2])), { receiptNumber: null });
  assert.equal(calls[1][2], undefined);
});

test("receipt errors from the server are shown in Polish", () => {
  const { userMessage } = load("app/lib/user-messages.ts");
  const fallback = "Nie udało się oznaczyć paragonu.";
  for (const [message, expected] of [
    ["Only confirmed payments can receive a receipt.", "Paragon można oznaczyć dopiero po potwierdzeniu wpłaty."],
    ["Receipt has already been issued for this payment.", "Paragon za tę wpłatę jest już oznaczony jako wystawiony."],
    ["Only issued receipts can be cancelled.", "Ta wpłata nie ma wystawionego paragonu, więc nie ma czego cofać."],
    ["Trainer does not have access to this client.", "Ten klient nie jest przypisany do Ciebie."],
  ]) assert.equal(userMessage(message, fallback), expected);
});

test("a cancelled receipt no longer counts as issued", () => {
  const { isPaymentReceiptIssued } = load("app/lib/payments/display.ts");
  assert.equal(isPaymentReceiptIssued({ receiptStatus: "Issued", receiptNumber: "P/1" }), true);
  assert.equal(isPaymentReceiptIssued({ receiptStatus: "Cancelled", receiptNumber: "P/1", receiptIssuedAt: "2026-11-04T10:00:00Z" }), false);
  for (const receiptStatus of ["Pending", "ManualRequired", "Failed"]) assert.equal(isPaymentReceiptIssued({ receiptStatus }), false);
});

const confirmedPayment = {
  id: 12, clientId: 7, clientName: "Anna Kowalska", clientPackageId: 71,
  packageName: "8 treningów", amount: 120, currency: "PLN", method: 3,
  status: 2, confirmedAt: "2026-11-04T10:00:00Z", paymentDate: "2026-11-04T10:00:00Z",
  appliedToPackageAmount: 120, balanceCreditAmount: 0,
  receiptRequired: true, receiptStatus: "ManualRequired", receiptNumber: null, receiptIssuedAt: null,
};

const reportedPayment = { ...confirmedPayment, status: 1, source: 2, confirmedAt: null, canConfirm: true, receiptRequired: false };

function paymentPage({ basePath = "/trainer", payment = confirmedPayment, reported = null, create, confirm, issue, failRefresh = false } = {}) {
  const h = hooks(), calls = { create: 0, confirm: [], issue: [], issuePortal: [] };
  let saved = null;
  const client = { id: 7, fullName: "Anna Kowalska", locationId: 1, isArchived: false };
  const createPayment = async () => {
    calls.create += 1;
    saved = create ? await create() : payment;
    return saved;
  };
  const confirmPayment = async id => {
    calls.confirm.push(id);
    saved = confirm ? await confirm() : payment;
    return saved;
  };
  const issuePayment = async (id, portal) => {
    calls.issue.push(id);
    calls.issuePortal.push(portal);
    const updated = issue ? await issue() : { ...payment, receiptStatus: "Issued", receiptIssuedAt: "2026-11-04T10:05:00Z" };
    saved = { ...(saved || payment), ...updated };
    return updated;
  };
  const readBilling = async () => {
    if (saved && failRefresh) throw new Error("offline");
    return {
      clientId: 7, clientName: client.fullName, currentBalance: 0, totalAmountDue: saved ? 0 : 120,
      activeClientPackageId: 71, activePackageAmountDue: saved ? 0 : 120,
      packages: [{ clientPackageId: 71, packageName: "8 treningów", amountDue: saved ? 0 : 120, isActive: true }],
      payments: saved ? [saved] : reported ? [reported] : [],
    };
  };
  const Entry = () => null;
  const confirmation = load("app/components/payments/PaymentActionConfirmModal.tsx");
  class ApiError extends Error {}
  const errors = load("app/lib/trainer/payment-errors.ts", {
    "@/app/lib/backend": { ApiError, getErrorMessage: (_, fallback) => fallback },
  });
  const Page = load("app/(app)/owner/clients/[id]/payments/ClientPaymentsPageClient.tsx", {
    react: h.react,
    "@/app/components/payments/PaymentEntryModal": { PaymentEntryModal: Entry },
    "@/app/components/payments/PaymentActionConfirmModal": confirmation,
    "@/app/components/payments/use-payment-receipt-reminder": receiptReminderHooks(h),
    "@/app/lib/backend": { ApiError },
    "@/app/lib/owner/billing": { ...load("app/lib/owner/billing.ts"), getClientBilling: readBilling, confirmClientPayment: confirmPayment, issuePaymentReceipt: id => issuePayment(id, "owner") },
    "@/app/lib/owner/clients": {
      getClient: async () => client, getClientSubscription: async () => ({ nextPackage: null }),
      getClientSubscriptionUsage: async () => null, getClientRefunds: async () => ({ items: [] }),
    },
    "@/app/lib/owner/packages": { getPackages: async () => [] },
    "@/app/lib/owner/staff-payment-intent": { createStaffPaymentIntent: () => ({ execute: async () => ({ recovered: false, payment: await createPayment() }) }) },
    "@/app/lib/trainer/portal": {
      getTrainerPortalClient: async () => client, getTrainerPortalClientBilling: readBilling,
      getTrainerPortalClientSubscription: async () => null, getTrainerPortalClientSubscriptionUsage: async () => null,
      createTrainerPortalClientPayment: createPayment,
      confirmTrainerPortalPayment: confirmPayment,
      issueTrainerPortalPaymentReceipt: id => issuePayment(id, "trainer"),
    },
    "@/app/lib/trainer/packages": { getTrainerPackages: async () => [] },
    "@/app/lib/trainer/portal-mappers": { trainerPortalClientToClient: value => value },
    "@/app/lib/trainer/payment-errors": errors,
    "@/app/lib/trainer/payment-receipts": receiptRules,
    "@/app/lib/period-packages": { isSessionPackage: () => true },
    "@/app/lib/session-corrections": { useSessionCorrectionRevision: () => 0, usePaymentDateCorrectionRevision: () => 0, notifyClientPaymentChanged() {} },
  }, { window: { ...h.window, location: { search: "" } }, URLSearchParams }).default;
  const render = () => h.render(Page, { clientIdParam: "7", basePath });
  const entry = () => find(render(), node => node.type === Entry);
  const reminder = () => find(render(), node => node.type === confirmation.PaymentActionConfirmModal && node.props.cancelLabel === "Zrobię to później");
  return {
    h, calls, render, entry, reminder,
    async start() { render(); h.commit(); h.timers(); await settle(); render(); },
    open() { find(render(), node => typeof node.props.onAddPayment === "function").props.onAddPayment(); },
    save: () => entry().props.onSubmit(),
    openConfirmation() { find(render(), node => node.props.emptyTitle === "Brak wpłat klienta").props.onConfirm(reported); },
    confirmation: () => find(render(), node => node.type === confirmation.PaymentActionConfirmModal && node.props.confirmLabel === "Potwierdź wpłatę"),
    history: () => find(render(), node => node.props.emptyTitle === "Brak wpłat klienta")?.props.payments,
    modal: () => confirmation.PaymentActionConfirmModal(reminder().props),
  };
}

function trainerPaymentsPage({ payment = confirmedPayment, reported = reportedPayment, confirm, issue } = {}) {
  const h = hooks(), calls = { confirm: [], issue: [] };
  const confirmation = load("app/components/payments/PaymentActionConfirmModal.tsx");
  class ApiError extends Error {}
  const errors = load("app/lib/trainer/payment-errors.ts", {
    "@/app/lib/backend": { ApiError, getErrorMessage: (_, fallback) => fallback },
  });
  const Page = load("app/(app)/trainer/payments/page.tsx", {
    react: h.react,
    "@/app/components/payments/PaymentActionConfirmModal": confirmation,
    "@/app/lib/backend": { ApiError },
    "@/app/lib/owner/billing": load("app/lib/owner/billing.ts"),
    "@/app/lib/trainer/payment-errors": errors,
    "@/app/lib/trainer/payment-receipts": receiptRules,
    "@/app/lib/trainer/portal": {
      getTrainerPortalPendingPayments: async () => [reported],
      getTrainerPortalPendingReceipts: async () => [],
      confirmTrainerPortalPayment: async id => { calls.confirm.push(id); return confirm ? confirm() : payment; },
      issueTrainerPortalPaymentReceipt: async id => { calls.issue.push(id); return issue ? issue() : { ...payment, receiptStatus: "Issued" }; },
    },
    "@/app/lib/session-corrections": { useClientPaymentRevision: () => 0, usePaymentDateCorrectionRevision: () => 0, notifyClientPaymentChanged() {} },
  }).default;
  const render = () => h.render(Page);
  const list = () => find(render(), node => node.props.dateCorrectionPortal === "trainer");
  return {
    h, calls, render,
    async start() { render(); h.commit(); await settle(); render(); },
    openConfirmation() { list().props.onConfirm(reported); },
    confirmation: () => find(render(), node => node.type === confirmation.PaymentActionConfirmModal && node.props.confirmLabel === "Potwierdź wpłatę"),
    reminder: () => find(render(), node => node.type === confirmation.PaymentActionConfirmModal && node.props.cancelLabel === "Zrobię to później"),
    history: () => list().props.payments,
  };
}

test("the reminder opens only after saving, and deferring keeps the payment without issuing a receipt", async () => {
  const pending = deferred();
  const page = paymentPage({ create: () => pending.promise });
  await page.start();
  page.open();
  const saving = page.save();
  await page.save();
  assert.equal(page.calls.create, 1);
  assert.equal(page.reminder(), null);
  pending.resolve(confirmedPayment);
  await saving;
  assert.equal(page.entry().props.open, false);
  assert.equal(page.reminder().props.payment.id, 12);
  assert.equal(page.reminder().props.payment.amount, 120);
  assert.deepEqual(page.calls.issue, []);
  page.reminder().props.onClose();
  assert.equal(page.reminder(), null);
  assert.equal(page.history()[0].id, 12);
  assert.equal(page.history()[0].receiptStatus, "ManualRequired");
  await find(page.render(), node => typeof node.props.onRefresh === "function").props.onRefresh();
  assert.equal(page.reminder(), null, "refreshing existing payments does not reopen the reminder");
  page.h.unmount();
});

test("marking the new payment issues its receipt once and updates the history", async () => {
  const pending = deferred();
  const page = paymentPage({ issue: () => pending.promise });
  await page.start(); page.open(); await page.save();
  page.reminder().props.onConfirm();
  page.reminder().props.onConfirm();
  page.reminder().props.onClose();
  assert.deepEqual(page.calls.issue, [12]);
  assert.equal(page.reminder().props.processing, true);
  for (const label of ["Zrobię to później", "Oznacz jako wystawiony"]) {
    assert.equal(find(page.modal(), node => node.props.children === label).props.disabled, true);
  }
  pending.resolve({ ...confirmedPayment, receiptStatus: "Issued", receiptIssuedAt: "2026-11-04T10:05:00Z" });
  await settle();
  assert.equal(page.reminder(), null);
  assert.equal(page.history()[0].receiptStatus, "Issued");
  assert.equal(page.calls.create, 1);
  page.h.unmount();
});

test("a failed receipt can be retried in the reminder without creating another payment", async () => {
  let attempts = 0;
  const page = paymentPage({ issue: async () => {
    if (++attempts === 1) throw new Error("offline");
    return { ...confirmedPayment, receiptStatus: "Issued" };
  } });
  await page.start(); page.open(); await page.save();
  page.reminder().props.onConfirm(); await settle();
  assert.equal(page.entry().props.open, false);
  assert.equal(page.reminder().props.processing, false);
  assert.equal(find(page.modal(), node => node.props.role === "alert").props.children, "Nie udało się oznaczyć paragonu.");
  assert.equal(page.history()[0].receiptStatus, "ManualRequired");
  page.reminder().props.onConfirm(); await settle();
  assert.equal(page.reminder(), null);
  assert.deepEqual(page.calls.issue, [12, 12]);
  assert.equal(page.calls.create, 1);
  page.h.unmount();
});

test("the reminder respects receipt eligibility", async () => {
  for (const overrides of [
    { payment: { ...confirmedPayment, receiptRequired: false } },
    { payment: { ...confirmedPayment, receiptRequired: undefined } },
    { payment: { ...confirmedPayment, status: 1, confirmedAt: null } },
    { payment: { ...confirmedPayment, status: 5 } },
    { payment: { ...confirmedPayment, receiptStatus: "Issued" } },
  ]) {
    const page = paymentPage(overrides);
    await page.start(); page.open(); await page.save();
    assert.equal(page.calls.create, 1);
    assert.equal(page.reminder(), null);
    assert.deepEqual(page.calls.issue, []);
    page.h.unmount();
  }
});

test("a rejected payment save keeps its form open without a receipt reminder", async () => {
  const page = paymentPage({ create: async () => { throw new Error("offline"); } });
  await page.start(); page.open(); await page.save();
  assert.equal(page.entry().props.open, true);
  assert.equal(page.reminder(), null);
  assert.deepEqual(page.calls.issue, []);
  page.h.unmount();
});

test("a billing refresh failure still allows marking the successfully saved payment", async () => {
  const page = paymentPage({ failRefresh: true });
  await page.start(); page.open(); await page.save();
  assert.equal(page.reminder().props.payment.id, 12);
  page.reminder().props.onConfirm(); await settle();
  assert.equal(page.reminder(), null);
  assert.deepEqual(page.calls.issue, [12]);
  assert.equal(page.calls.create, 1);
  page.h.unmount();
});

for (const [view, fixture] of [["trainer client profile", paymentPage], ["owner client profile", options => paymentPage({ ...options, basePath: "/owner" })], ["trainer payment list", trainerPaymentsPage]]) {
  test(`${view}: confirming a client-reported payment opens its receipt reminder after success`, async () => {
    const pending = deferred();
    const page = fixture({ reported: reportedPayment, confirm: () => pending.promise });
    await page.start(); page.openConfirmation();
    const confirming = page.confirmation().props.onConfirm();
    assert.equal(page.reminder(), null);
    assert.deepEqual(page.calls.confirm, [12]);
    pending.resolve(confirmedPayment);
    await confirming; await settle();
    assert.equal(page.confirmation(), null, "the reminder replaces the payment confirmation");
    assert.equal(page.reminder().props.payment.id, 12);
    assert.equal(page.reminder().props.payment.status, 2);
    assert.equal(page.reminder().props.payment.receiptRequired, true, "eligibility comes from the confirmed payment");
    assert.deepEqual(page.calls.issue, []);
    page.reminder().props.onClose();
    assert.equal(page.reminder(), null);
    assert.equal(page.history()[0].status, 2, "deferring the receipt preserves the confirmed payment");
    assert.deepEqual(page.calls.confirm, [12]);
    page.h.unmount();
  });

  test(`${view}: retrying the receipt never reconfirms the payment and blocks duplicate clicks`, async () => {
    const pending = deferred();
    let attempts = 0;
    const page = fixture({ reported: reportedPayment, issue: async () => {
      if (++attempts === 1) throw new Error("offline");
      return pending.promise;
    } });
    await page.start(); page.openConfirmation();
    await page.confirmation().props.onConfirm(); await settle();
    page.reminder().props.onConfirm();
    page.reminder().props.onConfirm(); await settle();
    assert.equal(page.reminder().props.error, "Nie udało się oznaczyć paragonu.");
    assert.deepEqual(page.calls.issue, [12]);
    page.reminder().props.onConfirm();
    page.reminder().props.onConfirm();
    page.reminder().props.onClose();
    assert.equal(page.reminder().props.processing, true);
    assert.equal(page.reminder().props.error, null);
    pending.resolve({ ...confirmedPayment, receiptStatus: "Issued" });
    await settle();
    assert.equal(page.reminder(), null);
    assert.deepEqual(page.calls.issue, [12, 12]);
    assert.deepEqual(page.calls.confirm, [12]);
    assert.ok(page.history().every(payment => payment.receiptStatus === "Issued"));
    page.h.unmount();
  });

  test(`${view}: failed confirmation and payments without a receipt to issue do not open the reminder`, async () => {
    for (const options of [
      { confirm: async () => { throw new Error("offline"); } },
      { payment: { ...confirmedPayment, receiptRequired: false } },
      { payment: { ...confirmedPayment, receiptStatus: "Issued" } },
      { payment: { ...confirmedPayment, status: 1, confirmedAt: null } },
    ]) {
      const page = fixture({ reported: reportedPayment, ...options });
      await page.start(); page.openConfirmation();
      await page.confirmation().props.onConfirm(); await settle();
      assert.equal(page.reminder(), null);
      assert.deepEqual(page.calls.confirm, [12]);
      assert.deepEqual(page.calls.issue, []);
      page.h.unmount();
    }
  });
}

test("the owner adding a payment can defer or immediately mark its receipt through the owner portal", async () => {
  const page = paymentPage({ basePath: "/owner" });
  await page.start(); page.open(); await page.save();
  assert.equal(page.entry().props.open, false);
  assert.equal(page.reminder().props.payment.id, 12);
  assert.deepEqual(page.calls.issue, []);
  page.reminder().props.onClose();
  assert.equal(page.reminder(), null);
  assert.equal(page.history()[0].receiptStatus, "ManualRequired");
  page.open(); page.entry().props.onAmountChange("120"); await page.save();
  page.reminder().props.onConfirm(); await settle();
  assert.equal(page.reminder(), null);
  assert.deepEqual(page.calls.issuePortal, ["owner"]);
  assert.equal(page.history()[0].receiptStatus, "Issued");
  page.h.unmount();
});
