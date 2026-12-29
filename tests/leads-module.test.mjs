import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { load, hooks, find, deferred, settle } from "./owner-read-harness.mjs";

const plain = value => JSON.parse(JSON.stringify(value));
const event = { preventDefault() {} };
class ApiError extends Error { constructor(message, status) { super(message); this.status = status; } }
const groups = load("app/lib/group-sessions.ts");
const messages = load("app/lib/user-messages.ts", { "./group-sessions": groups });
const backendErrors = { ApiError, getErrorMessage: (error, fallback) => messages.userMessage(error?.message, fallback) };
const forms = load("app/lib/lead-forms.ts", { "./backend": backendErrors });
const utils = load("app/(app)/owner/schedule/session-utils.ts", {
  "@/app/lib/group-sessions": groups, "@/app/lib/user-messages": messages,
  "./date-utils": { toDateTimeLocalValue: date => date.toISOString().slice(0, 16) },
});
const lead = { id: 7, firstName: "Anna", lastName: "Kowalska", fullName: "Anna Kowalska", phoneNumber: "+48600100200", phoneContactUrl: "tel:+48600100200", email: "anna@example.test", source: "Meta", campaign: "Zima 2026", notes: "Kontakt po 16", status: "Scheduled", trainerId: 3, trainerFullName: "Tomasz Trener", clientId: null, consultationsCount: 1, consultations: [{ sessionId: 120, title: "Anna K", startAt: "2026-12-22T09:00:00Z", endAt: "2026-12-22T10:00:00Z", status: "Completed", trainerId: 3, trainerFullName: "Tomasz Trener", locationId: 2, locationName: "Kłaj" }] };
const session = { id: 120, title: "Anna K", startAt: "2026-12-28T09:00:00Z", endAt: "2026-12-28T10:00:00Z", trainerId: 3, trainerFullName: "Tomasz Trener", locationId: 2, locationName: "Kłaj", status: "Planned", plannedSessionType: "Consultation", participants: [], participantsCount: 0, leadId: 7, lead, canEdit: true };
const consultationForm = { ...utils.getDefaultFormValues({ session: null, date: new Date(session.startAt), trainers: [], locations: [] }), title: "", trainerId: "3", locationId: "2", startAt: "2026-12-28T09:00", endAt: "2026-12-28T10:00", plannedSessionType: "Consultation" };
const noModule = () => null;
const link = { __esModule: true, default: ({ href, children }) => React.createElement("a", { href }, children) };

function readHook(h) {
  return load("app/(app)/owner/components/use-owner-read.ts", { react: h.react, "@/app/lib/backend": backendErrors }, { setTimeout: h.window.setTimeout, clearTimeout: h.window.clearTimeout });
}
async function flush(h, render, passes = 3) {
  let tree; for (let i = 0; i < passes; i++) { tree = render(); h.commit(); h.timers(); await settle(); } return tree;
}

test("contact form normalizes phone separators, validates required data and never sends Converted on edit", () => {
  const form = { ...forms.leadForm(), firstName: " Anna ", lastName: " Kowalska ", phoneNumber: "+48 (600) 100-200", email: " anna@example.test ", campaign: " Zima ", notes: " Po 16 " };
  assert.deepEqual(plain(forms.validateLeadForm(form)), {});
  assert.deepEqual(plain(forms.toLeadPayload(form)), { firstName: "Anna", lastName: "Kowalska", phoneNumber: "+48600100200", email: "anna@example.test", source: "Manual", campaign: "Zima", notes: "Po 16" });
  for (const phoneNumber of ["", "12345", "1234567890123456", "+48 abc 100 200", "++48600100200"]) assert.ok(forms.validateLeadForm({ ...form, phoneNumber }).phoneNumber);
  for (const phoneNumber of ["123456", "+123456789012345"]) assert.equal(forms.validateLeadForm({ ...form, phoneNumber }).phoneNumber, undefined);
  assert.ok(forms.validateLeadForm(forms.leadForm()).firstName);
  assert.ok(forms.validateLeadForm({ ...form, lastName: " " }).lastName);
  assert.ok(forms.validateLeadForm({ ...form, email: "brak-małpy" }).email);
  assert.equal(forms.toLeadUpdatePayload({ ...form, status: "Converted" }).status, undefined);
  assert.equal(forms.toLeadUpdatePayload({ ...form, status: "Rejected" }).status, "Rejected");
  assert.equal(forms.leadPhoneHref({ ...lead, phoneContactUrl: "javascript:alert(1)" }), "tel:+48600100200");
});

