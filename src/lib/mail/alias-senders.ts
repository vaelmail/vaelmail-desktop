import type { AliasSenders } from "./types";

export const sendersOf = (list: AliasSenders[] | undefined, address: string) =>
  list?.find((entry) => entry.address === address.trim().toLowerCase()) ?? null;

export const sameSite = (domain: string, site: string) =>
  domain === site || domain.endsWith("." + site);

export function secondSender(entry: AliasSenders | null, fromDomain: string): string | null {
  if (!entry || entry.senders.length < 2) return null;
  const [first, ...others] = entry.senders;
  if (!first) return null;
  const other = others.find((sender) => sameSite(fromDomain.toLowerCase(), sender.domain));
  return other
    ? `${first.domain} was the first to write to ${entry.address}. This mail is from ${other.domain}.`
    : null;
}
