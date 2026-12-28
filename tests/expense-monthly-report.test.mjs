import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, hooks, find, deferred, settle } from "./owner-read-harness.mjs";

const plain = value => JSON.parse(JSON.stringify(value));
const stub = () => null;
const messages = load("app/lib/user-messages.ts");
const backend = load("app/lib/backend.ts", { "./user-messages": messages });
const errors = load("app/lib/owner/expense-errors.ts", { "../backend": backend });
const reportApi = overrides => load("app/lib/owner/expense-report.ts", {
  "../backend": { ...backend, ...overrides }, "./expense-errors": errors,
});
const helpers = reportApi();
const documents = load("app/lib/owner/expense-documents.ts");
const document = (kind = 0, status = "Pdf", attachmentId = null) => ({
  attachmentId, kind, status, fileName: "faktura.pdf", contentType: "application/pdf",
});
const expense = overrides => ({ id: 41, issueDate: "2026-10-01T00:00:00Z", paidAt: null,
  category: 1, paymentStatus: 0, locationId: null, locationName: null, vendorName: "Kontrahent",
  vendorNip: null, invoiceNumber: "FV/10/2026", description: null, netAmount: 100,
  vatAmount: 23, grossAmount: 123, currency: "PLN", documents: [document()], ...overrides });
const report = overrides => ({ legalEntityId: 3, legalEntityName: "Studio", legalEntityNip: "1234567890",
  year: 2026, month: 10, from: "2026-10-01T00:00:00Z", to: "2026-10-31T23:59:59Z",
  expenseCount: 1, netAmount: 100, vatAmount: 23, grossAmount: 123, paidGrossAmount: 0,
  unpaidGrossAmount: 123, currencies: ["PLN"], documentCount: 1, skippedDocumentCount: 0,
  missingDocumentCount: 0, byCategory: [], byLocation: [], expenses: [expense()], ...overrides });

test("monthly report and PDF accept only company and calendar month, independently of expense-list filters", async () => {
  const calls = [], headers = new Headers({ "X-Expense-Packet-Documents": "4", "X-Expense-Packet-Skipped": "57:7:Failed" });
  const api = reportApi({
    backendGet: async (...args) => { calls.push(args); return report(); },
    backendDownload: async (...args) => { calls.push(args); return { blob: new Blob(["%PDF-test"], { type: "application/pdf" }), fileName: "koszty.pdf", headers }; },
  });
  const query = { legalEntityId: 3, year: 2026, month: 10, locationId: 99, paymentStatus: 1, search: "test", page: 5, isRecurring: true };
  const signal = new AbortController().signal;
  await api.getExpenseMonthlyReport(query, signal);
  const download = await api.downloadExpenseMonthlyReport(query);
  assert.deepEqual(plain(calls[0].slice(0, 2)), ["expenses/monthly-report", { legalEntityId: 3, year: 2026, month: 10 }]);
  assert.equal(calls[0][2], signal);
  assert.deepEqual(plain(calls[1].slice(0, 2)), ["expenses/monthly-report/pdf", { legalEntityId: 3, year: 2026, month: 10 }]);
  assert.equal(download.documentCount, 4);
  assert.deepEqual(plain(download.skippedDocuments), [{ expenseId: 57, attachmentId: 7, status: "Failed" }]);
});

test("PDF metadata distinguishes absent data from empty results and preserves main/additional failures", () => {
  const read = values => plain(helpers.readExpensePacketMetadata(new Headers(values)));
  assert.deepEqual(read({}), { documentCount: null, skippedDocuments: null });
  assert.deepEqual(read({ "X-Expense-Packet-Documents": "0", "X-Expense-Packet-Skipped": "" }), { documentCount: 0, skippedDocuments: [] });
  assert.deepEqual(read({ "X-Expense-Packet-Documents": "4", "X-Expense-Packet-Skipped": "42:main:Unsupported,57:7:Failed" }), {
    documentCount: 4, skippedDocuments: [
      { expenseId: 42, attachmentId: null, status: "Unsupported" }, { expenseId: 57, attachmentId: 7, status: "Failed" },
    ],
  });
  for (const invalid of ["bad", "42:main:Failed,invalid", "0:main:Failed", "42:0:Failed"]) {
    assert.equal(read({ "X-Expense-Packet-Skipped": invalid }).skippedDocuments, null);
  }
  for (const invalid of ["", "-1", "1.5", "NaN", "9007199254740992"]) {
    assert.equal(read({ "X-Expense-Packet-Documents": invalid }).documentCount, null);
  }
});

