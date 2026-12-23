import settings from "../../config/association.json";

/**
 * Legal details shown in the privacy policy, read from
 * config/association.json. To be completed before going online:
 * an empty value is shown as missing and the page says "draft".
 *
 * - name: official name of the association
 * - address: registered address
 * - representative: person responsible for the data (usually the president)
 * - contact: email address for personal data requests
 * - host: company name, address and country where the data is stored
 */
export const ASSOCIATION_KEYS = ["name", "address", "representative", "contact", "host"] as const;
export type AssociationKey = (typeof ASSOCIATION_KEYS)[number];

export function readAssociation(raw: Record<string, unknown>): Record<AssociationKey, string | null> {
  return Object.fromEntries(
    ASSOCIATION_KEYS.map((key) => {
      const value = raw[key];
      return [key, typeof value === "string" && value.trim() ? value.trim() : null];
    }),
  ) as Record<AssociationKey, string | null>;
}

export const association = readAssociation(settings);
