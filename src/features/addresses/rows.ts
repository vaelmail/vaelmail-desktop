import { sendersOf } from "@/lib/mail/alias-senders";
import type { Alias, AliasSenders, Domain, ServicesWorkspace } from "@/lib/mail/types";

export type ServiceRow = ServicesWorkspace["services"][number];

export type AddressRow = {
  id: string;
  kind: "main" | "alias" | "domain" | "service";
  address: string;
  note: string;
  alias?: Alias;
  services: ServiceRow[];
  who: string;
  stranger: string;
  messages: number | null;
  last: string | null;
  state: "On" | "Paused" | "Muted";
};

export type SortKey = "address" | "who" | "messages" | "last" | "state";
export type Sorting = { key: SortKey; down: boolean };

const names = (list: string[]) =>
  list.length > 2 ? `${list[0]}, ${list[1]} and ${list.length - 2} more` : list.join(", ");

const total = (services: ServiceRow[]) =>
  services.length ? services.reduce((sum, service) => sum + service.messageCount, 0) : null;

const newest = (dates: (string | null | undefined)[]) =>
  dates
    .filter((date): date is string => !!date)
    .sort()
    .at(-1) ?? null;

export function addressRows(
  main: string,
  aliases: Alias[],
  services: ServiceRow[],
  senders: AliasSenders[] | undefined,
  domains: Domain[] = [],
): AddressRow[] {
  const known = new Set(aliases.map((alias) => alias.id));
  const own = aliases.map((alias): AddressRow => {
    const linked = services.filter((service) => service.aliasIds.includes(alias.id));
    const seen = sendersOf(senders, alias.address);
    const sites = seen?.senders.map((sender) => sender.domain) ?? [];
    const covered = (domain: string) =>
      linked.some((service) =>
        service.senderDomains.some((site) => domain === site || domain.endsWith("." + site)),
      );
    const extra = sites.filter((domain) => !covered(domain));
    const who = [...linked.map((service) => service.name), ...extra];
    return {
      id: alias.id,
      kind: "alias",
      address: alias.address,
      note: alias.description,
      alias,
      services: linked,
      who: names(who) || (seen?.people ? "People" : "Nobody yet"),
      stranger: sites.length > 1 ? (sites.at(-1) ?? "") : "",
      messages: total(linked),
      last: newest([
        ...linked.map((service) => service.latestActivity),
        ...(linked.length ? [] : [seen?.senders.at(-1)?.since]),
      ]),
      state: !alias.enabled
        ? "Paused"
        : linked.length && linked.every((service) => service.muted)
          ? "Muted"
          : "On",
    };
  });
  const hosted = domains.flatMap((domain) =>
    (domain.recipients ?? []).map((recipient): AddressRow => ({
      id: recipient.id,
      kind: "domain",
      address: recipient.address,
      note: "Your own domain",
      services: [],
      who: "",
      stranger: "",
      messages: null,
      last: null,
      state: domain.verified ? "On" : "Paused",
    })),
  );
  const loose = services
    .filter((service) => !service.aliasIds.some((id) => known.has(id)))
    .map((service): AddressRow => ({
      id: service.id,
      kind: "service",
      address: main,
      note: "",
      services: [service],
      who: service.name,
      stranger: "",
      messages: service.messageCount,
      last: service.latestActivity,
      state: service.muted ? "Muted" : "On",
    }));
  return [
    {
      id: "main",
      kind: "main",
      address: main,
      note: "Main address",
      services: [],
      who: "Everyone you gave it to",
      stranger: "",
      messages: null,
      last: null,
      state: "On",
    },
    ...own,
    ...hosted,
    ...loose,
  ];
}

export function filterRows(rows: AddressRow[], text: string, state: string): AddressRow[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (state !== "all" && row.state !== state) return false;
    const all = [
      row.address,
      row.note,
      row.who,
      row.stranger,
      ...row.services.flatMap((service) => [service.name, ...service.senderDomains]),
    ]
      .join(" ")
      .toLowerCase();
    return words.every((word) => all.includes(word));
  });
}

export function sortRows(rows: AddressRow[], sorting: Sorting | null): AddressRow[] {
  if (!sorting) return rows;
  const { key, down } = sorting;
  const value = (row: AddressRow) => row[key];
  return [...rows].sort((a, b) => {
    const one = value(a),
      two = value(b);
    if (one === null || one === "") return two === null || two === "" ? 0 : 1;
    if (two === null || two === "") return -1;
    const order =
      typeof one === "number" && typeof two === "number"
        ? one - two
        : String(one).localeCompare(String(two), undefined, { numeric: true });
    return down ? -order : order;
  });
}