test("document completeness detects a payment confirmation without an invoice and unusable existing invoices", () => {
  const rows = [
    expense({ id: 1, documents: [] }),
    expense({ id: 2, documents: [document(1, "Pdf", 7)] }),
    expense({ id: 3, documents: [document(0, "Unsupported")] }),
    expense({ id: 4, documents: [document(0, "NotStored"), document(1, "Image", 8)] }),
    expense({ id: 5, documents: [document(0), document(2, "Unsupported", 9)] }),
    expense({ id: 6, documents: [document(0, "Image")] }),
  ];
  const issues = helpers.getExpenseReportIssues(report({ expenses: rows }));
  assert.deepEqual(issues.map(issue => [issue.expense.id, issue.missingDocuments, issue.missingInvoice, issue.skippedDocuments.length]).map(plain), [
    [1, true, true, 0], [2, false, true, 0], [3, true, true, 1], [4, false, true, 1], [5, false, false, 1],
  ]);
});

test("amounts keep currencies separate, preserve unpaid expenses and sum cents exactly", () => {
  const totals = plain(helpers.getExpenseCurrencyTotals([
    expense({ netAmount: 0.1, vatAmount: 0, grossAmount: 0.1, paymentStatus: 1 }),
    expense({ netAmount: 0.2, vatAmount: 0, grossAmount: 0.2, paymentStatus: 2 }),
    expense({ netAmount: 10, vatAmount: 2, grossAmount: 12, currency: "eur" }),
    expense({ netAmount: 7, vatAmount: 0, grossAmount: 7, currency: null }),
  ]));
  assert.equal(totals.length, 3);
  assert.deepEqual(totals.find(item => item.currency === "PLN"), { currency: "PLN", count: 2,
    netAmount: 0.3, vatAmount: 0, grossAmount: 0.3, paidGrossAmount: 0.1, unpaidGrossAmount: 0.2 });
  assert.equal(totals.find(item => item.currency === "EUR").grossAmount, 12);
  assert.equal(totals.find(item => item.currency === null).grossAmount, 7);
  const groups = helpers.groupExpenseReportItems(report({ expenses: [expense(), expense({ id: 42, locationId: 2, locationName: "Kłaj" })] }), "location");
  assert.deepEqual(plain(groups.map(group => group.label)), ["Bez lokalizacji", "Kłaj"]);
});

test("previous month handles January and calendar month input rejects out-of-range values", () => {
  assert.equal(helpers.getPreviousExpenseMonth(new Date(2027, 0, 31)), "2026-12");
  assert.equal(helpers.getPreviousExpenseMonth(new Date(2024, 2, 31)), "2024-02");
  assert.deepEqual(plain(helpers.parseExpenseReportMonth("2026-10")), { year: 2026, month: 10 });
  assert.ok(helpers.parseExpenseReportMonth("2000-01"));
  assert.ok(helpers.parseExpenseReportMonth("2100-12"));
  for (const invalid of ["", "2026-00", "2026-13", "1999-12", "2101-01", "2026-1", "2026-10-01"]) {
    assert.equal(helpers.parseExpenseReportMonth(invalid), null);
  }
});