test("lead errors give a usable Polish message and never expose server diagnostics", () => {
  assert.match(forms.leadMutationError(new ApiError("Lead has planned consultation", 400), "archive"), /Najpierw/);
  assert.match(forms.leadMutationError(new ApiError("Trainer does not work at location", 400), "convert"), /Trener musi/);
  assert.match(forms.leadMutationError(new ApiError("Lead already converted", 400), "convert"), /już.*klientów/);
  for (const action of ["save", "archive", "convert"]) assert.doesNotMatch(forms.leadMutationError(new Error("Unhandled backend DTO failure"), action), /Unhandled|backend|DTO/);
});

test("owner CRUD and both conversions use their contracted routes; trainer calls cannot widen their scope", async () => {
  const calls = [];
  const backend = Object.fromEntries(["Get", "Post", "Put", "Delete"].map(method => ["backend" + method, async (path, payload, signal) => {
    calls.push({ method, path, payload, signal });
    return method === "Get" && path.endsWith("leads") ? { page: 1, pageSize: 25, items: [lead], totalCount: 1, totalPages: 1 } : lead;
  }]));
  const owner = load("app/lib/owner/leads.ts", { "../backend": backend });
  const trainer = load("app/lib/trainer/leads.ts", { "../backend": backend });
  const signal = new AbortController().signal, payload = forms.toLeadPayload(forms.leadForm(lead));
  await owner.createLead(payload); await owner.updateLead(7, { ...payload, status: "Rejected" }); await owner.archiveLead(7);
  await owner.getOwnerLead(7, signal); await trainer.getTrainerLead(7, signal);
  await owner.convertOwnerLead(7, { locationId: 2, trainerId: 3 });
  await trainer.convertTrainerLead(7, { locationId: 2, trainerId: 99, email: null });
  await trainer.getTrainerLeads({ page: 1, pageSize: 25, status: "New", trainerId: 99, locationId: 44 }, signal);
  assert.deepEqual(calls.map(call => `${call.method} ${call.path}`), ["Post leads", "Put leads/7", "Delete leads/7", "Get leads/7", "Get trainer-portal/leads/7", "Post leads/7/convert", "Post trainer-portal/leads/7/convert", "Get trainer-portal/leads"]);
  assert.equal(calls[3].signal, signal); assert.equal(calls[4].signal, signal);
  assert.equal(calls[5].payload.trainerId, 3); assert.equal(calls[6].payload.trainerId, undefined);
  assert.equal(calls[7].payload.locationId, undefined); assert.equal(calls[7].payload.trainerId, undefined);
});

test("consultation attachment uses leadId, empty participants and the server's default title", () => {
  const payload = utils.toSessionPayload({ ...consultationForm, leadId: "7", participantIds: ["88"], participantsEdited: true }, null);
  assert.equal(payload.leadId, 7); assert.equal(payload.title, null);
  assert.deepEqual(plain(payload.participants), []); assert.equal(payload.isPubliclyBookable, false);
  assert.equal(payload.clientId, undefined); assert.equal(payload.removeLead, undefined);
});

test("rescheduling preserves the lead without trying to attach it again; owner can change or explicitly remove it", () => {
  const initial = utils.getDefaultFormValues({ session, date: new Date(session.startAt), trainers: [], locations: [] });
  assert.equal(initial.leadId, "7");
  const moved = utils.toSessionPayload({ ...initial, startAt: "2026-12-29T09:00", endAt: "2026-12-29T10:00" }, session, false);
  assert.equal(moved.leadId, undefined); assert.equal(moved.removeLead, undefined); assert.deepEqual(plain(moved.participants), []);
  assert.equal(utils.toSessionPayload({ ...initial, leadId: "9" }, session).leadId, 9);
  const detached = utils.toSessionPayload({ ...initial, leadId: "" }, session);
  assert.equal(detached.removeLead, true); assert.equal(detached.leadId, undefined);
  assert.throws(() => utils.toSessionPayload({ ...initial, plannedSessionType: "OneToOne" }, session), /Najpierw odłącz/);
  assert.throws(() => utils.toSessionPayload({ ...initial, leadId: "9" }, session, false), /właściciel/);
  assert.throws(() => utils.toSessionPayload({ ...initial, leadId: "" }, session, false), /właściciel/);
  assert.throws(() => utils.toSessionPayload({ ...consultationForm, leadId: "7" }, null, false), /właściciel/);
});

