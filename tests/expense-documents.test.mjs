import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, hooks, find, deferred, settle } from "./owner-read-harness.mjs";

const helpers = load("app/lib/owner/expense-documents.ts");
const messages = load("app/lib/user-messages.ts");
const backend = load("app/lib/backend.ts", { "./user-messages": messages });
const errors = load("app/lib/owner/expense-errors.ts", { "../backend": backend });
const file = (name = "faktura.pdf", type = "application/pdf", text = "%PDF-test") => new File([text], name, { type });
const expense = overrides => ({ id: 41, legalEntityId: 3, legalEntityName: "Studio", locationId: null,
  vendorName: "Kontrahent", category: 1, paymentStatus: 0, issueDate: "2026-11-01T00:00:00Z", netAmount: 100,
  vatAmount: 23, grossAmount: 123, currency: "PLN", attachmentUrl: null, attachmentFileName: null,
  attachmentContentType: null, attachments: [], isRecurring: false, ...overrides });
const payload = { legalEntityId: 3, issueDate: "2026-11-01", grossAmount: 123 };
const noop = () => {};
const progress = { onExpense: noop, onMainUploaded: noop, onAdditionalUploaded: noop };

test("document validation accepts PDF/JPG/PNG and rejects WEBP, empty and unrelated files", () => {
  for (const candidate of [file(), file("zdjecie.jpg", "image/jpeg"), file("skan.PNG", "image/png"), file("faktura.pdf", "")]) {
    assert.equal(helpers.validateExpenseDocument(candidate), null);
  }
  for (const candidate of [file("zdjecie.webp", "image/webp"), file("zdjecie.webp", "image/jpeg"), file("tekst.txt", "text/plain")]) {
    assert.match(helpers.validateExpenseDocument(candidate), /PDF, JPG lub PNG/);
  }
  assert.match(helpers.validateExpenseDocument(file("pusty.pdf", "application/pdf", "")), /pusty/);
});

test("document counter includes the main document and up to ten additional documents, including legacy links", () => {
  assert.equal(helpers.getExpenseDocumentCount(expense({ attachments: null })), 0);
  assert.equal(helpers.getExpenseDocumentCount(expense({ attachmentUrl: "https://example.test/faktura" })), 1);
  assert.equal(helpers.getExpenseDocumentCount(expense({ attachmentFileName: "faktura.pdf", attachments: Array.from({ length: 10 }, (_, id) => ({ id })) })), 11);
  assert.deepEqual([0, 1, 2, 5, 12, 22].map(helpers.expenseDocumentCountLabel), ["0 dokumentów", "1 dokument", "2 dokumenty", "5 dokumentów", "12 dokumentów", "22 dokumenty"]);
});

test("retry after a later file fails does not recreate the expense or upload successful files again", async () => {
  const calls = [];
  let saved = expense(), fail = true;
  const sessionApi = load("app/lib/owner/expense-save.ts", {
    "./expense-documents": helpers,
    "./expenses": {
      createExpense: async value => { calls.push(["create", value]); return saved; },
      updateExpense: async (id, value) => { calls.push(["update", id, value]); return saved; },
      uploadExpenseAttachment: async (id, value) => { calls.push(["main", id, value.name]); saved = { ...saved, attachmentFileName: value.name }; return saved; },
      uploadExpenseAdditionalAttachment: async (id, value, kind) => {
        calls.push(["extra", id, value.name, kind]);
        if (value.name === "drugi.pdf" && fail) { fail = false; throw new Error("Plik jest zbyt duży."); }
        saved = { ...saved, attachments: [...saved.attachments, { id: saved.attachments.length + 1, fileName: value.name, kind }] }; return saved;
      },
    },
  });
  const session = sessionApi.createExpenseSaveSession(null, "new");
  const main = file(), drafts = [{ id: "a", file: file("pierwszy.pdf"), kind: 1 }, { id: "b", file: file("drugi.pdf"), kind: 2 }];
  await assert.rejects(session.save(payload, "new", main, drafts, progress), /zbyt duży/);
  assert.equal(session.getExpense().id, 41);
  assert.equal(session.getStage(), "documents");
  await session.save(payload, "new", main, drafts, progress);
  assert.equal(calls.filter(call => call[0] === "create").length, 1);
  assert.equal(calls.filter(call => call[0] === "update").length, 0);
  assert.equal(calls.filter(call => call[0] === "main").length, 1);
  assert.equal(calls.filter(call => call[0] === "extra" && call[2] === "pierwszy.pdf").length, 1);
  assert.equal(calls.filter(call => call[0] === "extra" && call[2] === "drugi.pdf").length, 2);
  await session.save(payload, "changed-form", null, [], progress);
  assert.equal(calls.filter(call => call[0] === "update").length, 1);
});

