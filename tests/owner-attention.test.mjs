import test from "node:test";
import assert from "node:assert/strict";
import { load, hooks, find, settle } from "./owner-read-harness.mjs";

const attention = load("app/lib/owner/client-attention.ts", {}, { URLSearchParams });
const plural = load("app/lib/formatters/plural.ts");
const leadForms = load("app/lib/lead-forms.ts");
const contactLinks = load("app/components/leads/LeadContactLinks.tsx", { "@/app/lib/lead-forms": leadForms }).default;
const defaults = load("app/(app)/owner/clients/components/OwnerClientFilters.tsx").defaultOwnerClientFilters;
const pageResult = (query, items, totalCount = items.length) => ({ items, page: query.page, pageSize: query.pageSize, totalCount, totalPages: Math.ceil(totalCount / query.pageSize) });

function browserFixture(h, initialUrl) {
  let url = new URL(initialUrl, "https://atlas.test");
  const window = new EventTarget(), document = new EventTarget(), storage = new Map();
  Object.defineProperty(window, "location", { get: () => url });
  window.history = { state: {}, replaceState(_state, _unused, href) { url = new URL(href, url); } };
  window.sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const listState = load("app/(app)/owner/components/list-url-state.ts", { react: h.react }, { window, document, URLSearchParams });
  return {
    window, document, url: () => url, navigate: href => { url = new URL(href, url); },
    listState: { ...listState, useListScrollRestoration() {} },
    navigation: { useSearchParams: () => url.searchParams, useRouter: () => ({ replace: href => { url = new URL(href, url); } }) },
  };
}

function clientFixture(initialUrl, storedLocation = null, total = 1) {
  const h = hooks(), browser = browserFixture(h, initialUrl), queries = [], scopeChanges = [];
  let locationId = storedLocation;
  const changedEvent = "atlas-owner-location-changed";
  function chooseLocation(value) {
    locationId = value === "all" ? null : Number(value);
    scopeChanges.push(value);
    const event = new Event(changedEvent); Object.defineProperty(event, "detail", { value: { value } });
    browser.window.dispatchEvent(event);
  }
  const reader = load("app/(app)/owner/components/use-owner-read.ts", { react: h.react, "@/app/lib/backend": { getErrorMessage: (_, fallback) => fallback } }, { setTimeout: h.window.setTimeout, clearTimeout: h.window.clearTimeout });
  const Page = load("app/(app)/owner/clients/page.tsx", {
    react: h.react, "next/navigation": browser.navigation,
    "../components/use-owner-read": reader, "../components/list-url-state": browser.listState,
    "@/app/lib/owner/client-attention": attention,
    "@/app/lib/owner/location-filter": {
      OWNER_LOCATION_ALL: "all", OWNER_LOCATION_CHANGED_EVENT: changedEvent, OWNER_LOCATION_STORAGE_KEY: "atlas-owner-location-id",
      parseOwnerLocationId: value => value === "all" || !value ? null : Number(value),
      useOwnerLocationFilter: () => ({ selectedLocationId: locationId, setSelectedLocationValue: chooseLocation }),
    },
    "@/app/lib/owner/clients": { getOwnerClients: async query => {
      queries.push(query);
      // Package belongs to the selected scope, home location intentionally differs.
      return pageResult(query, total ? [{ id: 8, fullName: "Anna Nowak", locationId: 99 }] : [], total);
    } },
    "@/app/(app)/owner/clients/components/OwnerClientFilters": { default: () => null, defaultOwnerClientFilters: defaults },
    "@/app/components/clients/client-list-display": { pluralizeClients: count => `${count} klientów`, clientResultsLabel: (count, total) => `${count} z ${total}`, clientAmountDue: () => ({ label: "", tone: "settled" }) },
  }, { window: browser.window, document: browser.document, URLSearchParams }).default;
  const root = Page().props.children;
  const render = () => h.render(root.type, root.props);
  const flush = async () => { let tree; for (let i = 0; i < 4; i++) { tree = render(); h.commit(); h.timers(); await settle(); } return tree; };
  return { h, browser, queries, scopeChanges, chooseLocation, render, flush };
}

test("attention URLs use exact case and carry only the dashboard scope", () => {
  for (const value of ["withoutTraining30Days", "oneRemainingSession", "expiredPackage"]) {
    assert.equal(attention.readClientAttention(value), value);
    const href = attention.clientAttentionHref(value, 2);
    const url = new URL(href, "https://atlas.test");
    assert.deepEqual([...url.searchParams], [["attention", value], ["locationId", "2"]]);
    assert.equal(attention.clientAttentionHref(value), `/owner/clients?attention=${value}`);
  }
  for (const value of [null, "", "ExpiredPackage", "ONEremainingSession", "__proto__"]) assert.equal(attention.readClientAttention(value), undefined);
});

