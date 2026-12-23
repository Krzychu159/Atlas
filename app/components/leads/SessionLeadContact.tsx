import Link from "next/link";
import { leadName } from "@/app/lib/lead-forms";
import type { SessionLead } from "@/app/lib/owner/leads";
import LeadContactLinks from "./LeadContactLinks";

export default function SessionLeadContact({ lead, trainerAccess = false }: { lead?: SessionLead | null; trainerAccess?: boolean }) {
  // A leadId alone never authorizes reading contact details: another trainer may
  // see the calendar slot while its lead object is intentionally null.
  if (!lead) return null;
  const base = trainerAccess ? "/trainer" : "/owner";
  return <section aria-label="Lead na konsultacji" className="mt-4 rounded-[var(--radius-lg)] border border-primary/20 bg-surface-container-low p-4">
    <p className="text-xs font-semibold text-on-surface-muted">Lead na konsultacji</p><h3 className="mt-1 text-lg font-semibold">{leadName(lead)}</h3>
    <LeadContactLinks lead={lead} />
    <div className="mt-2 flex flex-wrap gap-3">
      <Link href={`${base}/leads/${lead.id}`} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-light">Szczegóły leada</Link>
      {lead.clientId ? <Link href={`${base}/clients/${lead.clientId}`} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-light">Zobacz klienta</Link> : lead.status !== "Converted" ? <Link href={`${base}/leads/${lead.id}?action=client`} prefetch={false} className="inline-flex min-h-11 items-center rounded-lg bg-primary/10 px-4 text-sm font-semibold text-primary-light">Zrób klientem</Link> : null}
    </div>
  </section>;
}