test("manual contact creation validates before saving, prevents duplicate submission and preserves input on failure", async () => {
  const h = hooks(), pending = deferred(), calls = [], saved = [];
  const Component = load("app/components/leads/LeadFormModal.tsx", {
    react: h.react, "@/app/lib/lead-forms": forms,
    "@/app/lib/owner/leads": { createLead: async payload => { calls.push(payload); return pending.promise; } },
  }).default;
  const render = () => h.render(Component, { onClose() {}, onSaved: value => saved.push(value) });
  let tree = render(); h.commit(); await find(tree, node => node.type === "form").props.onSubmit(event);
  assert.equal(calls.length, 0); assert.ok(find(render(), node => node.props.error?.includes?.("Podaj imię")));
  for (const [label, value] of [["Imię", "Anna"], ["Nazwisko", "Kowalska"], ["Telefon", "+48 600 100 200"]]) find(render(), node => node.props.label === label).props.onChange(value);
  tree = render(); const submit = find(tree, node => node.type === "form").props.onSubmit;
  const first = submit(event); await submit(event); assert.equal(calls.length, 1);
  pending.reject(new ApiError("Phone is invalid", 400)); await first;
  assert.equal(saved.length, 0); tree = render();
  assert.equal(find(tree, node => node.props.label === "Telefon").props.value, "+48 600 100 200");
  assert.ok(find(tree, node => node.props.role === "alert" && /numer telefonu/.test(node.props.children)));
  h.unmount();
});

function convertFixture(trainerAccess, currentLead = lead, pending = null) {
  const h = hooks(), calls = [], results = [], reads = [];
  const Component = load("app/components/leads/LeadConvertModal.tsx", {
    react: h.react, "@/app/lib/lead-forms": forms, "@/app/(app)/owner/components/use-owner-read": readHook(h),
    "@/app/lib/owner/locations": { getLocations: async () => { reads.push("owner"); return [{ id: 2, name: "Kłaj", isActive: true }, { id: 4, name: "Kraków", isActive: true }, { id: 9, name: "Nieaktywna", isActive: false }]; } },
    "@/app/lib/trainer/portal": { getTrainerPortalMe: async () => { reads.push("trainer"); return { locationIds: [2, 4], locationNames: ["Kłaj", "Kraków"] }; } },
    "@/app/lib/owner/leads": { convertOwnerLead: async (id, payload) => { calls.push({ role: "owner", id, payload }); return pending ? pending.promise : { leadId: id, clientId: 81 }; } },
    "@/app/lib/trainer/leads": { convertTrainerLead: async (id, payload) => { calls.push({ role: "trainer", id, payload }); return pending ? pending.promise : { leadId: id, clientId: 81 }; } },
  }).default;
  const render = () => h.render(Component, { lead: currentLead, trainerAccess, onClose() {}, onConverted: value => results.push(value) });
  return { h, render, calls, results, reads };
}

for (const trainerAccess of [false, true]) test(`${trainerAccess ? "trainer" : "owner"} makes a client in an allowed location and passes contact information`, async () => {
  const f = convertFixture(trainerAccess), tree = await flush(f.h, f.render);
  assert.deepEqual(f.reads, [trainerAccess ? "trainer" : "owner"]);
  const location = find(tree, node => node.props.label === "Lokalizacja klienta");
  assert.equal(location.props.value, "2"); assert.ok(location.props.options.every(option => option.value !== "9"));
  location.props.onChange("4");
  find(f.render(), node => node.props.label === "Cel treningów (opcjonalnie)").props.onChange("Silniejsze plecy");
  await find(f.render(), node => node.type === "form").props.onSubmit(event);
  assert.equal(f.calls[0].role, trainerAccess ? "trainer" : "owner");
  assert.equal(f.calls[0].payload.locationId, 4); assert.equal(f.calls[0].payload.email, lead.email); assert.equal(f.calls[0].payload.goal, "Silniejsze plecy");
  assert.equal(f.calls[0].payload.trainerId, trainerAccess ? undefined : 3);
  assert.equal(f.calls[0].payload.packageId, undefined); assert.equal(f.calls[0].payload.password, undefined);
  assert.deepEqual(f.results, [{ leadId: 7, clientId: 81 }]); f.h.unmount();
});

