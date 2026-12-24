import type { Alias } from "./types";

export const closingChoices = [
  { value: "", label: "Stays open" },
  { value: "hour", label: "Closes in an hour" },
  { value: "day", label: "Closes in a day" },
  { value: "week", label: "Closes in a week" },
] as const;
const lengths: Record<string, number> = { hour: 3_600_000, day: 86_400_000, week: 604_800_000 };

export const closingTime = (choice: string, now = Date.now()) =>
  lengths[choice] ? new Date(now + lengths[choice]).toISOString() : null;

export function closingText(
  alias: Pick<Alias, "enabled" | "closesAt">,
  now = Date.now(),
): string | null {
  if (!alias.closesAt) return null;
  const at = new Date(alias.closesAt);
  const when = at.toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return at.getTime() > now && alias.enabled ? "Closes " + when : "Closed " + when;
}
