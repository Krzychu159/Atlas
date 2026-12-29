"use client";

import { useCallback, useEffect, useState } from "react";
import { getOwnerSessionPage, getSession } from "@/app/lib/owner/sessions";
import { getTrainerPortalSession, getTrainerPortalSessions } from "@/app/lib/trainer/portal";
import { getTrainerRecentSessions } from "@/app/lib/trainer/optimized";
import { type CoachingRole, type CoachingVisit } from "./demo-data";

export type CoachingSession = {
  id: number; startAt: string; endAt: string; trainerFullName: string | null;
  locationName: string | null; status: string | null;
  participants: { clientId: number; clientFullName: string | null; attendanceStatus: string | null }[] | null;
};
export function sessionVisits(session: CoachingSession): CoachingVisit[] {
  return (session.participants ?? []).map(participant => ({
    sessionId: session.id, clientId: participant.clientId, clientName: participant.clientFullName ?? "Klient",
    startAt: session.startAt, endAt: session.endAt, trainer: session.trainerFullName ?? "Prowadzący",
    location: session.locationName ?? "", status: session.status ?? "", attendanceStatus: participant.attendanceStatus,
    mode: (session.participants?.length ?? 0) > 1 ? "W małej grupie" : "Z trenerem",
  }));
}
export function coachingStorageKey(organization: string, clientId: number) { return `atlas:coaching-demo:v1:${organization}:client-${clientId}`; }

export function useClientCoachingVisits(clientId: number, clientName: string, role: CoachingRole, requestedId?: number) {
  const [visits, setVisits] = useState<CoachingVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError(false);
      try {
        const from = new Date(); from.setDate(from.getDate() - 180);
        const to = new Date(); to.setDate(to.getDate() + 180);
        let next: CoachingVisit[] = [];
        if (role === "owner") {
          const query = { clientId, from: from.toISOString(), to: to.toISOString(), pageSize: 100, order: "asc" as const };
          const first = await getOwnerSessionPage({ ...query, page: 1 }, controller.signal);
          const pages = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) => getOwnerSessionPage({ ...query, page: index + 2 }, controller.signal)));
          next = [first, ...pages].flatMap(page => page.items ?? []).flatMap(sessionVisits).filter(visit => visit.clientId === clientId);
        } else {
          const [calendar, recent] = await Promise.all([getTrainerPortalSessions(controller.signal, { from: from.toISOString(), to: to.toISOString() }), getTrainerRecentSessions(clientId, controller.signal)]);
          const known = new Map((recent.items ?? []).map(item => [item.sessionId, item]));
          next = (recent.items ?? []).map(item => ({ sessionId: item.sessionId, clientId, clientName, startAt: item.startAt, endAt: item.endAt, trainer: item.trainerName ?? "Prowadzący", location: item.locationName ?? "", status: item.status ?? "", attendanceStatus: item.attendanceStatus, mode: "Z trenerem" }));
          for (const session of calendar) {
            const participant = session.participants?.find(item => item.clientId === clientId);
            if (participant || known.has(session.sessionId)) next.push({ sessionId: session.sessionId, clientId, clientName, startAt: session.startAt, endAt: session.endAt, trainer: session.trainerFullName ?? "Prowadzący", location: session.locationName ?? "", status: session.status ?? "", attendanceStatus: participant?.attendanceStatus ?? known.get(session.sessionId)?.attendanceStatus, mode: (session.participants?.length ?? 0) > 1 ? "W małej grupie" : "Z trenerem" });
          }
        }
        if (requestedId && !next.some(visit => visit.sessionId === requestedId)) {
          const requested = role === "owner" ? await getSession(requestedId, controller.signal) : await getTrainerPortalSession(requestedId, controller.signal);
          next.push(...sessionVisits(requested).filter(visit => visit.clientId === clientId));
        }
        if (!controller.signal.aborted) setVisits([...new Map(next.map(visit => [visit.sessionId, visit])).values()].sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt)));
      } catch { if (!controller.signal.aborted) setError(true); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [clientId, clientName, role, requestedId, revision]);
  return { visits, loading, error, retry };
}
