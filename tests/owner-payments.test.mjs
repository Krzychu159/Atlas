import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, hooks, find, deferred, settle } from "./owner-read-harness.mjs";
import { receiptReminderHooks } from "./payment-receipt-harness.mjs";

const month = load("app/lib/formatters/month.ts");
const filtersModule = load("app/(app)/owner/payments/components/PaymentFilters.tsx", { "@/app/lib/formatters/month": month });
const { paymentListQuery } = load("app/lib/owner/payment-list-query.ts", { "../formatters/month": month });
const { PaymentTotalsSummary } = load("app/(app)/owner/payments/components/PaymentTotalsSummary.tsx");
const totals = [{ currency: "PLN", confirmedCount: 44, confirmedAmount: 18450, pendingCount: 3, pendingAmount: 1200, excludedCount: 1, excludedAmount: 400 }];
const zeroTotals = [{ currency: "PLN", confirmedCount: 0, confirmedAmount: 0, pendingCount: 0, pendingAmount: 0, excludedCount: 0, excludedAmount: 0 }];
const summaryText = value => renderToStaticMarkup(React.createElement(PaymentTotalsSummary, { totals: value, loading: false, expanded: true, onExpandedChange() {} })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("receipt choices preserve false on the wire, omit the default and never add receiptStatus", async () => {
  const requests = [], signal = new AbortController().signal;
  const backend = load("app/lib/backend.ts", {}, {
    Headers, Response, URLSearchParams,
    fetch: async (url, options) => {
      requests.push({ url: new URL(url, "http://atlas.test"), options });
      return Response.json({ items: [], page: 1, pageSize: 25, totalCount: 48, totalPages: 2, totals });
    },
  });
  const { getOwnerPayments } = load("app/lib/owner/billing.ts", { "../backend": backend });
  for (const [choice, expected] of [["all", null], ["true", "true"], ["false", "false"]]) {
    const query = paymentListQuery({ ...filtersModule.getDefaultPaymentFilters(), hasReceipt: choice, status: "2" }, 2, 25, 4);
    const response = await getOwnerPayments(query, signal);
    const request = requests.at(-1);
    const params = new URLSearchParams([...request.url.searchParams].map(([key, value]) => [key.toLowerCase(), value]));
    assert.equal(params.get("hasreceipt"), expected);
    assert.equal(params.has("receiptstatus"), false);
    assert.equal(params.get("status"), "2");
    assert.equal(params.get("locationid"), "4");
    assert.equal(params.get("page"), "2");
    assert.equal(request.options.signal, signal);
    assert.equal(response.totals[0].confirmedAmount, 18450);
  }
});

test("Owner receipt filter offers three choices, counts as active and clears with all filters", () => {
  const defaults = filtersModule.getDefaultPaymentFilters(), changes = [];
  const render = (value, serverPagination = true) => filtersModule.PaymentFilters({ serverPagination, value, advancedOpen: true, onAdvancedOpenChange() {}, onChange: next => changes.push(next), onClear() {} });
  const tree = render(defaults);
  const select = find(tree.props.advanced, node => node.props.label === "Paragon");
  assert.deepEqual(Array.from(select.props.options, option => option.label), ["Wszystkie", "Z paragonem", "Bez paragonu"]);
  assert.equal(select.props.value, "all");
  assert.equal(tree.props.advancedActiveCount, 0);
  select.props.onChange("false");
  const active = render(changes.at(-1));
  assert.equal(active.props.advancedActiveCount, 1);
  assert.equal(active.props.canClear, true);
  assert.equal(find(render(defaults, false).props.advanced, node => node.props.label === "Paragon"), null);
});

function paymentsFixture(search = "", response = query => ({ items: [{ id: query.page, amount: 1 }], page: query.page, pageSize: 25, totalCount: 48, totalPages: 2, totals }), actions = {}) {
  const h = hooks(), queries = [], urls = [], state = { response, locationId: 2, trainers: [] };
  const reader = load("app/(app)/owner/components/use-owner-read.ts", { react: h.react, "@/app/lib/backend": { getErrorMessage: (_, fallback) => fallback } }, { setTimeout: h.window.setTimeout, clearTimeout: h.window.clearTimeout });
  const urlState = load("app/(app)/owner/components/list-url-state.ts");
  const Page = load("app/(app)/owner/payments/page.tsx", {
    react: h.react,
    "next/navigation": { usePathname: () => "/owner/payments", useSearchParams: () => new URLSearchParams(search) },
    "@/app/lib/owner/location-filter": { useOwnerLocationFilter: () => ({ selectedLocationId: state.locationId }) },
    "@/app/lib/session-corrections": { usePaymentDateCorrectionRevision: () => 0, notifyClientPaymentChanged() {} },
    "@/app/components/payments/use-payment-receipt-reminder": receiptReminderHooks(h),
    "@/app/components/payments/PaymentActionConfirmModal": load("app/components/payments/PaymentActionConfirmModal.tsx"),
    "@/app/lib/owner/payment-list-query": { paymentListQuery },
    "@/app/lib/formatters/month": month,
    "./components/PaymentFilters": filtersModule,
    "./components/PaymentTotalsSummary": { PaymentTotalsSummary },
    "../components/use-owner-read": reader,
    "../components/list-url-state": { ...urlState, useListUrlSync: params => urls.push(params), useListScrollRestoration() {} },
    "@/app/lib/owner/billing": { ...load("app/lib/owner/billing.ts"), getOwnerPayments: async query => { queries.push(query); return state.response(query); }, confirmClientPayment: actions.confirm, issuePaymentReceipt: actions.issue },
    "@/app/lib/owner/trainers": { getTrainers: async () => state.trainers },
  }).default;
  const root = () => Page().props.children;
  const render = () => { const element = root(); return h.render(element.type, element.props); };
  const flush = async () => { render(); h.commit(); h.timers(); await settle(); return render(); };
  const filter = tree => find(tree, node => node.props.value?.hasReceipt !== undefined);
  const summary = tree => find(tree, node => node.type === PaymentTotalsSummary);
  return { h, render, flush, filter, summary, queries, urls, state };
}

test("payment trainer filter excludes inactive trainers from the full trainer list", async () => {
  const f = paymentsFixture();
  f.state.trainers = [
    { id: 1, fullName: "Adam Aktywny", status: "Active" },
    { id: 2, fullName: "Tomasz Nieaktywny", status: "Inactive" },
    { id: 3, fullName: "Jan Trener" },
  ];
  const tree = await f.flush();
  assert.deepEqual(Array.from(f.filter(tree).props.trainerOptions, option => option.value), ["1", "3"]);
  f.h.unmount();
});

test("receipt filter restores from the address, combines with status and resets page; clearing omits it", async () => {
  const f = paymentsFixture("hasReceipt=false&status=2&page=2");
  let tree = await f.flush();
  assert.equal(f.queries.at(-1).hasReceipt, false);
  assert.equal(f.queries.at(-1).status, 2);
  assert.equal(f.queries.at(-1).page, 2);
  assert.equal(f.filter(tree).props.advancedOpen, true);
  f.filter(tree).props.onChange({ ...f.filter(tree).props.value, hasReceipt: "true" });
  tree = await f.flush();
  assert.equal(f.queries.at(-1).hasReceipt, true);
  assert.equal(f.queries.at(-1).status, 2);
  assert.equal(f.queries.at(-1).page, 1);
  assert.equal(f.urls.at(-1).hasReceipt, "true");
  assert.equal(f.urls.at(-1).page, null);
  f.filter(tree).props.onClear();
  await f.flush();
  assert.equal(f.queries.at(-1).hasReceipt, undefined);
  assert.equal(f.urls.at(-1).hasReceipt, null);
  f.h.unmount();
});

test("pagination and sorting keep the whole response totals, even when visible items have different amounts", async () => {
  const f = paymentsFixture();
  let tree = await f.flush();
  assert.equal(f.summary(tree).props.totals, totals);
  find(tree, node => typeof node.props.onPageChange === "function").props.onPageChange(2);
  tree = await f.flush();
  assert.equal(f.queries.at(-1).page, 2);
  assert.equal(f.summary(tree).props.totals, totals);
  f.filter(tree).props.onChange({ ...f.filter(tree).props.value, sortBy: "amountDesc" });
  tree = await f.flush();
  assert.equal(f.queries.at(-1).sort, "amountDesc");
  assert.equal(f.summary(tree).props.totals, totals);
  assert.equal(f.queries.length, 3, "the totals do not trigger separate reads");
  f.h.unmount();
});

test("empty list retains a zero summary, and filtering never shows the previous totals while loading or after an error", async () => {
  const f = paymentsFixture();
  let tree = await f.flush();
  const pending = deferred();
  f.state.response = () => pending.promise;
  f.filter(tree).props.onChange({ ...f.filter(tree).props.value, hasReceipt: "false" });
  tree = await f.flush();
  assert.equal(f.summary(tree).props.totals, undefined);
  pending.resolve({ items: [], page: 1, pageSize: 25, totalCount: 0, totalPages: 0, totals: zeroTotals });
  await settle();
  tree = f.render();
  assert.equal(f.summary(tree).props.totals, zeroTotals);
  assert.equal(find(tree, node => typeof node.props.onPageChange === "function"), null);
  f.state.response = () => { throw new Error("offline"); };
  await find(tree, node => node.props.children === "Odśwież").props.onClick();
  assert.equal(f.summary(f.render()).props.totals, undefined);
  f.h.unmount();
});

test("summary formats confirmed, pending and excluded amounts and keeps currencies on separate rows", () => {
  const values = [...totals, { ...zeroTotals[0], currency: "EUR", confirmedCount: 1, confirmedAmount: 200 }];
  const text = summaryText(values);
  assert.match(text, /Suma: 18\s?450,00 zł \(44 wpłaty\)/);
  assert.match(text, /Oczekujące: 1\s?200,00 zł \(3\)/);
  assert.match(text, /Odrzucone, anulowane i cofnięte: 400,00 zł \(1\)/);
  assert.match(text, /Suma: 200,00 € \(1 wpłata\)/);
  assert.equal((text.match(/Suma:/g) ?? []).length, 2);
  assert.doesNotMatch(text, /18\s?650/);
});

test("zero and pending-only summaries always show the confirmed sum and hide unused secondary amounts", () => {
  const empty = summaryText(zeroTotals);
  assert.match(empty, /Suma: 0,00 zł \(0 wpłat\)/);
  assert.doesNotMatch(empty, /Oczekujące:|Odrzucone, anulowane i cofnięte:/);
  const pending = summaryText([{ ...zeroTotals[0], pendingCount: 2, pendingAmount: 150 }]);
  assert.match(pending, /Suma: 0,00 zł/);
  assert.match(pending, /Oczekujące: 150,00 zł \(2\)/);
  assert.doesNotMatch(pending, /Odrzucone, anulowane i cofnięte:/);
  for (const [confirmedCount, label] of [[1, "wpłata"], [2, "wpłaty"], [12, "wpłat"], [22, "wpłaty"], [114, "wpłat"]]) {
    assert.ok(summaryText([{ ...zeroTotals[0], confirmedCount }]).includes(`(${confirmedCount} ${label})`));
  }
});

const receiptPayment = {
  id: 12, clientId: 7, clientName: "Anna Kowalska", clientPackageId: 71, packageName: "8 treningów",
  amount: 120, currency: "PLN", method: 3, status: 2, confirmedAt: "2026-11-04T10:00:00Z",
  receiptRequired: true, receiptStatus: "ManualRequired", paymentDate: "2026-11-04T10:00:00Z",
};

function ownerReceiptFixture({ confirm, issue, payment = receiptPayment } = {}) {
  let row = { ...receiptPayment, status: 1, confirmedAt: null, receiptRequired: false };
  const calls = { confirm: [], issue: [] };
  const f = paymentsFixture("hasReceipt=false", query => ({ items: row.receiptStatus === "Issued" ? [] : [row], page: query.page, pageSize: 25, totalCount: 1, totalPages: 1, totals }), {
    confirm: async id => { calls.confirm.push(id); row = confirm ? await confirm() : payment; return row; },
    issue: async id => { calls.issue.push(id); row = issue ? await issue() : { ...row, receiptStatus: "Issued" }; return row; },
  });
  return {
    ...f, calls,
    openConfirmation() { find(f.render(), node => node.props.dateCorrectionPortal === "owner").props.onConfirm(row); },
    confirmation: () => find(f.render(), node => node.props.confirmLabel === "Potwierdź wpłatę"),
    reminder: () => find(f.render(), node => node.props.cancelLabel === "Zrobię to później"),
  };
}

test("owner list replaces successful payment confirmation with the same receipt reminder and can defer it", async () => {
  const pending = deferred();
  const f = ownerReceiptFixture({ confirm: () => pending.promise });
  await f.flush(); f.openConfirmation();
  const confirming = f.confirmation().props.onConfirm();
  await f.confirmation().props.onConfirm();
  assert.equal(f.reminder(), null);
  assert.deepEqual(f.calls.confirm, [12]);
  pending.resolve(receiptPayment); await confirming;
  assert.equal(f.confirmation(), null);
  assert.equal(f.reminder().props.payment.receiptRequired, true);
  assert.deepEqual(f.calls.issue, []);
  f.reminder().props.onClose();
  assert.equal(f.reminder(), null);
  assert.equal(find(f.render(), node => node.props.dateCorrectionPortal === "owner").props.payments[0].status, 2);
  f.h.unmount();
});

test("owner list retries only the receipt, prevents duplicate clicks and reloads the receipt filter afterwards", async () => {
  let attempts = 0;
  const pending = deferred();
  const f = ownerReceiptFixture({ issue: async () => {
    if (++attempts === 1) throw new Error("offline");
    return pending.promise;
  } });
  await f.flush(); f.openConfirmation(); await f.confirmation().props.onConfirm();
  f.reminder().props.onConfirm(); await settle();
  assert.equal(f.reminder().props.error, "Nie udało się oznaczyć paragonu.");
  f.reminder().props.onConfirm(); f.reminder().props.onConfirm(); f.reminder().props.onClose();
  assert.equal(f.reminder().props.processing, true);
  pending.resolve({ ...receiptPayment, receiptStatus: "Issued" }); await settle();
  assert.equal(f.reminder(), null);
  assert.deepEqual(f.calls.confirm, [12]);
  assert.deepEqual(f.calls.issue, [12, 12]);
  assert.equal(f.queries.at(-1).hasReceipt, false);
  assert.equal(find(f.render(), node => node.props.dateCorrectionPortal === "owner").props.payments.length, 0);
  f.h.unmount();
});

test("owner list does not remind after failed confirmation or when the confirmed payment needs no receipt", async () => {
  for (const options of [
    { confirm: async () => { throw new Error("offline"); } },
    { payment: { ...receiptPayment, receiptRequired: false } },
    { payment: { ...receiptPayment, receiptStatus: "Issued" } },
  ]) {
    const f = ownerReceiptFixture(options);
    await f.flush(); f.openConfirmation(); await f.confirmation().props.onConfirm();
    assert.equal(f.reminder(), null);
    assert.deepEqual(f.calls.confirm, [12]);
    assert.deepEqual(f.calls.issue, []);
    f.h.unmount();
  }
});
