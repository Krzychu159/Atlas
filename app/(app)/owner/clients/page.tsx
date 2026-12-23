"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Archive, Gift, SearchX, UserPlus, UsersRound, X } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { ListSection } from "@/app/components/ui/list/ListSection";
import { ListState } from "@/app/components/ui/list/ListState";
import {
  getOwnerClients,
  type OwnerClientsQuery,
} from "@/app/lib/owner/clients";
import {
  OWNER_LOCATION_ALL, OWNER_LOCATION_CHANGED_EVENT, OWNER_LOCATION_STORAGE_KEY, parseOwnerLocationId, useOwnerLocationFilter,
} from "@/app/lib/owner/location-filter";
import { clientAttentionLabels, readClientAttention } from "@/app/lib/owner/client-attention";
import AddClientModal from "@/app/(app)/owner/clients/components/AddClientModal";
import OwnerClientFilters, {
  defaultOwnerClientFilters,
  type OwnerClientFiltersValue,
} from "@/app/(app)/owner/clients/components/OwnerClientFilters";
import ClientList from "@/app/components/clients/ClientList";
import ClientListRow from "@/app/components/clients/ClientListRow";
import { clientAmountDue, clientResultsLabel, pluralizeClients, type ClientPackageFilter } from "@/app/components/clients/client-list-display";
import { useOwnerRead } from "../components/use-owner-read";
import { OwnerReadState } from "../components/OwnerReadState";
import { PaymentPagination } from "@/app/components/payments/PaymentPagination";
import { listUrlKey, readPositiveInt, useListScrollRestoration, useListUrlSync } from "../components/list-url-state";

const CLIENT_SORTS: Record<string, NonNullable<OwnerClientsQuery["sort"]>> = { newest: "createdDesc", name: "name", "package-usage": "packageUsageDesc", trainer: "trainer", "amount-due-desc": "amountDueDesc", "amount-due-asc": "amountDue", "rewards-pending-desc": "rewardsPendingDesc", "rewards-claimed-desc": "rewardsClaimedDesc" };

const FILTER_URL_KEYS = ["q", "package", "trainer", "due", "reward", "sort"] as const;
const CLIENT_URL_KEYS = [...FILTER_URL_KEYS, "page", "attention", "locationId"] as const;
const PACKAGE_FILTERS: readonly ClientPackageFilter[] = ["all", "active-package", "inactive-package"];

function clientFiltersFromUrl(params: URLSearchParams): OwnerClientFiltersValue {
  const trainerId = readPositiveInt(params.get("trainer"));
  return {
    search: (params.get("q") ?? "").slice(0, 100),
    packageFilter: PACKAGE_FILTERS.find((value) => value === params.get("package")) ?? defaultOwnerClientFilters.packageFilter,
    trainerFilter: trainerId ? String(trainerId) : defaultOwnerClientFilters.trainerFilter,
    amountDueOnly: params.get("due") === "1",
    pendingRewardOnly: params.get("reward") === "pending",
    // Restore only documented server sorts.
    sort: Object.hasOwn(CLIENT_SORTS, params.get("sort") ?? "") ? params.get("sort") as OwnerClientFiltersValue["sort"] : defaultOwnerClientFilters.sort,
  };
}

function clientFiltersToUrl(filters: OwnerClientFiltersValue, page: number) {
  return {
    q: filters.search.trim() || null,
    package: filters.packageFilter === defaultOwnerClientFilters.packageFilter ? null : filters.packageFilter,
    trainer: filters.trainerFilter === defaultOwnerClientFilters.trainerFilter ? null : filters.trainerFilter,
    due: filters.amountDueOnly ? "1" : null,
    reward: filters.pendingRewardOnly ? "pending" : null,
    sort: filters.sort === defaultOwnerClientFilters.sort ? null : filters.sort,
    page: page > 1 ? String(page) : null,
  };
}

export default function ClientsPage() {
  return <Suspense><ClientsContent /></Suspense>;
}

