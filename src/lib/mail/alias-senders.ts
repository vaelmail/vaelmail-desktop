import type { AliasSenders } from "./types";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

export const sendersOf = (list: AliasSenders[] | undefined, address: string) =>
  list?.find((entry) => entry.address === address.trim().toLowerCase()) ?? null;

export const sameSite = (domain: string, site: string) =>
  domain === site || domain.endsWith("." + site);

export function aliasSummary(entry: AliasSenders | null): string {
  if (!entry?.senders.length)
    return entry?.people
      ? "Only personal mail so far, from services like Gmail."
      : "Nobody has written here yet.";
  const [first, ...others] = entry.senders;
  if (!first) return "Nobody has written here yet.";
  if (!others.length) return `Only ${first.domain} writes here.`;
  const newest = others[others.length - 1]!;
  return others.length === 1
    ? `${first.domain} wrote first. Since ${day(newest.since)}, ${newest.domain} writes here too.`
    : `${first.domain} wrote first. ${others.length} others write here too, the newest is ${newest.domain}.`;
}

export function secondSender(entry: AliasSenders | null, fromDomain: string): string | null {
  if (!entry || entry.senders.length < 2) return null;
  const [first, ...others] = entry.senders;
  if (!first) return null;
  const other = others.find((sender) => sameSite(fromDomain.toLowerCase(), sender.domain));
  return other
    ? `${first.domain} was the first to write to ${entry.address}. This mail is from ${other.domain}.`
    : null;
}
