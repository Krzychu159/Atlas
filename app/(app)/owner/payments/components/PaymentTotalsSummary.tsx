"use client";

import { useId } from "react";
import { ChevronDown, CircleCheck, Clock3, Sigma, X } from "lucide-react";
import type { PaymentCurrencyTotal } from "@/app/lib/owner/billing";

type PaymentTotalsSummaryProps = {
  totals?: PaymentCurrencyTotal[];
  loading: boolean;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
};

export function PaymentTotalsSummary({ totals, loading, expanded, onExpandedChange }: PaymentTotalsSummaryProps) {
  const contentId = useId();
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="overflow-hidden rounded-[var(--radius-xl)] bg-linear-to-br from-primary/8 via-surface-container to-surface-container shadow-soft"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-5 md:py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-primary/10 text-primary-light">
            <Sigma size={18} />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="text-sm font-semibold text-on-surface">Podsumowanie wpłat</h2>
            {expanded ? (
              <p className="mt-1 text-xs leading-5 text-on-surface-muted">
                Wszystkie wpłaty spełniające wybrane filtry, ze wszystkich stron.
              </p>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          aria-label={expanded ? "Schowaj podsumowanie wpłat" : "Pokaż podsumowanie wpłat"}
          title={expanded ? "Schowaj podsumowanie" : "Pokaż podsumowanie"}
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => onExpandedChange(!expanded)}
          className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-surface-container-high/70 text-sm font-semibold text-on-surface-variant transition hover:bg-surface-bright hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-light ${expanded ? "w-11" : "px-3"}`}
        >
          {expanded ? <X size={18} aria-hidden="true" /> : <><ChevronDown size={16} aria-hidden="true" /><span>Pokaż</span><span className="hidden sm:inline">podsumowanie</span></>}
        </button>
      </div>

      <div
        id={contentId}
        aria-hidden={!expanded}
        inert={!expanded}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="overflow-hidden">
          <div role="status" aria-live={expanded ? "polite" : "off"} aria-atomic="true" aria-busy={loading} className="space-y-5 px-4 pb-5 pt-1 md:px-5">
            {loading ? (
              <div>
                <span className="sr-only">Ładowanie podsumowania wpłat…</span>
                <div aria-hidden="true" className="flex animate-pulse flex-col gap-3 motion-reduce:animate-none sm:flex-row sm:items-end sm:justify-between">
                  <div className="space-y-2"><div className="h-3 w-36 rounded bg-surface-container-high" /><div className="h-8 w-56 max-w-full rounded bg-surface-container-high" /></div>
                  <div className="h-3 w-44 rounded bg-surface-container-high" />
                </div>
              </div>
            ) : totals?.length ? totals.map((total) => (
              <div key={total.currency} className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
                <div className="min-w-0">
                  <p className="mb-1.5 flex items-center gap-1.5 text-xs text-tertiary-light">
                    <CircleCheck size={14} aria-hidden="true" />
                    Potwierdzone wpłaty
                  </p>
                  <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 tabular-nums">
                    <span className="text-sm text-on-surface-variant">Suma:</span>
                    <strong className="font-display text-2xl font-semibold tracking-tight text-on-surface md:text-[1.75rem]">
                      {formatMoney(total.confirmedAmount, total.currency)}
                    </strong>
                    <span className="text-xs text-on-surface-variant">
                      ({formatPaymentCount(total.confirmedCount)})
                    </span>
                  </p>
                </div>

                {total.pendingCount > 0 || total.excludedCount > 0 ? (
                  <div className="flex flex-col gap-1.5 text-xs leading-5 text-on-surface-variant lg:items-end">
                    {total.pendingCount > 0 ? (
                      <p className="flex flex-wrap items-center gap-x-1.5 tabular-nums">
                        <Clock3 size={13} aria-hidden="true" className="text-warning-light" />
                        <span>Oczekujące:</span>
                        <span className="font-semibold text-warning-light">
                          {formatMoney(total.pendingAmount, total.currency)}
                        </span>
                        <span className="text-on-surface-muted">({total.pendingCount.toLocaleString("pl-PL")})</span>
                      </p>
                    ) : null}
                    {total.excludedCount > 0 ? (
                      <p className="flex flex-wrap gap-x-1.5 tabular-nums">
                        <span>Odrzucone, anulowane i cofnięte:</span>
                        <span className="font-semibold">{formatMoney(total.excludedAmount, total.currency)}</span>
                        <span className="text-on-surface-muted">({total.excludedCount.toLocaleString("pl-PL")})</span>
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )) : <p className="text-sm text-on-surface-muted">Podsumowanie wpłat jest chwilowo niedostępne.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

function formatMoney(amount: number, currency: string) {
  return amount.toLocaleString("pl-PL", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatPaymentCount(count: number) {
  const label = count === 1 ? "wpłata" : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? "wpłaty" : "wpłat";
  return `${count.toLocaleString("pl-PL")} ${label}`;
}
