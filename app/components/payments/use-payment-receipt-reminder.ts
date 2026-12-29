"use client";

import { useEffect, useRef, useState } from "react";
import { showAppSuccess } from "@/app/components/ui/app-toast";
import { getErrorMessage } from "@/app/lib/backend";
import type { ClientPayment } from "@/app/lib/owner/billing";
import { needsPaymentReceipt } from "@/app/lib/payments/receipts";

type ReceiptReminderOptions = {
  issueReceipt: (paymentId: number) => Promise<ClientPayment>;
  onIssued: (payment: ClientPayment) => void;
  errorMessage?: (error: unknown, fallback: string) => string;
};

export function usePaymentReceiptReminder({ issueReceipt, onIssued, errorMessage = getErrorMessage }: ReceiptReminderOptions) {
  const [payment, setPayment] = useState<ClientPayment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const currentPayment = useRef<ClientPayment | null>(null);
  const locked = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function open(next: ClientPayment | null | undefined) {
    if (!mounted.current || locked.current || !next || !needsPaymentReceipt(next)) return;
    currentPayment.current = next;
    setPayment(next);
    setError(null);
  }

  function close() {
    if (locked.current) return;
    currentPayment.current = null;
    setPayment(null);
    setError(null);
  }

  async function confirm() {
    const target = currentPayment.current;
    if (!mounted.current || !target || locked.current) return;
    locked.current = true;
    setProcessing(true);
    setError(null);
    let updated: ClientPayment;
    try {
      updated = await issueReceipt(target.id);
    } catch (failure) {
      if (mounted.current) setError(errorMessage(failure, "Nie udało się oznaczyć paragonu."));
      return;
    } finally {
      locked.current = false;
      if (mounted.current) setProcessing(false);
    }
    if (!mounted.current) return;
    close();
    showAppSuccess("Paragon został oznaczony jako wystawiony.");
    onIssued(updated);
  }

  return { payment, error, processing, open, close, confirm };
}