test("save session blocks duplicate submissions and validates the whole batch before saving", async () => {
  let creates = 0;
  const pending = deferred();
  const api = load("app/lib/owner/expense-save.ts", { "./expense-documents": helpers, "./expenses": {
    createExpense: async () => { creates++; return pending.promise; },
  } });
  const session = api.createExpenseSaveSession(null, "new");
  await assert.rejects(session.save(payload, "new", file("x.webp", "image/webp"), [], progress), /PDF, JPG lub PNG/);
  assert.equal(creates, 0);
  const first = session.save(payload, "new", null, [], progress);
  assert.equal(await session.save(payload, "new", null, [], progress), null);
  assert.equal(creates, 1);
  pending.resolve(expense()); await first;
  const full = api.createExpenseSaveSession(expense({ attachments: Array.from({ length: 10 }, (_, id) => ({ id })) }), "saved");
  await assert.rejects(full.save(payload, "saved", null, [{ id: "eleventh", file: file(), kind: 1 }], progress), /10 dokumentów/);
});

test("document-only saves preserve unchanged recurring expenses and isolate main/extra progress", async () => {
  let updates = 0;
  const uploaded = [];
  const saved = expense({ isRecurring: true, recurringGroupId: "series", attachments: [] });
  const api = load("app/lib/owner/expense-save.ts", { "./expense-documents": helpers, "./expenses": {
    updateExpense: async () => { updates++; return saved; },
    uploadExpenseAdditionalAttachment: async (id, value, kind) => { uploaded.push({ id, name: value.name, kind }); return saved; },
  } });
  const session = api.createExpenseSaveSession(saved, "unchanged");
  const completed = [];
  await session.save(payload, "unchanged", null, [{ id: "proof", file: file("przelew.pdf"), kind: 1 }], {
    ...progress, onAdditionalUploaded: id => completed.push(id),
  });
  assert.equal(updates, 0);
  assert.deepEqual(uploaded, [{ id: 41, name: "przelew.pdf", kind: 1 }]);
  assert.deepEqual(completed, ["proof"]);
});

function documentsFixture(overrides = {}) {
  const h = hooks(); let sequence = 0;
  const Component = load("app/(app)/owner/expenses/components/ExpenseDocuments.tsx", {
    react: h.react, "@/app/lib/owner/expense-documents": helpers, "@/app/lib/owner/expense-errors": errors,
  }, { crypto: { randomUUID: () => `draft-${++sequence}` } }).default;
  const props = { expense: expense(), mainFile: null, documents: [], busy: false, focusOnOpen: false,
    onMainChange: value => { props.mainFile = value; }, onDocumentsChange: value => { props.documents = value; },
    onDelete: async () => {}, onDownload: async () => {}, ...overrides };
  return { h, props, render: () => h.render(Component, props) };
}

test("document picker supports multiple files with kinds, rejects WEBP and enforces the additional limit", () => {
  const { h, props, render } = documentsFixture();
  const main = () => find(render(), node => node.props["aria-label"] === "Wybierz fakturę główną");
  main().props.onChange({ target: { files: [file("x.webp", "image/webp")], value: "x" } });
  assert.equal(props.mainFile, null);
  assert.ok(find(render(), node => node.props.role === "alert"));
  main().props.onChange({ target: { files: [file()], value: "x" } });
  assert.equal(props.mainFile.name, "faktura.pdf");
  find(render(), node => node.props["aria-label"] === "Rodzaj dodawanych dokumentów").props.onChange({ target: { value: "2" } });
  const extra = () => find(render(), node => node.props["aria-label"] === "Wybierz dokumenty dodatkowe");
  extra().props.onChange({ target: { files: [file("a.pdf"), file("b.pdf")], value: "x" } });
  assert.equal(props.documents.length, 2);
  assert.equal(props.documents[0].kind, 2);
  assert.notEqual(props.documents[0].id, props.documents[1].id);
  props.expense = expense({ attachments: Array.from({ length: 8 }, (_, id) => ({ id, kind: 1, fileName: `${id}.pdf` })) });
  extra().props.onChange({ target: { files: [file("c.pdf")], value: "x" } });
  assert.equal(props.documents.length, 2);
  assert.match(find(render(), node => node.props.role === "alert").props.children, /10 dokumentów/);
  h.unmount();
});

test("stored document deletion needs its confirmation and a failed deletion can be retried", async () => {
  const calls = [];
  let fail = true;
  const { h, render } = documentsFixture({ expense: expense({ attachments: [{ id: 7, kind: 1, fileName: "przelew.pdf" }] }),
    onDelete: async id => { calls.push(id); if (fail) { fail = false; throw new Error("Spróbuj ponownie."); } },
  });
  find(render(), node => node.props.label === "Usuń dokument: przelew.pdf").props.onClick();
  assert.equal(calls.length, 0);
  find(render(), node => node.props.children === "Zostaw").props.onClick();
  assert.equal(calls.length, 0);
  find(render(), node => node.props.label === "Usuń dokument: przelew.pdf").props.onClick();
  await find(render(), node => node.props.children === "Usuń dokument").props.onClick(); await settle();
  assert.deepEqual(calls, [7]);
  assert.ok(find(render(), node => node.props.children === "Usuń dokument"));
  await find(render(), node => node.props.children === "Usuń dokument").props.onClick(); await settle();
  assert.deepEqual(calls, [7, 7]);
  assert.equal(find(render(), node => node.props.children === "Usuń dokument"), null);
  h.unmount();
});