test("conversion requires a valid location without a consultation and never submits twice", async () => {
  const pending = deferred(), f = convertFixture(true, { ...lead, consultations: [], consultationsCount: 0 }, pending);
  let tree = await flush(f.h, f.render);
  await find(tree, node => node.type === "form").props.onSubmit(event); assert.equal(f.calls.length, 0);
  find(f.render(), node => node.props.label === "Lokalizacja klienta").props.onChange("99");
  await find(f.render(), node => node.type === "form").props.onSubmit(event); assert.equal(f.calls.length, 0);
  find(f.render(), node => node.props.label === "Lokalizacja klienta").props.onChange("2");
  tree = f.render(); const submit = find(tree, node => node.type === "form").props.onSubmit;
  const first = submit(event); await submit(event); assert.equal(f.calls.length, 1);
  pending.resolve({ leadId: 7, clientId: 81 }); await first;
  assert.equal(f.results.length, 1); f.h.unmount();
});

test("an already converted contact cannot create another client", async () => {
  const f = convertFixture(false, { ...lead, status: "Converted", clientId: 81 });
  await flush(f.h, f.render); await find(f.render(), node => node.type === "form").props.onSubmit(event);
  assert.equal(f.calls.length, 0); f.h.unmount();
});

test("session contact exposes a direct phone and conversion route only when the server supplies the contact", () => {
  const links = load("app/components/leads/LeadContactLinks.tsx", { "@/app/lib/lead-forms": forms }).default;
  const Contact = load("app/components/leads/SessionLeadContact.tsx", { "next/link": link, "@/app/lib/lead-forms": forms, "./LeadContactLinks": { __esModule: true, default: links } }).default;
  assert.equal(Contact({ lead: null, trainerAccess: true }), null);
  const html = renderToStaticMarkup(React.createElement(Contact, { lead, trainerAccess: true }));
  assert.match(html, /href="tel:\+48600100200"/); assert.match(html, /href="\/trainer\/leads\/7\?action=client"/);
  assert.match(html, /Zrób klientem/);
  const converted = renderToStaticMarkup(React.createElement(Contact, { lead: { ...lead, clientId: 81, status: "Converted" }, trainerAccess: true }));
  assert.match(converted, /href="\/trainer\/clients\/81"/); assert.doesNotMatch(converted, /Zrób klientem/);
});

test("calendar sessions retain authorized contact details and never reconstruct a hidden phone from leadId", () => {
  const mappers = load("app/lib/trainer/portal-mappers.ts");
  const mapped = mappers.trainerPortalSessionsToCalendarSessions({ sessions: [{ ...session, sessionId: 120 }] })[0];
  assert.equal(mapped.leadId, 7); assert.equal(mapped.lead, lead);
  const block = load("app/(app)/owner/schedule/components/SessionBlock.tsx", {
    "@/app/lib/group-sessions": groups, "../session-utils": utils,
    "@/app/lib/calendar/outlook-colors": load("app/lib/calendar/outlook-colors.ts"), "../date-utils": { formatTime: value => value.slice(11, 16) },
  });
  assert.match(block.describeSession(mapped), /tel\. \+48600100200/);
  const visible = renderToStaticMarkup(React.createElement(block.default, { session: mapped, heightPx: 90, onSelect() {} }));
  assert.match(visible, />\+48600100200<\/span>/);
  const hidden = { ...mapped, lead: null };
  assert.doesNotMatch(block.describeSession(hidden), /\+48600100200/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(block.default, { session: hidden, heightPx: 90, onSelect() {} })), /\+48600100200/);
});

function detailFixture(trainerAccess, currentLead = lead, action = "") {
  const h = hooks(), reads = [], routes = [];
  const Convert = noModule;
  const Page = load("app/components/leads/LeadDetailsPage.tsx", {
    react: h.react, "next/navigation": { useRouter: () => ({ push: href => routes.push(href), replace() {} }), useSearchParams: () => new URLSearchParams(action) },
    "@/app/(app)/owner/components/use-owner-read": readHook(h),
    "@/app/(app)/owner/components/list-url-state": { useListReturnHref: path => path },
    "@/app/lib/owner/leads": { getOwnerLead: async () => { reads.push("owner"); return currentLead; }, leadStatusLabels: { Scheduled: "Konsultacja umówiona", Converted: "Klient" } },
    "@/app/lib/trainer/leads": { getTrainerLead: async () => { reads.push("trainer"); return currentLead; } },
    "@/app/lib/lead-forms": forms, "./LeadConvertModal": { __esModule: true, default: Convert },
    "@/app/(app)/owner/schedule/session-utils": utils,
  }).default;
  const root = Page({ id: 7, trainerAccess }).props.children;
  const render = () => h.render(root.type, root.props);
  return { h, render, reads, routes, Convert };
}

