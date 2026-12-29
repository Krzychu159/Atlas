import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, hooks, find, deferred, settle } from "./owner-read-harness.mjs";

const month = load("app/lib/formatters/month.ts");
const utils = load("app/lib/owner/vat-utils.ts", { "../formatters/month": month });
const expenseVat = load("app/lib/owner/expense-vat.ts", { "./vat-utils": utils, "../formatters/month": month });
const money = load("app/lib/formatters/money.ts");
const dates = load("app/lib/formatters/date.ts");
const plain = value => JSON.parse(JSON.stringify(value));
const noop = () => {};
const company = (id = 1) => ({ legalEntityId: id, legalEntityName: `Studio ${id}`, vatPayerFrom: "2026-01", vatPayerUntil: null, vatOpeningCarryForward: 0 });
const warnings = { paymentsWithoutReceiptCount: 0, paymentsWithoutReceiptGross: 0, expensesWithVatWithoutRateCount: 0, nonPlnItemsCount: 0 };
const summary = (id = 1, period = "2026-11", overrides = {}) => ({ ...company(id), month: period, isVatPayer: true, isForecast: true, isPartialMonth: true,
  sales: [{ rate: 23, count: 12, gross: 10800, net: 8780.49, vat: 2019.51 }, { rate: 8, count: 20, gross: 4000, net: 3703.7, vat: 296.3 }],
  refunds: [{ rate: 23, count: 1, gross: -450, net: -365.85, vat: -84.15 }], outputVat: 2231.66, inputNet: 5400, inputVat: 1242,
  deductibleInputVat: 1196, inputExpenseCount: 2, carryForwardIn: 0, balance: 1035.66, vatPayable: 1036, carryForwardOut: 0,
  paymentDueDate: "2026-12-28", warnings: { ...warnings }, ...overrides });
const sale = { kind: "Payment", paymentId: 41, clientPackageId: 12, date: "2026-11-02T12:00:00Z", clientId: 7, clientName: "Anna Nowak", packageName: "Pakiet 10", gross: 900, rate: 23, rateSource: "SessionPackage", net: 731.71, vat: 168.29, receiptNumber: "P/41" };
const detail = (id = 1, period = "2026-11", overrides = {}) => ({ summary: summary(id, period), sales: [sale], expenses: [], ...overrides });

function apiFixture(response) {
  const calls = [];
  const backend = load("app/lib/backend.ts", {}, { Headers, Response, URLSearchParams, fetch: async (url, options) => {
    calls.push({ url: new URL(url, "http://atlas.test"), options });
    return response(calls.at(-1));
  } });
  const api = load("app/lib/owner/vat.ts", { "../backend": backend, "../formatters/month": month, "./vat-utils": utils });
  return { api, calls, backend };
}

test("VAT adapters use company-scoped URLs, month range and explicit zero/null rate overrides", async () => {
  const { api, calls } = apiFixture(({ url, options }) => {
    if (url.pathname.endsWith("/settings")) return Response.json({ ...company(), ...JSON.parse(options.body) });
    if (url.pathname.endsWith("/payments/41/rate")) return Response.json(sale);
    if (url.pathname.endsWith("/packages/12/rate")) return new Response(null, { status: 204 });
    if (url.pathname.endsWith("/months")) return Response.json({ ...company(), months: [summary()] });
    if (url.pathname.endsWith("/months/2026-11")) return Response.json(detail());
    return Response.json([company()]);
  });
  const signal = new AbortController().signal;
  await api.getVatLegalEntities(signal);
  await api.getVatMonth(1, "2026-11", signal);
  await api.getVatMonths(1, "2024-01", "2026-12", signal);
  await api.updateVatSettings(1, { vatPayerFrom: "2026-01", vatPayerUntil: null, vatOpeningCarryForward: 0 });
  await api.updateVatPackageRate(12, 0);
  await api.updateVatPackageRate(12, null);
  await api.updateVatPaymentRate(41, 8);
  await api.updateVatPaymentRate(41, null);
  assert.equal(calls[0].url.pathname, "/api/backend/owner/vat/legal-entities");
  assert.equal(calls[1].url.pathname, "/api/backend/owner/vat/legal-entities/1/months/2026-11");
  assert.equal(calls[1].options.signal, signal);
  assert.equal(calls[2].url.searchParams.get("from"), "2024-01");
  assert.equal(calls[2].url.searchParams.get("to"), "2026-12");
  assert.deepEqual(calls.slice(4).map(call => JSON.parse(call.options.body)), [{ vatRate: 0 }, { vatRate: null }, { vatRate: 8 }, { vatRate: null }]);
  assert.ok(calls.slice(3).every(call => call.options.method === "PUT"));
  assert.throws(() => api.getVatMonths(1, "2023-12", "2026-12"), /36/);
  assert.throws(() => api.getVatMonth(-1, "2026-11"));
  assert.throws(() => api.getVatMonth(1, "2026-13"));
  assert.throws(() => api.updateVatPaymentRate(41, 7));
  assert.equal(calls.length, 8);
});