test("form retains the saved expense and queued files after upload failure, even when dictionaries refresh", async () => {
  const h = hooks(), calls = [];
  let fail = true, closed = 0, saved = expense();
  const services = {
    createExpense: async value => { calls.push(["create", value]); return saved; },
    updateExpense: async () => { calls.push(["update"]); return saved; },
    uploadExpenseAttachment: async () => { calls.push(["upload"]); if (fail) { fail = false; throw new Error("Plik jest zbyt duży."); } return saved; },
  };
  const session = load("app/lib/owner/expense-save.ts", { "./expenses": services, "./expense-documents": helpers });
  const month = load("app/lib/formatters/month.ts");
  const vatUtils = load("app/lib/owner/vat-utils.ts", { "../formatters/month": month });
  const formModule = load("app/(app)/owner/expenses/components/ExpenseFormModal.tsx", {
    react: h.react, "@/app/lib/owner/expenses": services, "@/app/lib/owner/expense-save": session,
    "@/app/lib/owner/expense-errors": errors, "../expense-config": load("app/(app)/owner/expenses/expense-config.ts"),
    "@/app/lib/owner/vat-utils": vatUtils,
    "@/app/lib/formatters/month": month,
    "@/app/lib/owner/expense-vat": load("app/lib/owner/expense-vat.ts", { "./vat-utils": vatUtils, "../formatters/month": month }),
    "@/app/(app)/owner/components/owner-toast": { showOwnerError: noop, showOwnerSuccess: noop },
  });
  const props = { open: true, expense: null, legalEntities: [{ id: 3, name: "Studio" }], locations: [],
    categories: [], paymentStatuses: [], recurrenceEditScopes: [], onSaved: noop, onClose: () => { closed++; } };
  const root = formModule.default(props);
  const render = () => h.render(root.type, props);
  const field = label => find(render(), node => node.props.label === label);
  field("Kontrahent").props.onChange("Nowy kontrahent");
  field("Kwota netto").props.onChange("100");
  find(render(), node => node.props.onMainChange).props.onMainChange(file());
  await find(render(), node => node.type === "form").props.onSubmit({ preventDefault() {} }); await settle();
  assert.equal(closed, 0);
  assert.ok(find(render(), node => node.props.role === "alert"));
  props.legalEntities = [{ id: 3, name: "Nowa nazwa studia" }];
  assert.equal(field("Kontrahent").props.value, "Nowy kontrahent");
  assert.equal(find(render(), node => node.props.onMainChange).props.expense.id, 41);
  await find(render(), node => node.type === "form").props.onSubmit({ preventDefault() {} }); await settle();
  assert.equal(calls.filter(call => call[0] === "create").length, 1);
  assert.equal(calls.filter(call => call[0] === "update").length, 0);
  assert.equal(calls.filter(call => call[0] === "upload").length, 2);
  assert.equal(closed, 1);
  h.unmount();
});

test("expense list exposes document counts on desktop and a working route to documents", () => {
  const config = load("app/(app)/owner/expenses/expense-config.ts");
  const List = load("app/(app)/owner/expenses/components/ExpensesList.tsx", {
    "@/app/lib/owner/expense-documents": helpers, "../expense-config": config,
    "@/app/lib/formatters/money": load("app/lib/formatters/money.ts"),
  }).default;
  const opened = [];
  const data = expense({ attachmentFileName: "faktura.pdf", attachments: [{ id: 7 }, { id: 8 }] });
  const tree = List({ expenses: [data], categories: config.fallbackCategories, paymentStatuses: config.fallbackPaymentStatuses,
    totalCount: 1, totalPages: 1, page: 1, pageSize: 25, isLoading: false, loadingExpenseId: null, processingId: null,
    onPageChange: noop, onAdd: noop, onEdit: noop, onMarkPaid: noop, onDelete: noop, onDocuments: item => opened.push(item.id) });
  const table = find(tree, node => node.props.onDocuments && node.props.expenses);
  const tableTree = table.type(table.props);
  const counter = find(tableTree, node => node.props.expense && node.props.onClick);
  counter.props.onClick();
  assert.deepEqual(opened, [41]);
  const html = renderToStaticMarkup(React.createElement(counter.type, counter.props));
  assert.ok(html.includes("3 dokumenty"));
  assert.ok(html.includes("otwórz dokumenty wydatku"));
});
