"use client";

import { cloneElement, type ReactElement, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/app/components/current-user-provider";
import ClientCoachingWorkspace, { type CoachingSection } from "./ClientCoachingWorkspace";
import type { CoachingRole } from "./demo-data";
import { coachingStorageKey } from "./coaching-visits";

export default function ClientProfileCoachingDemo({ clientId, clientName, role, readOnly, children, hero }: {
  clientId: number; clientName: string; role: CoachingRole; readOnly?: boolean;
  children: ReactNode; hero: ReactElement<{ profileNavigation?: ReactNode }>;
}) {
  const { user } = useCurrentUser();
  const search = useSearchParams();
  const query = search.get("section");
  const visitId = Number(search.get("visit")) || undefined;
  const section: CoachingSection = query === "profile" || query === "info" || query === "measurements" ? query : "training";
  const organization = user?.organizationId ? `org-${user.organizationId}` : `account-${user?.id}`;
  const storageKey = coachingStorageKey(organization, clientId);
  return <ClientCoachingWorkspace key={storageKey} storageKey={storageKey} role={role} readOnly={readOnly}
    profileHref={`/${role}/clients/${clientId}`} initialSection={readOnly ? "profile" : section}
    clientId={clientId} clientName={clientName} author={user?.fullName || "Trener"} organization={organization} initialVisitId={visitId} renderHeader={navigation => cloneElement(hero, { profileNavigation: navigation })}>
    {children}
  </ClientCoachingWorkspace>;
}