test("VAT reads reject missing amounts, cross-company data and a response for another month", async () => {
  for (const broken of [detail(2), detail(1, "2026-10"), detail(1, "2026-11", { summary: { ...summary(), deductibleInputVat: undefined } }), detail(1, "2026-11", { summary: { ...summary(), warnings: null } })]) {
    const { api } = apiFixture(() => Response.json(broken));
    await assert.rejects(api.getVatMonth(1, "2026-11"), /Nie udało się pobrać prognozy/);
  }
});

test("VAT errors never expose raw server messages and preserve cancellation", async () => {
  for (const status of [400, 403, 404, 500]) {
    const { api } = apiFixture(() => Response.json({ message: "Internal Exception DTO VatRate invalid" }, { status }));
    await assert.rejects(api.getVatMonth(1, "2026-11"), error => {
      assert.doesNotMatch(error.message, /Exception|DTO|invalid/);
      assert.match(error.message, status === 403 ? /właściciela/ : /Nie udało/);
      return true;
    });
  }
  const { api } = apiFixture(() => { throw new DOMException("Aborted", "AbortError"); });
  await assert.rejects(api.getVatLegalEntities(), error => error.name === "AbortError");
});

test("VAT settings validate months and money, and disabling explicitly clears the period and carry", () => {
  const form = { enabled: true, from: "2026-11", until: "", opening: "105,27" };
  assert.deepEqual(plain(utils.vatSettingsPayload(form)), { vatPayerFrom: "2026-11", vatPayerUntil: null, vatOpeningCarryForward: 105.27 });
  assert.deepEqual(plain(utils.vatSettingsPayload({ ...form, enabled: false })), { vatPayerFrom: null, vatPayerUntil: null, vatOpeningCarryForward: 0 });
  assert.match(utils.vatSettingsError({ ...form, until: "2026-10" }), /wcześniejszy/);
  for (const opening of ["-1", "1.001", "1e3", "", "Infinity"]) assert.ok(utils.vatSettingsError({ ...form, opening }));
  assert.equal(utils.moneyInputCents("0"), 0);
  assert.equal(utils.moneyInputCents("-0,01"), -1);
  assert.deepEqual(plain(utils.vatHistoryRange("2026-01")), { from: "2025-02", to: "2026-01" });
  assert.match(utils.formatVatPaymentDate("2026-10-31T23:30:00Z"), /1 lis/);
});

test("expense VAT preserves exact invoice amounts, supports mixed rates and explicitly clears the deduction month", () => {
  const form = { amountMode: "net", amount: "731,71", vatAmount: "168,29", vatRate: "23", vatDeductionPercent: "50", vatDeductionMonth: "" };
  const fields = expenseVat.expenseVatFields(form, true);
  assert.deepEqual(plain(fields), { netAmount: 731.71, vatAmount: 168.29, grossAmount: 900, vatRate: 23, vatDeductionPercent: 50, vatDeductionMonth: "" });
  assert.deepEqual(plain(expenseVat.expenseAmounts({ ...form, amountMode: "gross", amount: "900" })), { netAmount: 731.71, vatAmount: 168.29, grossAmount: 900 });
  assert.equal(expenseVat.expenseVatFields({ ...form, vatRate: "", vatAmount: "17,89" }).vatRate, null);
  assert.equal(expenseVat.expenseVatFields({ ...form, vatRate: "0", vatDeductionPercent: "0" }).vatDeductionPercent, 0);
  assert.equal(expenseVat.expenseVatFields(form).vatDeductionMonth, null);
  assert.equal(expenseVat.suggestExpenseVat("900", "23", "gross"), "168.29");
  assert.equal(expenseVat.suggestExpenseVat("100", "", "net"), null);
  assert.equal(expenseVat.previewDeductibleVat(92, "50"), 46);
  assert.equal(expenseVat.expenseVatFields({ ...form, vatAmount: "1.001" }), null);
  assert.equal(expenseVat.expenseVatFields({ ...form, vatDeductionMonth: "2026-13" }), null);
});

