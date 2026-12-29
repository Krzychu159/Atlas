"use client";

import { cloneElement, type ReactElement, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/app/components/current-user-provider";
import ClientCoachingWorkspace, { type CoachingSection } from "./ClientCoachingWorkspace";
import type { CoachingRole } from "./demo-data";

export default function ClientProfileCoachingDemo({ clientId, clientName, role, readOnly, children, hero }: {
  clientId: number; clientName: string; role: CoachingRole; readOnly?: boolean;
  children: ReactNode; hero: ReactElement<{ profileNavigation?: ReactNode }>;
}) {
  const { user } = useCurrentUser();
  const query = useSearchParams().get("section");
  const section: CoachingSection = query === "profile" || query === "info" || query === "measurements" ? query : "training";
  const storageKey = `atlas:coaching-demo:v1:org-${user?.organizationId ?? "unknown"}:client-${clientId}`;
  return <ClientCoachingWorkspace key={storageKey} storageKey={storageKey} role={role} readOnly={readOnly}
    profileHref={`/${role}/clients/${clientId}`} initialSection={readOnly ? "profile" : section}
    clientName={clientName} renderHeader={navigation => cloneElement(hero, { profileNavigation: navigation })}>
    {children}
  </ClientCoachingWorkspace>;
}
