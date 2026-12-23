import { leadStatusLabels, type LeadStatus } from "@/app/lib/owner/leads";

const tones: Record<LeadStatus, string> = {
  New: "bg-warning-container/30 text-warning-light",
  Scheduled: "bg-info/10 text-info-light",
  Converted: "bg-tertiary-container/30 text-tertiary-light",
  Rejected: "bg-surface-container text-on-surface-muted",
};

export default function LeadStatusBadge({ status }: { status: LeadStatus }) {
  return <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tones[status] ?? tones.Rejected}`}>
    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
    {leadStatusLabels[status] ?? "Etap kontaktu niedostępny"}
  </span>;
}