test("expense errors translate stable codes, preserve dynamic limits and do not expose old English messages", async () => {
  const failure = (code, details) => new backend.ApiError("Internal failure", { status: 400, payload: { code, details }, path: "expenses" });
  assert.match(errors.getExpenseErrorMessage(failure("ExpenseAttachmentTooLarge", { maxMb: 8 }), "Błąd."), /8 MB/);
  assert.match(errors.getExpenseErrorMessage(failure("ExpenseAttachmentLimitReached", { max: 12 }), "Błąd."), /12 dokumentów/);
  assert.match(errors.getExpenseErrorMessage(failure("ExpenseAttachmentUnsupportedType"), "Błąd."), /PDF, JPG lub PNG/);
  assert.equal(errors.getExpenseErrorMessage(failure(null), "Spróbuj ponownie."), "Spróbuj ponownie.");
  const original = failure("ExpenseReportInvalidMonth");
  await assert.rejects(errors.withExpenseErrors(Promise.reject(original), "Błąd."), error => {
    assert.equal(error.status, 400);
    assert.equal(error.payload, original.payload);
    assert.equal(error.path, "expenses");
    assert.match(error.message, /2000 do 2100/);
    return true;
  });
});

test("additional attachment adapters use multipart kind and preserve existing date-only expense payloads", async () => {
  const calls = [];
  const expenses = load("app/lib/owner/expenses.ts", {
    "@/app/lib/backend": { ...backend,
      backendFetch: async (...args) => { calls.push(args); return {}; },
      backendPost: async (...args) => { calls.push(args); return {}; },
    }, "./expense-errors": errors,
  }, { FormData });
  await expenses.uploadExpenseAdditionalAttachment(41, new Blob(["test"], { type: "application/pdf" }), 1);
  assert.equal(calls[0][0], "expenses/41/attachments");
  assert.equal(calls[0][1].body.get("kind"), "1");
  assert.equal(calls[0][1].body.get("file").size, 4);
  await expenses.createExpense({ issueDate: "2026-10-01" });
  assert.equal(calls[1][1].issueDate, "2026-10-01");
});

test("download helper retains PDF bytes, filename and packet headers", async () => {
  const headers = { "Content-Type": "application/pdf", "Content-Disposition": "attachment; filename*=UTF-8''koszty-studio-2026-10.pdf",
    "X-Expense-Packet-Documents": "2", "X-Expense-Packet-Skipped": "42:main:Failed" };
  const client = load("app/lib/backend.ts", { "./user-messages": messages }, {
    URLSearchParams, fetch: async () => new Response("%PDF-test", { headers }),
  });
  const download = await client.backendDownload("expenses/monthly-report/pdf", { legalEntityId: 3, year: 2026, month: 10 });
  assert.equal(await download.blob.text(), "%PDF-test");
  assert.equal(download.fileName, "koszty-studio-2026-10.pdf");
  assert.equal(download.headers.get("X-Expense-Packet-Skipped"), "42:main:Failed");
});

test("proxy forwards packet metadata and authenticated binary PDF without forwarding unrelated headers", async () => {
  const calls = [];
  const route = load("app/api/backend/[...path]/route.ts", {
    "next/headers": { cookies: async () => ({ get: () => ({ value: "test-owner-token" }) }) },
    "@/app/lib/server/auth-cookies": { expireAuthCookies() {} },
    "@/app/lib/server/request-origin": { hasSameOrigin: () => true },
    "@/app/lib/server/backend-cookies": { relayBackendSetCookies() {} },
  }, { process: { env: { BACKEND_API_URL: "https://studio.test" } }, fetch: async (url, options) => {
    calls.push({ url, options });
    return new Response("%PDF-test", { headers: { "Content-Type": "application/pdf", "Content-Disposition": "attachment; filename=koszty.pdf",
      "X-Expense-Packet-Documents": "3", "X-Expense-Packet-Skipped": "42:main:Failed", "X-Private-Header": "private" } });
  } });
  const request = { method: "GET", headers: new Headers({ Accept: "application/pdf" }), signal: new AbortController().signal,
    nextUrl: new URL("https://atlas.test/api/backend/expenses/monthly-report/pdf?legalEntityId=3&year=2026&month=10") };
  const response = await route.GET(request, { params: Promise.resolve({ path: ["expenses", "monthly-report", "pdf"] }) });
  assert.equal(calls[0].url, "https://studio.test/api/expenses/monthly-report/pdf?legalEntityId=3&year=2026&month=10");
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-owner-token");
  assert.equal(await response.text(), "%PDF-test");
  assert.equal(response.headers.get("X-Expense-Packet-Documents"), "3");
  assert.equal(response.headers.get("X-Expense-Packet-Skipped"), "42:main:Failed");
  assert.equal(response.headers.get("X-Private-Header"), null);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});

