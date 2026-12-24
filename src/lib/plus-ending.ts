export const graceDays = 30;
const day = 86_400_000;

export type PlusPhase =
  | { phase: "free" }
  | { phase: "plus"; until: Date; daysLeft: number }
  | { phase: "grace"; ended: Date; until: Date; daysLeft: number };

export function plusPhase(plusExpiresAt: string | null, now = Date.now()): PlusPhase {
  const end = plusExpiresAt ? Date.parse(plusExpiresAt) : NaN;
  if (!Number.isFinite(end)) return { phase: "free" };
  const left = (value: number) => Math.max(1, Math.ceil((value - now) / day));
  if (now < end) return { phase: "plus", until: new Date(end), daysLeft: left(end) };
  const grace = end + graceDays * day;
  if (now < grace)
    return { phase: "grace", ended: new Date(end), until: new Date(grace), daysLeft: left(grace) };
  return { phase: "free" };
}

export const plusEndingRules = [
  "Sending stops the day Plus ends. Mail still arrives.",
  "You then have 30 days to renew. Nothing is removed in that time.",
  "After that you keep 50 MB, 3 named addresses and 50 random ones.",
  "Extra addresses and your own domains stop working for good.",
];
