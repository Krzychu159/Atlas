import { Mail, Phone } from "lucide-react";
import { leadName, leadPhoneHref } from "@/app/lib/lead-forms";
import type { SessionLead } from "@/app/lib/owner/leads";

export default function LeadContactLinks({ lead, compact = false }: { lead: SessionLead; compact?: boolean }) {
  return <div className={`flex flex-wrap gap-x-5 gap-y-2 ${compact ? "text-xs" : "text-sm"}`}>
    <a href={leadPhoneHref(lead)} aria-label={`Zadzwoń: ${leadName(lead)}, ${lead.phoneNumber}`} className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary-light"><Phone size={16} aria-hidden="true" />{lead.phoneNumber}</a>
    {lead.email ? <a href={`mailto:${lead.email}`} className="inline-flex min-h-11 min-w-0 items-center gap-2 text-on-surface-variant"><Mail size={16} className="shrink-0" aria-hidden="true" /><span className="break-all">{lead.email}</span></a> : null}
  </div>;
}