function modalFixture(entities) {
  const h = hooks(), requests = [], downloads = [], savedFiles = [];
  const reader = load("app/(app)/owner/components/use-owner-read.ts", { react: h.react,
    "@/app/lib/backend": backend,
  }, { setTimeout: h.window.setTimeout, clearTimeout: h.window.clearTimeout });
  const Modal = load("app/(app)/owner/expenses/components/ExpenseReportModal.tsx", {
    react: h.react, "../../components/use-owner-read": reader,
    "@/app/lib/formatters/month": load("app/lib/formatters/month.ts"),
    "@/app/lib/owner/payment-configuration": { getPaymentConfiguration: async () => ({ legalEntities: entities }) },
    "@/app/lib/owner/expense-report": { ...helpers, getPreviousExpenseMonth: () => "2026-11", getExpenseMonthlyReport: (query, signal) => {
      const request = { query, signal, ...deferred() }; requests.push(request); return request.promise;
    }, downloadExpenseMonthlyReport: (query, signal) => {
      const request = { query, signal, ...deferred() }; downloads.push(request); return request.promise;
    } },
    "@/app/lib/download-file": { downloadFile: (...args) => savedFiles.push(args) },
    "@/app/lib/owner/expense-errors": errors,
  }).default;
  const props = { categories: [], revision: 0, editingExpenseId: null, onEditExpense: stub, onClose: stub };
  return { h, requests, downloads, savedFiles, props, render: () => h.render(Modal, props) };
}

test("report picker includes inactive companies, auto-selects one and rejects stale months or invalid periods", async () => {
  const { h, requests, render } = modalFixture([{ id: 3, name: "Dawna firma", nip: "1234567890", isActive: false }]);
  render(); h.commit(); await settle(); let tree = render(); h.commit(); await settle();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].query.legalEntityId, 3);
  const selector = find(tree, node => node.type === "select");
  const option = find(tree, node => node.type === "option" && node.props.value === "3");
  assert.match(renderToStaticMarkup(option), /NIP 1234567890.*Nieaktywna/);
  assert.equal(selector.props.value, "3");
  const monthInput = () => find(render(), node => node.props.ariaLabel === "Miesiąc");
  monthInput().props.onChange("2026-10"); tree = render(); h.commit(); await settle();
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(find(tree, node => node.props.report)?.props.report, undefined);
  requests[1].resolve(report()); await settle();
  requests[0].resolve(report({ year: 2025, month: 1 })); await settle();
  assert.equal(find(render(), node => node.props.report)?.props.report.month, 10);
  monthInput().props.onChange("2101-01"); tree = render(); h.commit(); await settle();
  assert.equal(requests.length, 2);
  assert.equal(find(tree, node => node.props.report), null);
  h.unmount();
});

test("report retries and edits refresh the selected company/month without resetting selection", async () => {
  const fixture = modalFixture([{ id: 3, name: "Studio", isActive: true }, { id: 7, name: "Druga firma", isActive: true }]);
  const { h, requests, render, props } = fixture;
  render(); h.commit(); await settle(); let tree = render(); h.commit(); await settle();
  assert.equal(requests.length, 0);
  find(tree, node => node.type === "select").props.onChange({ target: { value: "7" } });
  find(tree, node => node.props.ariaLabel === "Miesiąc").props.onChange("2026-10");
  render(); h.commit(); await settle();
  requests[0].reject(new Error("Internal failure")); await settle(); tree = render();
  const failure = find(tree, node => node.props.error);
  assert.ok(failure);
  assert.ok(!failure.props.error.includes("Internal"));
  failure.props.retry(); await settle();
  assert.deepEqual(plain(requests[1].query), { legalEntityId: 7, year: 2026, month: 10 });
  requests[1].resolve(report({ legalEntityId: 7 })); await settle();
  props.revision++;
  render(); h.commit(); await settle();
  assert.deepEqual(plain(requests[2].query), { legalEntityId: 7, year: 2026, month: 10 });
  assert.equal(find(render(), node => node.props.ariaLabel === "Miesiąc").props.value, "2026-10");
  h.unmount();
});