// The URL is authoritative on entry. Later topbar changes update that URL, so
// copied links and browser history keep the same scope as the dashboard tile.
function useClientListLocation(params: URLSearchParams) {
  const { selectedLocationId, setSelectedLocationValue } = useOwnerLocationFilter();
  const hasUrlScope = params.has("attention") || params.has("locationId");
  const urlLocationId = readPositiveInt(params.get("locationId"));
  useEffect(() => {
    if (hasUrlScope) setSelectedLocationValue(String(urlLocationId ?? OWNER_LOCATION_ALL));
  }, [hasUrlScope, urlLocationId, setSelectedLocationValue]);
  useEffect(() => {
    if (!hasUrlScope) return;
    function changeScope(value: string | null | undefined) {
      const locationId = parseOwnerLocationId(value);
      const next = new URLSearchParams(window.location.search);
      if (readPositiveInt(next.get("locationId")) === locationId) return;
      if (locationId) next.set("locationId", String(locationId));
      else next.delete("locationId");
      next.delete("page");
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${next.size ? `?${next}` : ""}`);
    }
    const onLocation = (event: Event) => changeScope((event as CustomEvent<{ value?: string }>).detail?.value);
    const onStorage = (event: StorageEvent) => { if (event.key === OWNER_LOCATION_STORAGE_KEY) changeScope(event.newValue); };
    window.addEventListener(OWNER_LOCATION_CHANGED_EVENT, onLocation);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(OWNER_LOCATION_CHANGED_EVENT, onLocation);
      window.removeEventListener("storage", onStorage);
    };
  }, [hasUrlScope]);
  return hasUrlScope ? urlLocationId : selectedLocationId;
}

function ClientsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const showInvitations = searchParams.get("invitations") === "true";
  const selectedLocationId = useClientListLocation(searchParams);
  const attention = readClientAttention(searchParams.get("attention"));
  const hasAttention = searchParams.has("attention");
  const invalidAttention = hasAttention && !attention;
  const filterUrlKey = JSON.stringify(FILTER_URL_KEYS.map(key => searchParams.get(key)));
  const [previousFilterUrl, setPreviousFilterUrl] = useState(filterUrlKey);
  const [storedFilters, setFilters] = useState<OwnerClientFiltersValue>(() => clientFiltersFromUrl(searchParams));
  const filters = previousFilterUrl === filterUrlKey ? storedFilters : clientFiltersFromUrl(searchParams);
  if (previousFilterUrl !== filterUrlKey) {
    setPreviousFilterUrl(filterUrlKey);
    setFilters(filters);
  }
  const { search, packageFilter, trainerFilter, amountDueOnly, pendingRewardOnly, sort } = filters;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const pageSource = JSON.stringify([filterUrlKey, searchParams.get("attention"), searchParams.get("page"), searchParams.get("locationId")]);
  const [pagination, setPagination] = useState(() => ({ page: readPositiveInt(searchParams.get("page")) ?? 1, locationId: selectedLocationId, source: pageSource }));
  if (pagination.source !== pageSource) {
    setPagination({ page: readPositiveInt(searchParams.get("page")) ?? 1, locationId: selectedLocationId, source: pageSource });
  }
  const page = pagination.source !== pageSource ? readPositiveInt(searchParams.get("page")) ?? 1 : pagination.locationId === selectedLocationId ? pagination.page : 1;
  const setPage = (next: number) => setPagination({ page: next, locationId: selectedLocationId, source: pageSource });
  useEffect(() => { let active = true; if (showInvitations) void Promise.resolve().then(() => { if (active) setIsModalOpen(true); }); return () => { active = false; }; }, [showInvitations]);
  const unsupportedSort = !Object.hasOwn(CLIENT_SORTS, sort);
  const invalidSearch = search.trim().length > 100;
  const query = useMemo<OwnerClientsQuery>(() => ({ page, pageSize: 25, isArchived: false, attention, search: search.trim() || undefined,
    trainerId: trainerFilter === "all" ? undefined : Number(trainerFilter), locationId: selectedLocationId,
    packageStatus: packageFilter === "active-package" ? "active" : packageFilter === "inactive-package" ? "none" : undefined,
    hasAmountDue: amountDueOnly ? true : undefined,
    hasPendingReward: pendingRewardOnly ? true : undefined,
    sort: CLIENT_SORTS[sort],
  }), [page, attention, search, trainerFilter, selectedLocationId, packageFilter, amountDueOnly, pendingRewardOnly, sort]);
  const load = useCallback((signal: AbortSignal) => getOwnerClients(query, signal), [query]);
  const list = useOwnerRead(JSON.stringify(query), load, "Nie udało się pobrać klientów.", 0, 250, !unsupportedSort && !invalidSearch && !invalidAttention);
  const lastPage = list.data?.totalPages;
  useEffect(() => {
    if (lastPage == null || lastPage <= 0 || page <= lastPage) return;
    let live = true;
    void Promise.resolve().then(() => { if (live) setPagination({ page: lastPage, locationId: selectedLocationId, source: pageSource }); });
    return () => { live = false; };
  }, [lastPage, page, selectedLocationId, pageSource]);
  const urlParams = { ...clientFiltersToUrl(filters, page), attention: searchParams.get("attention"), locationId: selectedLocationId ? String(selectedLocationId) : null };
  useListUrlSync(urlParams, CLIENT_URL_KEYS);
  useListScrollRestoration(listUrlKey("clients", urlParams), Boolean(list.data) && !list.loading);
  const readError = invalidAttention ? "Ten filtr klientów jest niedostępny. Usuń go i wybierz filtr z przeglądu studia." : unsupportedSort ? "To sortowanie nie jest jeszcze dostępne. Wybierz Najnowsi lub Alfabetycznie." : invalidSearch ? "Wpisz maksymalnie 100 znaków wyszukiwania." : list.error;
  const clients = list.data?.items ?? [];
  const filteredClients = clients;
  const hasLocalFilters = hasAttention || Boolean(search.trim()) || packageFilter !== "all" || trainerFilter !== "all" || amountDueOnly || pendingRewardOnly;
  const needsBaseTotals = hasLocalFilters && !hasAttention;
  const hasFilters = hasLocalFilters || selectedLocationId !== null;
  const isLoading = list.loading;
  const loadFailed = Boolean(readError);
  // Header counters describe the whole client base in the selected location; with filters they need one unfiltered count read.
  const totalsQuery = useMemo<OwnerClientsQuery>(() => ({ page: 1, pageSize: 1, isArchived: false, locationId: selectedLocationId }), [selectedLocationId]);
  const loadTotals = useCallback((signal: AbortSignal) => getOwnerClients(totalsQuery, signal), [totalsQuery]);
  const totals = useOwnerRead(`totals:${JSON.stringify(totalsQuery)}`, loadTotals, "Nie udało się pobrać liczby klientów.", 0, 250, needsBaseTotals && !unsupportedSort && !invalidSearch);
  const overview = needsBaseTotals ? totals.data : list.data;
  const allClientsCount = overview?.totalCount;
  const packageCount = overview?.summary?.withActivePackageCount;
  const activeClientsCount = typeof packageCount === "number" && Number.isSafeInteger(packageCount) && packageCount >= 0 ? packageCount : undefined;
  async function loadClients() { try { await Promise.all([list.reload(), needsBaseTotals ? totals.reload() : undefined]); } catch { /* Visible read error. */ } }
  function changeFilters(next: OwnerClientFiltersValue) { setFilters(next); setPage(1); }
  function removeAttention() {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("attention");
    params.delete("page");
    setPage(1);
    router.replace(`/owner/clients${params.size ? `?${params}` : ""}`, { scroll: false });
  }
  function clearFilters() {
    changeFilters(defaultOwnerClientFilters);
    if (hasAttention) {
      const params = new URLSearchParams(selectedLocationId ? { locationId: String(selectedLocationId) } : {});
      router.replace(`/owner/clients${params.size ? `?${params}` : ""}`, { scroll: false });
    }
  }

  function renderList() {
    if (isLoading && clients.length === 0) {
      return <ListState variant="loading" label="Ładowanie klientów..." />;
    }

    if (loadFailed && clients.length === 0) {
      return (
        <ListState
          variant="error"
          icon={<UsersRound size={28} />}
          title="Nie udało się wczytać klientów"
          message="Sprawdź połączenie i spróbuj ponownie."
          action={
            <Button variant="secondary" size="sm" onClick={() => void loadClients()} disabled={isLoading}>
              Spróbuj ponownie
            </Button>
          }
        />
      );
    }

    if (clients.length === 0 && (list.data?.totalCount ?? 0) > 0) {
      return <ListState variant="empty" title="Brak klientów na tej stronie" message="Lista klientów zmieniła się. Wróć na pierwszą stronę." action={<Button variant="secondary" size="sm" onClick={() => setPage(1)}>Przejdź na pierwszą stronę</Button>} />;
    }

    if (clients.length === 0 && !hasFilters) {
      return (
        <ListState
          variant="empty"
          icon={<UsersRound size={28} />}
          title="Brak klientów"
          message="Dodaj pierwszego klienta lub wyślij mu zaproszenie do panelu."
          action={
            <Button size="sm" icon={<UserPlus size={15} />} onClick={() => setIsModalOpen(true)}>
              Dodaj klienta
            </Button>
          }
        />
      );
    }

    if (filteredClients.length === 0 && !hasAttention && pendingRewardOnly && !amountDueOnly && !search.trim() && packageFilter === "all" && trainerFilter === "all") {
      return (
        <ListState
          variant="empty"
          icon={<Gift size={28} />}
          title="Wszystkie nagrody są wydane"
          message={selectedLocationId !== null ? "Żaden klient w tej lokalizacji nie czeka na nagrodę." : "Żaden klient nie czeka na nagrodę."}
          action={
            <Button variant="secondary" size="sm" onClick={() => changeFilters({ ...filters, pendingRewardOnly: false })}>
              Pokaż wszystkich klientów
            </Button>
          }
        />
      );
    }

    if (filteredClients.length === 0 && !hasAttention && amountDueOnly && !pendingRewardOnly && !search.trim() && packageFilter === "all" && trainerFilter === "all") {
      return (
        <ListState
          variant="empty"
          icon={<SearchX size={28} />}
          title="Nikt nie ma nic do zapłaty"
          message={selectedLocationId !== null ? "Wszyscy klienci w tej lokalizacji mają opłacone pakiety." : "Wszyscy klienci mają opłacone pakiety."}
          action={
            <Button variant="secondary" size="sm" onClick={() => changeFilters({ ...filters, amountDueOnly: false })}>
              Pokaż wszystkich klientów
            </Button>
          }
        />
      );
    }

    if (filteredClients.length === 0) {
      return (
        <ListState
          variant="empty"
          icon={<SearchX size={28} />}
          title="Brak klientów spełniających wybrane kryteria"
          message={selectedLocationId !== null ? "Zmień lokalizację lub pozostałe filtry, aby zobaczyć więcej wyników." : "Zmień lub wyczyść filtry, aby zobaczyć więcej wyników."}
          action={hasLocalFilters ? (
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Wyczyść filtry
            </Button>
          ) : undefined}
        />
      );
    }

    return (
      <ClientList amountLabel="Do zapłaty">
        {filteredClients.map((client) => (
          <ClientListRow key={client.id} client={client} detailsHref={`/owner/clients/${client.id}`} amountLabel="Do zapłaty" amount={clientAmountDue(client)} />
        ))}
      </ClientList>
    );
  }

  const countsReady = list.data !== undefined && !loadFailed;
  const overviewReady = needsBaseTotals ? totals.data !== undefined : countsReady;
  const overviewPending = needsBaseTotals ? totals.loading : !countsReady;

  return (
    <>
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 pb-10">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[560px]">
            <p className="text-label text-primary-light">Baza klientów</p>
            <h1 className="mt-2 font-display text-[1.75rem] md:text-[2.25rem] font-semibold leading-[0.95] tracking-tight">
              Klienci
            </h1>
            <p className="mt-3 text-sm leading-6 text-on-surface-variant">
              Zarządzaj bazą klientów, trenerami i aktywnymi pakietami.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
            <div className="flex gap-3">
              <div className="flex flex-1 items-center gap-2 rounded-[var(--radius-lg)] bg-surface-container px-4 py-3 sm:flex-none">
                <p className="text-2xl font-semibold leading-none">
                  {overviewReady ? allClientsCount : overviewPending ? "–" : "—"}
                </p>
                <p className="text-sm text-on-surface-variant">{hasAttention ? "spełnia kryteria" : "łącznie"}</p>
              </div>
              {!hasAttention ? <div className="flex flex-1 items-center gap-2 rounded-[var(--radius-lg)] bg-surface-container px-4 py-3 sm:flex-none">
                <p className="text-2xl font-semibold leading-none text-tertiary-light">
                  {overviewReady ? activeClientsCount ?? "—" : overviewPending ? "–" : "—"}
                </p>
                <p className="text-sm text-on-surface-variant">z aktywnym pakietem</p>
              </div> : null}
            </div>

            <div className="flex gap-3">
              <Link
                href="/owner/clients/archived"
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-[var(--radius-lg)] bg-surface-container-low px-5 text-sm font-semibold text-on-surface transition hover:bg-surface-container-high sm:flex-none"
              >
                <Archive size={16} />
                Archiwum
              </Link>
              <Button
                variant="primary"
                icon={<UserPlus size={16} />}
                className="flex-1 sm:flex-none"
                onClick={() => setIsModalOpen(true)}
              >
                Dodaj klienta
              </Button>
            </div>
          </div>
        </div>

        <OwnerClientFilters value={filters} locationId={selectedLocationId} onChange={changeFilters} />
        {hasAttention ? <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={removeAttention} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary/10 px-4 py-2 text-sm font-semibold text-primary-light" aria-label={`Usuń filtr: ${attention ? clientAttentionLabels[attention] : "Nieznany filtr"}`}>
            {attention ? clientAttentionLabels[attention] : "Nieznany filtr"}<X size={15} aria-hidden="true" />
          </button>
          {attention === "oneRemainingSession" || attention === "expiredPackage" ? <p className="text-sm text-on-surface-variant">{selectedLocationId ? "Liczy się lokalizacja pakietu. Klient może być przypisany do innej lokalizacji." : "Pakiety ze wszystkich lokalizacji."}</p> : null}
        </div> : null}
        <OwnerReadState loading={false} error={readError} retry={list.retry} label="Ładowanie klientów..." />
        {!hasAttention && overviewReady && activeClientsCount === undefined ? <p role="status" className="text-sm text-on-surface-muted">Podsumowanie klientów z aktywnym pakietem jest chwilowo niedostępne.</p> : null}

        <ListSection
          title="Lista klientów"
          description="Trener, pakiet, kwota do zapłaty, status i nagrody klienta w jednym wierszu."
          meta={countsReady ? hasLocalFilters && !hasAttention ? clientResultsLabel(list.data?.totalCount ?? 0, allClientsCount) : pluralizeClients(list.data?.totalCount ?? 0) : null}
        >
          {!readError || list.data ? renderList() : null}
          {list.data && list.data.totalPages > 1 && !isLoading && !readError ? <PaymentPagination page={list.data.page} pageSize={list.data.pageSize} totalItems={list.data.totalCount} totalPages={list.data.totalPages} onPageChange={setPage} itemLabel="klientów" ariaLabel="Strony klientów" /> : null}
        </ListSection>
      </div>

      <AddClientModal
        open={isModalOpen}
        initialMode={showInvitations ? "invitation" : "record"}
        onClose={() => {
          setIsModalOpen(false);
          if (showInvitations) {
            const params = new URLSearchParams(searchParams.toString());
            params.delete("invitations");
            router.replace(`/owner/clients${params.size ? `?${params}` : ""}`, { scroll: false });
          }
        }}
        onCreated={loadClients}
      />
    </>
  );
}
