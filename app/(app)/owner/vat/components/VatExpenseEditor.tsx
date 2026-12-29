"use client";

import { useCallback } from "react";
import { Button } from "@/app/components/ui/button";
import { ModalHeader, ModalOverlay } from "@/app/components/ui/modal";
import { getExpense, getExpenseCategories, getExpensePaymentStatuses, getExpenseRecurrenceEditScopes } from "@/app/lib/owner/expenses";
import { getPaymentConfiguration } from "@/app/lib/owner/payment-configuration";
import { getLocations } from "@/app/lib/owner/locations";
import { fallbackCategories, fallbackPaymentStatuses, fallbackRecurrenceEditScopes, normalizeDictionary } from "../../expenses/expense-config";
import ExpenseFormModal from "../../expenses/components/ExpenseFormModal";
import { useOwnerRead } from "../../components/use-owner-read";

export function VatExpenseEditor({ expenseId, onClose, onSaved }: { expenseId: number; onClose: () => void; onSaved: () => void }) {
  const load = useCallback(async (signal: AbortSignal) => {
    const [expense, configuration, locations, categories, statuses, scopes] = await Promise.all([
      getExpense(expenseId, signal), getPaymentConfiguration(signal), getLocations(signal), getExpenseCategories(), getExpensePaymentStatuses(), getExpenseRecurrenceEditScopes(),
    ]);
    return { expense, legalEntities: configuration.legalEntities.map(item => ({ id: item.id, name: item.name })), locations,
      categories: normalizeDictionary(categories, fallbackCategories), paymentStatuses: normalizeDictionary(statuses, fallbackPaymentStatuses), recurrenceEditScopes: normalizeDictionary(scopes, fallbackRecurrenceEditScopes) };
  }, [expenseId]);
  const read = useOwnerRead(`vat-expense:${expenseId}`, load, "Nie udało się pobrać wydatku. Spróbuj ponownie.");
  if (read.data) return <ExpenseFormModal open {...read.data} onClose={onClose} onSaved={onSaved} />;
  return <ModalOverlay onClose={onClose}><section className="relative z-10 w-full max-w-[600px] rounded-[var(--radius-xl)] bg-surface-container p-5"><ModalHeader title="Wydatek" onClose={onClose} />{read.error ? <div role="alert" className="mt-5"><p className="text-sm text-error-light">{read.error}</p><Button type="button" variant="secondary" onClick={read.retry} className="mt-4">Spróbuj ponownie</Button></div> : <p role="status" className="mt-5 text-sm text-on-surface-muted">Pobieranie wydatku…</p>}</section></ModalOverlay>;
}
