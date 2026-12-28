import { CircleCheck, Clock3 } from "lucide-react";
import type { PaymentCurrencyTotal } from "@/app/lib/owner/billing";

export function PaymentTotalsFooter({ totals }: { totals: PaymentCurrencyTotal[] }) {
  if (!totals?.length) return null;

  return (
    <div
      role="status"
      aria-label="Podsumowanie wpłat"
      aria-atomic="true"
      className="bg-linear-to-br from-primary/8 via-surface-container to-surface-container px-4 py-5 md:px-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
          Podsumowanie wpłat
        </p>
        <p className="text-xs leading-5 text-on-surface-muted">
          Wszystkie wpłaty spełniające wybrane filtry, ze wszystkich stron.
        </p>
      </div>

      <div className="space-y-5">
        {totals.map((total) => (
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
        ))}
      </div>
    </div>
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