for (const value of ["withoutTraining30Days", "oneRemainingSession", "expiredPackage"]) {
  test(`client entry ${value} sends a paged, clean query with URL scope and retains every server item`, async () => {
    const f = clientFixture(`/owner/clients?attention=${value}&locationId=2`, 7);
    const tree = await f.flush(), query = f.queries.at(-1);
    assert.equal(query.attention, value); assert.equal(query.locationId, 2);
    assert.equal(query.page, 1); assert.equal(query.pageSize, 25); assert.equal(query.isArchived, false);
    for (const key of ["search", "trainerId", "status", "packageStatus", "hasAmountDue", "hasPendingReward"]) assert.equal(query[key], undefined);
    assert.ok(find(tree, node => node.props.client?.id === 8), "home location must not re-filter package attention results");
    assert.ok(find(tree, node => node.props["aria-label"] === `Usuń filtr: ${attention.clientAttentionLabels[value]}`));
    assert.equal(find(tree, node => node.props.title === "Lista klientów").props.meta, "1 klientów");
    assert.ok(f.queries.every(query => query.pageSize === 25), "no home-location denominator for package-scoped attention");
    assert.equal(f.scopeChanges[0], "2");
    f.h.unmount();
  });
}

test("whole-studio attention overrides a previously stored location", async () => {
  const f = clientFixture("/owner/clients?attention=oneRemainingSession", 7);
  await f.flush();
  assert.equal(f.queries.at(-1).locationId, null);
  assert.equal(f.scopeChanges[0], "all");
  assert.equal(f.browser.url().searchParams.has("locationId"), false);
  f.h.unmount();
});

test("removing attention resets pagination, preserves location and drops attention from the next request", async () => {
  const f = clientFixture("/owner/clients?attention=expiredPackage&locationId=2&page=2", null, 50);
  let tree = await f.flush();
  assert.equal(f.queries.at(-1).page, 2);
  find(tree, node => node.props["aria-label"] === "Usuń filtr: Pakiet po terminie").props.onClick();
  tree = await f.flush();
  assert.equal(f.queries.at(-1).attention, undefined); assert.equal(f.queries.at(-1).page, 1);
  assert.equal(f.queries.at(-1).locationId, 2);
  assert.equal(f.browser.url().searchParams.has("attention"), false);
  assert.equal(f.browser.url().searchParams.has("page"), false);
  f.h.unmount();
});

test("additional filters can narrow attention, and browser navigation restores URL filters and page", async () => {
  const original = "/owner/clients?attention=oneRemainingSession&locationId=2&page=2";
  const f = clientFixture(original, null, 100);
  let tree = await f.flush();
  find(tree, node => node.props.value?.trainerFilter === "all").props.onChange({ ...defaults, search: "Anna", amountDueOnly: true });
  await f.flush();
  assert.equal(f.queries.at(-1).page, 1); assert.equal(f.queries.at(-1).attention, "oneRemainingSession");
  assert.equal(f.queries.at(-1).search, "Anna"); assert.equal(f.queries.at(-1).hasAmountDue, true);
  const narrowed = f.browser.url().href;
  f.browser.navigate(original); await f.flush();
  assert.equal(f.queries.at(-1).page, 2); assert.equal(f.queries.at(-1).search, undefined); assert.equal(f.queries.at(-1).hasAmountDue, undefined);
  f.browser.navigate(narrowed); await f.flush();
  assert.equal(f.queries.at(-1).page, 1); assert.equal(f.queries.at(-1).search, "Anna"); assert.equal(f.queries.at(-1).hasAmountDue, true);
  f.h.unmount();
});

test("topbar changes update the URL scope and reset the page", async () => {
  const f = clientFixture("/owner/clients?attention=expiredPackage&locationId=2&page=2", null, 100);
  await f.flush(); f.chooseLocation("3"); await f.flush();
  assert.equal(f.queries.at(-1).locationId, 3); assert.equal(f.queries.at(-1).page, 1);
  assert.equal(f.browser.url().searchParams.get("locationId"), "3");
  f.chooseLocation("all"); await f.flush();
  assert.equal(f.queries.at(-1).locationId, null); assert.equal(f.browser.url().searchParams.has("locationId"), false);
  assert.equal(f.browser.url().searchParams.get("attention"), "expiredPackage");
  f.h.unmount();
});

test("an unknown attention value is removable and never turns into an unfiltered client request", async () => {
  const f = clientFixture("/owner/clients?attention=ExpiredPackage&locationId=2");
  const tree = await f.flush();
  assert.equal(f.queries.length, 0);
  assert.match(find(tree, node => node.props.error)?.props.error ?? "", /filtr klientów jest niedostępny/);
  find(tree, node => node.props["aria-label"] === "Usuń filtr: Nieznany filtr").props.onClick();
  await f.flush(); assert.equal(f.queries.at(-1).attention, undefined);
  f.h.unmount();
});