test("editing an expense description keeps stored VAT and sends actual deduction settings", async () => {
  const h = hooks(), calls = [];
  const data = { id: 8, legalEntityId: 1, legalEntityName: "Studio", category: 0, paymentStatus: 0, vendorName: "Sklep", issueDate: "2026-11-03", netAmount: 100, vatAmount: 17.89, grossAmount: 117.89, vatRate: null, vatDeductionPercent: 50, vatDeductionMonth: "2026-12", currency: "PLN", isRecurring: false };
  const session = load("app/lib/owner/expense-save.ts", { "./expense-documents": { validateExpenseDocument: () => null, getExpenseDocumentCount: () => 0 }, "./expenses": { updateExpense: async (id, payload) => { calls.push(payload); return { ...data, ...payload }; } } });
  const Form = load("app/(app)/owner/expenses/components/ExpenseFormModal.tsx", { react: h.react,
    "@/app/lib/owner/vat-utils": utils, "@/app/lib/owner/expense-vat": expenseVat, "@/app/lib/formatters/month": month,
    "@/app/lib/owner/expense-save": session, "../expense-config": load("app/(app)/owner/expenses/expense-config.ts"),
  }).default;
  const props = { open: true, expense: data, legalEntities: [{ id: 1, name: "Studio" }], locations: [], categories: [], paymentStatuses: [], recurrenceEditScopes: [], onClose: noop, onSaved: noop };
  const Content = Form(props).type;
  const render = () => h.render(Content, props);
  find(render(), node => node.props.label === "Opis").props.onChange("Nowy opis");
  await find(render(), node => node.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(calls[0].vatAmount, 17.89);
  assert.equal(calls[0].grossAmount, 117.89);
  assert.equal(calls[0].vatRate, null);
  assert.equal(calls[0].vatDeductionPercent, 50);
  assert.equal(calls[0].vatDeductionMonth, "2026-12");
  find(render(), node => node.props.label === "Miesiąc odliczenia (opcjonalnie)").props.onChange("");
  await find(render(), node => node.type === "form").props.onSubmit({ preventDefault() {} });
  assert.equal(calls[1].vatDeductionMonth, "");
});

function pageFixture({ search = "company=1&month=2026-11", response = (id, period) => detail(id, period) } = {}) {
  const h = hooks(), calls = [], urls = [];
  const reader = load("app/(app)/owner/components/use-owner-read.ts", { react: h.react, "@/app/lib/backend": { getErrorMessage: (error, fallback) => error?.message || fallback } });
  const api = {
    getVatLegalEntities: async () => [company(), company(2)],
    getVatMonth: async (id, period, signal) => { calls.push({ kind: "month", id, period, signal }); return response(id, period); },
    getVatMonths: async (id, from, to, signal) => { calls.push({ kind: "history", id, from, to, signal }); return { ...company(id), months: [summary(id, to)] }; },
  };
  const Page = load("app/(app)/owner/vat/page.tsx", { react: h.react,
    "next/navigation": { useSearchParams: () => new URLSearchParams(search) }, "@/app/lib/owner/vat": api,
    "@/app/lib/formatters/month": { ...month, currentPolishMonthValue: () => "2026-11" }, "@/app/lib/owner/vat-utils": utils,
    "../components/use-owner-read": reader, "../components/list-url-state": { readPositiveInt: value => value && /^\d+$/.test(value) && Number(value) > 0 ? Number(value) : null, useListUrlSync: value => urls.push(value) },
    "./components/VatMonthSummary": { VatMonthSummary: "VatMonthSummary" }, "./components/VatDetails": { VatDetails: "VatDetails" },
    "./components/VatHistory": { VatHistory: "VatHistory" }, "./components/VatRateModal": { VatRateModal: "VatRateModal" }, "./components/VatSettingsModal": { VatSettingsModal: "VatSettingsModal" },
  }).OwnerVatContent;
  const render = () => h.render(Page);
  const flush = async () => { for (let index = 0; index < 3; index++) { render(); h.commit(); await settle(); } return render(); };
  return { h, render, flush, calls, urls };
}

test("VAT page scopes reads to a company and Warsaw month; late responses cannot replace another company", async () => {
  const pending = deferred();
  const fixture = pageFixture({ response: (id, period) => id === 1 ? pending.promise : detail(id, period) });
  let tree = await fixture.flush();
  assert.equal(find(tree, node => node.type === "VatMonthSummary"), null);
  find(tree, node => node.props.label === "Firma").props.onChange("2");
  tree = await fixture.flush();
  assert.equal(find(tree, node => node.type === "VatMonthSummary").props.month.legalEntityId, 2);
  pending.resolve(detail()); await settle(); tree = fixture.render();
  assert.equal(find(tree, node => node.type === "VatMonthSummary").props.month.legalEntityId, 2);
  assert.equal(fixture.calls.find(call => call.kind === "month" && call.id === 1).signal.aborted, true);
  assert.ok(fixture.calls.some(call => call.kind === "history" && call.id === 2 && call.from === "2025-12" && call.to === "2026-11"));
  assert.equal(fixture.urls.at(-1).company, "2");
  fixture.h.unmount();
});

test("saving a VAT rate hides old totals and reloads both the month and carry-forward history", async () => {
  const fixture = pageFixture();
  let tree = await fixture.flush();
  find(tree, node => node.type === "VatDetails").props.onEditRate(sale);
  tree = fixture.render();
  find(tree, node => node.type === "VatRateModal").props.onSaved();
  tree = fixture.render();
  assert.equal(find(tree, node => node.type === "VatMonthSummary"), null);
  await fixture.flush();
  assert.equal(fixture.calls.filter(call => call.kind === "month").length, 2);
  assert.equal(fixture.calls.filter(call => call.kind === "history").length, 2);
  fixture.h.unmount();
});

test("unknown company never silently selects another one, and non-VAT months do not show zero tax as a forecast", async () => {
  const unknown = pageFixture({ search: "company=999&month=2026-11" });
  const tree = await unknown.flush();
  assert.equal(unknown.calls.length, 0);
  assert.ok(find(tree, node => node.props.role === "alert")); unknown.h.unmount();
  const inactive = pageFixture({ response: (id, period) => detail(id, period, { summary: summary(id, period, { isVatPayer: false }), sales: [], expenses: [] }) });
  const inactiveTree = await inactive.flush();
  assert.equal(find(inactiveTree, node => node.type === "VatMonthSummary"), null);
  assert.ok(find(inactiveTree, node => node.props.children === "Firma nie rozlicza VAT w tym miesiącu")); inactive.h.unmount();
});

test("VAT cards render authoritative monthly totals and warn about omitted payments and currencies", () => {
  const { VatMonthSummary, VatMonthWarnings } = load("app/(app)/owner/vat/components/VatMonthSummary.tsx", {
    "@/app/lib/formatters/money": money, "@/app/lib/formatters/month": month, "@/app/lib/formatters/date": dates,
    "next/link": { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) },
  });
  const html = renderToStaticMarkup(React.createElement(VatMonthSummary, { month: summary() }));
  assert.match(html, /1[\s\u00a0]?036,00/); assert.match(html, /28\.12\.2026/); assert.match(html, /Prognoza/);
  assert.match(html, /2[\s\u00a0]?231,66/); // not the sum of the sample detail row
  const warningHtml = renderToStaticMarkup(React.createElement(VatMonthWarnings, { month: "2026-11", warnings: { ...warnings, paymentsWithoutReceiptCount: 2, paymentsWithoutReceiptGross: 600, nonPlnItemsCount: 1 } }));
  assert.match(warningHtml, /Kwota podatku może być wyższa/); assert.match(warningHtml, /inne firmy/); assert.match(warningHtml, /hasReceipt=false/);
});

test("VAT navigation is available only in the Owner menu", () => {
  const { navigationByRole } = load("app/components/navigation.ts");
  assert.ok(navigationByRole.owner.some(item => item.href === "/owner/vat"));
  assert.ok(!navigationByRole.trainer.some(item => item.href.includes("vat")));
  assert.ok(!navigationByRole.client.some(item => item.href.includes("vat")));
});