for (const trainerAccess of [false, true]) test(`${trainerAccess ? "trainer" : "owner"} conversion opens the existing client profile for choosing a package`, async () => {
  const f = detailFixture(trainerAccess, lead, "action=client"), tree = await flush(f.h, f.render);
  assert.deepEqual(f.reads, [trainerAccess ? "trainer" : "owner"]);
  if (trainerAccess) {
    assert.equal(find(tree, node => node.props.children === "Edytuj dane"), null);
    assert.equal(find(tree, node => node.props.children === "Usuń z listy"), null);
  }
  const modal = find(tree, node => node.type === f.Convert && node.props.onConverted);
  assert.ok(modal); modal.props.onConverted({ leadId: 7, clientId: 81 });
  assert.deepEqual(f.routes, [`/${trainerAccess ? "trainer" : "owner"}/clients/81`]); f.h.unmount();
});

test("the consultation editor starts with the selected contact; the trainer sees contact details without an owner picker", () => {
  for (const trainerAccess of [false, true]) {
    const h = hooks(), submissions = [], Picker = () => null, Contact = () => null;
    const Editor = load("app/(app)/owner/schedule/components/SessionEditorModal.tsx", {
      react: h.react, "@/app/lib/group-sessions": groups, "@/app/lib/user-messages": messages,
      "../session-utils": utils, "../options": load("app/(app)/owner/schedule/options.ts"), "../client-utils": load("app/(app)/owner/schedule/client-utils.ts"),
      "../date-utils": load("app/(app)/owner/schedule/date-utils.ts"),
      "@/app/components/leads/LeadPicker": { __esModule: true, default: Picker }, "@/app/components/leads/SessionLeadContact": { __esModule: true, default: Contact },
    }).default;
    const tree = h.render(Editor, {
      open: true, session: trainerAccess ? session : null, defaultLead: trainerAccess ? null : lead, trainerAccess,
      anchorDate: new Date(session.startAt), trainers: [{ id: 3, fullName: "Tomasz Trener" }], locations: [{ id: 2, name: "Kłaj" }], clients: [],
      isSaving: false, onClose() {}, onSubmit: values => submissions.push(values),
    });
    const picker = find(tree, node => node.type === Picker), contact = find(tree, node => node.type === Contact);
    if (trainerAccess) { assert.equal(picker, null); assert.equal(contact.props.lead, lead); }
    else { assert.equal(picker.props.value, "7"); assert.equal(picker.props.initialLead, lead); }
    find(tree, node => node.type === "form").props.onSubmit(event);
    assert.equal(submissions[0].plannedSessionType, "Consultation"); assert.equal(submissions[0].leadId, "7");
    h.unmount();
  }
});

test("session edit preserves the assigned inactive trainer while new sessions default to an available trainer", () => {
  for (const editing of [false, true]) {
    const h = hooks();
    const Editor = load("app/(app)/owner/schedule/components/SessionEditorModal.tsx", {
      react: h.react, "@/app/lib/group-sessions": groups, "@/app/lib/user-messages": messages,
      "../session-utils": utils, "../options": load("app/(app)/owner/schedule/options.ts"), "../client-utils": load("app/(app)/owner/schedule/client-utils.ts"),
    }).default;
    const tree = h.render(Editor, {
      open: true, session: editing ? { ...session, trainerId: 7, trainerFullName: "Dotychczasowy trener" } : null,
      anchorDate: new Date(session.startAt), trainers: [{ id: 7, fullName: "Dotychczasowy trener", status: "Inactive" }, { id: 3, fullName: "Aktywny trener", status: "Active" }],
      defaultTrainerId: 7, locations: [{ id: 2, name: "Studio" }], clients: [], isSaving: false, onClose() {}, onSubmit() {},
    });
    const select = find(tree, node => node.props.kind === "trainers");
    assert.equal(select.props.value, editing ? "7" : "3");
    assert.equal(select.props.initialName, editing ? "Dotychczasowy trener" : "Aktywny trener");
    assert.equal(select.props.preserveInactiveTrainer, editing);
    h.unmount();
  }
});

