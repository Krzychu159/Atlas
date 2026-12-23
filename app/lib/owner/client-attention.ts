export const clientAttentionLabels = {
  withoutTraining30Days: "Bez treningu od 30 dni",
  oneRemainingSession: "Ostatni trening w pakiecie",
  expiredPackage: "Pakiet po terminie",
} as const;

export type ClientAttention = keyof typeof clientAttentionLabels;

export function readClientAttention(value: string | null): ClientAttention | undefined {
  return value !== null && Object.hasOwn(clientAttentionLabels, value) ? value as ClientAttention : undefined;
}

// A new link deliberately carries no previous list filters or page.
export function clientAttentionHref(attention: ClientAttention, locationId?: number | null) {
  const params = new URLSearchParams({ attention });
  if (locationId) params.set("locationId", String(locationId));
  return `/owner/clients?${params}`;
}
