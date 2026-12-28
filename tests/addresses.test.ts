import { describe, expect, it } from "vitest";
import { cleanDomains } from "@/features/addresses/domains";
import { addressRows, filterRows, sortRows, type ServiceRow } from "@/features/addresses/rows";
import type { Alias, AliasSenders } from "@/lib/mail/types";

const alias = (id: string, address: string, enabled = true): Alias => ({
  id,
  address,
  description: "",
  generated: false,
  enabled,
  order: 0,
});
const service = (id: string, name: string, aliasIds: string[], muted = false): ServiceRow => ({
  id,
  name,
  senderDomains: [name.toLowerCase() + ".example"],
  aliasIds,
  muted,
  order: 0,
  messageCount: 4,
  latestActivity: "2026-12-01T10:00:00.000Z",
});
const senders: AliasSenders[] = [
  {
    aliasId: "a1",
    address: "shop@vael.pw",
    senders: [
      { domain: "mail.shoes.example", since: "2026-11-01T00:00:00.000Z" },
      { domain: "stranger.example", since: "2026-12-20T00:00:00.000Z" },
    ],
  },
];

describe("the address table", () => {
  const rows = addressRows(
    "river@vael.email",
    [alias("a1", "shop@vael.pw"), alias("a2", "old@vael.pw", false), alias("a3", "news@vael.pw")],
    [
      service("s1", "Shoes", ["a1"]),
      service("s2", "Bank", []),
      service("s3", "Paper", ["a3"], true),
    ],
    senders,
  );
  const row = (id: string) => rows.find((entry) => entry.id === id)!;

  it("starts with the main address and gives loose senders their own row", () => {
    expect(rows[0]).toMatchObject({ id: "main", address: "river@vael.email" });
    expect(row("s2")).toMatchObject({ kind: "service", address: "river@vael.email", who: "Bank" });
  });
  it("names a known sender once and points out the second one", () => {
    expect(row("a1").who).toBe("Shoes, stranger.example");
    expect(row("a1").stranger).toBe("stranger.example");
    expect(row("a3").stranger).toBe("");
  });
  it("shows the state", () => {
    expect([row("a1").state, row("a2").state, row("a3").state]).toEqual(["On", "Paused", "Muted"]);
  });
  it("finds an address by the site that writes to it", () => {
    expect(filterRows(rows, "shoes.example", "all").map((entry) => entry.id)).toEqual(["a1"]);
    expect(filterRows(rows, "", "Paused").map((entry) => entry.id)).toEqual(["a2"]);
  });
  it("keeps empty cells last in both directions", () => {
    const last = (down: boolean) => sortRows(rows, { key: "messages", down }).at(-1)?.messages;
    expect([last(true), last(false)]).toEqual([null, null]);
  });
});

describe("cleanDomains", () => {
  it("accepts links, addresses and lists", () => {
    expect(cleanDomains("https://www.Shoes.example/a, me@bank.example\nshoes.example")).toEqual([
      "shoes.example",
      "bank.example",
    ]);
  });
});