test("an empty attention list offers to clear its filter", async () => {
  const f = clientFixture("/owner/clients?attention=withoutTraining30Days&locationId=2", 2, 0);
  const tree = await f.flush();
  const empty = find(tree, node => node.props.title === "Brak klientów spełniających wybrane kryteria");
  assert.ok(empty); empty.props.action.props.onClick(); await f.flush();
  assert.equal(f.queries.at(-1).attention, undefined); assert.equal(f.queries.at(-1).locationId, 2);
  f.h.unmount();
});

const lead = { id: 7, firstName: "Anna", lastName: "Kowalska", fullName: "Anna Kowalska", phoneNumber: "+48600100200", phoneContactUrl: "tel:+48600100200", email: "anna@example.test", status: "New", trainerId: null, trainerFullName: null, clientId: null, nextConsultationAt: null, campaign: "Jesień 2026", notes: null };

function leadFixture(initialUrl = "/owner/leads?status=New") {
  const h = hooks(), browser = browserFixture(h, initialUrl), queries = [];
  const api = load("app/lib/owner/leads.ts", { "../backend": { backendGet: async (_path, query) => { queries.push(query); return pageResult(query, [lead], 30); } } });
  const reader = load("app/(app)/owner/components/use-owner-read.ts", { react: h.react, "@/app/lib/backend": { getErrorMessage: (_, fallback) => fallback } }, { setTimeout: h.window.setTimeout, clearTimeout: h.window.clearTimeout });
  const Page = load("app/components/leads/LeadListPage.tsx", {
    react: h.react, "next/navigation": browser.navigation, "@/app/(app)/owner/components/list-url-state": browser.listState,
    "@/app/(app)/owner/components/use-owner-read": reader, "@/app/lib/owner/leads": api, "@/app/lib/formatters/plural": plural,
    "@/app/lib/lead-forms": leadForms, "./LeadContactLinks": { __esModule: true, default: contactLinks },
  }, { window: browser.window, document: browser.document, URLSearchParams }).default;
  const root = Page().props.children;
  const render = () => h.render(root.type, root.props);
  const flush = async () => { let tree; for (let i = 0; i < 4; i++) { tree = render(); h.commit(); h.timers(); await settle(); } return tree; };
  return { h, browser, queries, render, flush };
}

test("lead tile entry requests New with pagination and no location, and exposes direct contact", async () => {
  const f = leadFixture("/owner/leads?status=New&locationId=2");
  let tree = await f.flush();
  assert.deepEqual({ ...f.queries.at(-1) }, { page: 1, pageSize: 25, search: undefined, status: "New", trainerId: undefined });
  assert.equal(f.browser.url().searchParams.has("locationId"), false);
  assert.ok(find(tree, node => node.props.children === "Całe studio"));
  const row = find(tree, node => node.props.lead?.id === 7);
  const renderedRow = row.type(row.props);
  const contact = find(renderedRow, node => node.type === contactLinks);
  const contactTree = contact.type(contact.props);
  assert.ok(find(contactTree, node => node.props.href === "tel:+48600100200"));
  assert.ok(find(contactTree, node => node.props.href === "mailto:anna@example.test"));
  find(tree, node => node.props["aria-label"] === "Usuń filtr: Do kontaktu").props.onClick();
  tree = await f.flush(); assert.equal(f.queries.at(-1).status, undefined);
  assert.equal(f.browser.url().searchParams.has("status"), false);
  f.browser.navigate("/owner/leads?status=New&page=2"); await f.flush();
  assert.equal(f.queries.at(-1).status, "New"); assert.equal(f.queries.at(-1).page, 2);
  f.h.unmount();
});

test("lead adapter strips location even at runtime and rejects malformed page responses", async () => {
  let captured, response = pageResult({ page: 1, pageSize: 25 }, [lead]);
  const api = load("app/lib/owner/leads.ts", { "../backend": { backendGet: async (path, query, signal) => { captured = { path, query, signal }; return response; } } });
  const signal = new AbortController().signal;
  await api.getOwnerLeads({ page: 1, pageSize: 25, status: "New", locationId: 2 }, signal);
  assert.equal(captured.path, "leads"); assert.equal(captured.query.locationId, undefined); assert.equal(captured.signal, signal);
  for (const invalid of [[lead], { ...response, items: null }, { ...response, totalCount: -1 }, { ...response, totalPages: NaN }]) {
    response = invalid; await assert.rejects(api.getOwnerLeads({ page: 1, pageSize: 25 }), /Nie udało się odczytać listy leadów/);
  }
});