test("consultation picker pages across the studio, disables clients and explicitly detaches a person", async () => {
  const h = hooks(), queries = [], Contact = () => null;
  let value = "";
  const Picker = load("app/components/leads/LeadPicker.tsx", {
    react: h.react, "@/app/(app)/owner/components/use-owner-read": readHook(h), "@/app/lib/lead-forms": forms,
    "@/app/lib/owner/leads": { leadStatusLabels: { Scheduled: "Konsultacja umówiona", Converted: "Klient" }, getOwnerLeads: async query => { queries.push(query); return { items: [lead, { ...lead, id: 9, status: "Converted", clientId: 81 }], page: 1, pageSize: 25, totalCount: 2, totalPages: 1 }; } },
    "./SessionLeadContact": { __esModule: true, default: Contact },
  }).default;
  const render = () => h.render(Picker, { value, onChange: next => { value = next; } });
  let tree = render(); h.commit(); assert.equal(queries.length, 0);
  find(tree, node => node.props.children === "Wybierz leada").props.onClick(); tree = await flush(h, render);
  assert.equal(queries[0].page, 1); assert.equal(queries[0].pageSize, 25); assert.equal(queries[0].locationId, undefined);
  const choices = find(tree, node => node.type === "ul").props.children;
  assert.equal(choices[1].props.children.props.disabled, true);
  choices[0].props.children.props.onClick(); tree = render();
  assert.equal(value, "7"); assert.equal(find(tree, node => node.type === Contact).props.lead, lead);
  find(tree, node => node.props.children === "Odłącz leada").props.onClick(); assert.equal(value, ""); h.unmount();
});

test("a contact link opens a new consultation and aborts a previously selected contact", async () => {
  const h = hooks(), requests = [], Editor = () => null;
  let url = new URL("https://atlas.test/owner/schedule?leadId=7");
  const data = { trainers: [{ id: 3, fullName: "Tomasz Trener", locationIds: [2] }], locations: [{ id: 2, name: "Kłaj", isActive: true }], clients: [], defaultTrainerId: 3 };
  const Page = load("app/(app)/owner/schedule/page.tsx", {
    react: h.react, "next/navigation": { useRouter: () => ({ replace() {} }), usePathname: () => "/owner/schedule", useSearchParams: () => url.searchParams },
    "@/app/lib/owner/location-filter": { useOwnerLocationFilter: () => ({ selectedLocationId: null }), matchesOwnerLocationId: () => true },
    "@/app/lib/session-corrections": { useSessionCorrectionRevision: () => 0 },
    "../components/use-owner-read": { useOwnerRead: key => ({ data: key === "outlook" ? { isConnected: true } : key === "schedule-resources" ? data : [], loading: false, reload: async () => {}, retry() {} }) },
    "@/app/lib/owner/leads": { getOwnerLead: (id, signal) => { const pending = deferred(); requests.push({ ...pending, id, signal }); return pending.promise; } },
    "./date-utils": load("app/(app)/owner/schedule/date-utils.ts"), "./session-utils": utils, "@/app/(app)/owner/schedule/session-utils": utils,
    "./components/SessionEditorModal": { __esModule: true, default: Editor },
  }, { window: { get location() { return url; }, history: { state: {}, replaceState(_state, _unused, href) { url = new URL(href, url); } } }, URLSearchParams }).default;
  const render = () => h.render(Page);
  render(); h.commit(); assert.equal(requests[0].id, 7);
  url = new URL("https://atlas.test/owner/schedule?leadId=9"); render(); h.commit();
  assert.equal(requests[0].signal.aborted, true); assert.equal(requests[1].id, 9);
  requests[0].resolve(lead); requests[1].resolve({ ...lead, id: 9 }); await settle();
  const tree = await flush(h, render), editor = find(tree, node => node.type === Editor);
  assert.equal(editor.props.open, true); assert.equal(editor.props.defaultLead.id, 9); assert.equal(editor.props.session, null);
  assert.equal(url.searchParams.has("leadId"), false); h.unmount();
});