test("summary shows separate currencies, Polish categories and missing invoices with a working edit action", () => {
  const money = load("app/lib/formatters/money.ts");
  const config = load("app/(app)/owner/expenses/expense-config.ts");
  const Summary = load("app/(app)/owner/expenses/components/ExpenseReportSummary.tsx", {
    "@/app/components/ui/button": { Button: ({ children, ...props }) => React.createElement("button", props, children) },
    "@/app/lib/formatters/money": money, "@/app/lib/owner/expense-report": helpers, "../expense-config": config,
    "@/app/lib/owner/expense-documents": documents,
  }).default;
  const edited = [];
  const data = report({ expenseCount: 2, grossAmount: 999999, currencies: ["PLN", "EUR"], expenses: [
    expense({ documents: [document(1, "Pdf", 7)] }), expense({ id: 42, vendorName: "Drugi kontrahent", currency: "EUR", documents: [document(0, "Unsupported")] }),
  ], skippedDocumentCount: 1, missingDocumentCount: 1 });
  const props = { report: data, categories: config.fallbackCategories, editingExpenseId: null, onEditExpense: id => edited.push(id) };
  const markup = renderToStaticMarkup(React.createElement(Summary, props));
  assert.ok(markup.includes("różnych walutach"));
  assert.ok(!markup.includes("999"));
  assert.ok(markup.includes("Brak faktury w PDF"));
  assert.ok(markup.includes("Czynsz"));
  assert.ok(!markup.includes("Unsupported"));
  assert.ok(markup.includes("Bez lokalizacji"));
  find(Summary(props), node => node.props["aria-label"] === "Uzupełnij dokumenty: Kontrahent").props.onClick();
  assert.deepEqual(edited, [41]);
});

test("monthly download validates PDF content and forwards cancellation", async () => {
  const signal = new AbortController().signal;
  let received;
  const api = reportApi({ backendDownload: async (...args) => { received = args; return {
    blob: new Blob(["%PDF-test"], { type: "application/pdf" }), headers: new Headers(), fileName: null,
  }; } });
  await api.downloadExpenseMonthlyReport({ legalEntityId: 3, year: 2026, month: 10 }, signal);
  assert.equal(received[2], signal);
  for (const blob of [new Blob(["{}"], { type: "application/json" }), new Blob(["error"], { type: "application/pdf" })]) {
    const invalid = reportApi({ backendDownload: async () => ({ blob, headers: new Headers() }) });
    await assert.rejects(invalid.downloadExpenseMonthlyReport({ legalEntityId: 3, year: 2026, month: 10 }), /Nie udało się odczytać/);
  }
  assert.equal(helpers.expensePacketFileName(report({ legalEntityName: "Studio Kłaj / Żółć" })), "koszty-studio-klaj-zolc-2026-10.pdf");
});

async function downloadableFixture() {
  const fixture = modalFixture([{ id: 3, name: "Studio", nip: "1234567890", isActive: true }]);
  const { h, render, requests } = fixture;
  render(); h.commit(); await settle(); render(); h.commit(); await settle();
  requests[0].resolve(report({ month: 11 })); await settle();
  return fixture;
}

