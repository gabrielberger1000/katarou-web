import type { AdminMember } from "../lib/admin";

/** A date and time in the reader's locale. */
export function formatWhen(iso: string | null, locale: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
}

/** @handle if the account still has a profile, else the start of its id. */
export function whoLabel(id: string, people: Map<string, AdminMember>): string {
  const m = people.get(id);
  return m ? `@${m.handle}` : id.slice(0, 8);
}
