import type { TFunction } from "i18next";
import type { Domain } from "../../shared/contracts";

export const defaultDomain: Domain = { id: "general", name: "General" };

// Match the original database names so an administrator's rename takes precedence.
const seededNames = new Map([
  [defaultDomain.id, defaultDomain.name],
  ["medical", "Medical"],
  ["finance", "Finance"],
  ["education", "Education"],
  ["legal", "Legal"],
  ["it", "IT"],
  ["commerce", "E-commerce"],
]);

export function domainName({ id, name }: Domain, t: TFunction): string {
  return seededNames.get(id) === name ? t(`domains.${id}`, { defaultValue: name }) : name;
}