test("monthly download runs once, freezes selection and exposes actual skipped files from the result", async () => {
  const { h, render, downloads, savedFiles } = await downloadableFixture();
  const click = find(render(), node => node.props.children === "Pobierz PDF").props.onClick;
  click(); click(); await settle();
  assert.equal(downloads.length, 1);
  assert.equal(find(render(), node => node.type === "fieldset").props.disabled, true);
  assert.equal(find(render(), node => node.props.children === "Przygotowujemy PDF…").props.disabled, true);
  downloads[0].resolve({ blob: new Blob(["%PDF-test"]), fileName: "realna-nazwa.pdf", documentCount: 2,
    skippedDocuments: [{ expenseId: 41, attachmentId: null, status: "Failed" }] });
  await settle();
  assert.equal(savedFiles.length, 1);
  assert.equal(savedFiles[0][1], "realna-nazwa.pdf");
  const result = find(render(), node => node.props.result)?.props.result;
  assert.equal(result.documentCount, 2);
  assert.equal(result.skippedDocuments[0].status, "Failed");
  find(render(), node => node.props.ariaLabel === "Miesiąc").props.onChange("2026-10");
  assert.equal(find(render(), node => node.props.result), null);
  h.unmount();
});

test("cancelled and unmounted monthly downloads never save late responses", async () => {
  for (const close of [false, true]) {
    const { h, render, downloads, savedFiles } = await downloadableFixture();
    find(render(), node => node.props.children === "Pobierz PDF").props.onClick(); await settle();
    if (close) h.unmount();
    else find(render(), node => node.props.children === "Anuluj przygotowanie").props.onClick();
    assert.equal(downloads[0].signal.aborted, true);
    downloads[0].resolve({ blob: new Blob(["%PDF-test"]), fileName: "late.pdf", documentCount: 1, skippedDocuments: [] });
    await settle();
    assert.equal(savedFiles.length, 0);
    if (!close) h.unmount();
  }
});

test("month navigation changes the report year across January and respects the supported bounds", async () => {
  const { h, render, requests } = await downloadableFixture();
  find(render(), node => node.props.ariaLabel === "Miesiąc").props.onChange("2027-01");
  render(); h.commit(); await settle();
  find(render(), node => node.props["aria-label"] === "Poprzedni miesiąc").props.onClick();
  render(); h.commit(); await settle();
  assert.deepEqual(plain(requests.at(-1).query), { legalEntityId: 3, year: 2026, month: 12 });
  find(render(), node => node.props["aria-label"] === "Następny miesiąc").props.onClick();
  render(); h.commit(); await settle();
  assert.deepEqual(plain(requests.at(-1).query), { legalEntityId: 3, year: 2027, month: 1 });
  find(render(), node => node.props.ariaLabel === "Miesiąc").props.onChange("2000-01");
  assert.equal(find(render(), node => node.props["aria-label"] === "Poprzedni miesiąc").props.disabled, true);
  find(render(), node => node.props.ariaLabel === "Miesiąc").props.onChange("2100-12");
  assert.equal(find(render(), node => node.props["aria-label"] === "Następny miesiąc").props.disabled, true);
  h.unmount();
});

test("packet result distinguishes an incomplete PDF from unavailable metadata and links exact failed attachments", () => {
  const Result = load("app/(app)/owner/expenses/components/ExpensePacketResult.tsx", {
    "@/app/lib/owner/expense-report": helpers, "@/app/lib/owner/expense-documents": documents,
  }).default;
  const clicked = [];
  const result = { report: report({ expenses: [expense({ documents: [document(), { ...document(1, "Pdf", 7), fileName: "przelew.pdf" }] })] }),
    documentCount: 1, skippedDocuments: [{ expenseId: 41, attachmentId: 7, status: "Failed" }] };
  const props = { result, editingExpenseId: null, onEditExpense: id => clicked.push(id) };
  const html = renderToStaticMarkup(React.createElement(Result, props));
  assert.ok(html.includes("PDF pobrany z pominięciami"));
  assert.ok(html.includes("przelew.pdf"));
  assert.ok(!html.includes("Failed"));
  find(Result(props), node => node.props.onClick).props.onClick();
  assert.deepEqual(clicked, [41]);
  const unknown = renderToStaticMarkup(React.createElement(Result, { ...props, result: { ...result, documentCount: null, skippedDocuments: null } }));
  assert.ok(unknown.includes("Nie udało się potwierdzić"));
  assert.ok(!unknown.includes("0 dokumentów"));
});
