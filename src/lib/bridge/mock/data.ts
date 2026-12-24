import {
  defaultSettings,
  type Alias,
  type Bootstrap,
  type Conversation,
  type MailItem,
  type Message,
} from "@/lib/mail/types";
import type { AccountSnapshot } from "@/lib/account";
import { plainOf, renderOf, seeds, type Seed } from "./messages";

const now = Date.now();
export const iso = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const day = 60 * 24;
const previewTheme =
  typeof window !== "undefined" && window.location.search.includes("theme=light")
    ? "light"
    : "dark";

export type Entry = {
  seed: Seed;
  folder: string;
  unread: boolean;
  starred: boolean;
  labelIds: string[];
  snoozedUntil: string | null;
};

export const mail = new Map<string, Entry>(
  seeds.map((seed) => [
    seed.id,
    {
      seed,
      folder: seed.folder ?? "inbox",
      unread: !!seed.unread,
      starred: !!seed.starred,
      labelIds: seed.labels ?? [],
      snoozedUntil: null,
    },
  ]),
);

const systemFolders = ["inbox", "sent", "archive", "spam", "trash", "snoozed"];

function viewOf(entry: Entry): string {
  return systemFolders.includes(entry.folder) ? entry.folder : "folder";
}

function lastMinutes(seed: Seed): number {
  return seed.replies?.at(-1)?.minutes ?? seed.minutes;
}

function itemOf(entry: Entry, locked: boolean): MailItem {
  const { seed } = entry;
  return {
    id: seed.id,
    kind: "thread",
    threadId: seed.id,
    messageId: seed.id + "-m1",
    sender: seed.outgoing ? { email: seed.to ?? "" } : seed.from,
    subject: seed.subject,
    preview: seed.preview,
    createdAt: iso(lastMinutes(seed)),
    unread: entry.unread,
    starred: entry.starred,
    labelIds: entry.labelIds,
    attachmentCount: seed.files?.length ?? 0,
    messageCount: 1 + (seed.replies?.length ?? 0),
    deliveredTo: seed.to ?? "river@vael.email",
    folder: entry.folder,
    senderDomain: seed.from.email.split("@")[1] ?? "",
    categories: seed.categories ?? [],
    ...(seed.code ? { detectedCode: { value: seed.code, messageId: seed.id + "-m1" } } : {}),
    ...(locked ? { locked, subject: "", preview: "", sender: { email: "" } } : {}),
  };
}

export function listMail(params: URLSearchParams, locked = false) {
  const view = params.get("view") || "inbox";
  const query = (params.get("query") ?? "").toLowerCase();
  const items = [...mail.values()]
    .filter((entry) => {
      if (view === "starred") return entry.starred && entry.folder !== "trash";
      if (view === "all" || view === "search") return !["spam", "trash"].includes(entry.folder);
      if (view.startsWith("folder:")) return entry.folder === view.slice(7);
      if (view.startsWith("label:")) return entry.labelIds.includes(view.slice(6));
      return viewOf(entry) === view;
    })
    .filter((entry) => params.get("unread") !== "true" || entry.unread)
    .filter((entry) => params.get("starred") !== "true" || entry.starred)
    .filter((entry) => params.get("attachment") !== "true" || !!entry.seed.files?.length)
    .filter(({ seed }) => {
      const category = params.get("category");
      return !category || (seed.categories ?? []).some((entry) => entry === category);
    })
    .filter(({ seed }) => {
      const service = bootstrap.resources.services.find((s) => s.id === params.get("service"));
      return !service || service.senderDomains.some((domain) => seed.from.email.endsWith(domain));
    })
    .filter(({ seed }) =>
      [seed.subject, seed.preview, seed.from.name, seed.from.email]
        .join(" ")
        .toLowerCase()
        .includes(query),
    )
    .map((entry) => itemOf(entry, locked))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (params.get("sort") === "oldest") items.reverse();
  return { items, total: items.length, nextCursor: null };
}

export function counts(): Record<string, number> {
  const entries = [...mail.values()];
  const inside = (folder: string) => entries.filter((entry) => entry.folder === folder);
  return {
    all: entries.length,
    inbox: inside("inbox").filter((entry) => entry.unread).length,
    starred: entries.filter((entry) => entry.starred).length,
    sent: inside("sent").length,
    drafts: 0,
    scheduled: 0,
    snoozed: inside("snoozed").length,
    archive: inside("archive").length,
    spam: inside("spam").length,
    trash: inside("trash").length,
  };
}

function authenticity(seed: Seed): Message["authenticity"] {
  const verdict = seed.verdict ?? "verified";
  const domain = seed.from.email.split("@")[1] ?? "";
  const good = verdict === "verified";
  return {
    verdict,
    fromDomain: domain,
    spf: good ? "pass" : "fail",
    spfDomain: domain,
    dkim: [{ result: good ? "pass" : "none", domain, aligned: good }],
    dmarc: good ? "pass" : "fail",
    source: "vael",
    reasons: [],
    warnings: seed.warnings ?? [],
  };
}

export function conversation(id: string): Conversation | null {
  const entry = mail.get(id);
  if (!entry) return null;
  const { seed } = entry;
  const attachments = (seed.files ?? []).map((file, index) => ({
    id: `${id}-f${index}`,
    draftId: null,
    createdAt: iso(seed.minutes),
    ...file,
  }));
  const own = { name: "River", email: "river@vael.email" };
  const message = (
    index: number,
    from: Seed["from"],
    html: string,
    minutes: number,
    outgoing = false,
  ): Message => ({
    id: `${id}-m${index}`,
    threadId: id,
    from,
    to: [outgoing ? { email: seed.outgoing ? (seed.to ?? "") : seed.from.email } : own],
    cc: [],
    bcc: [],
    subject: seed.subject,
    html,
    hasHtml: true,
    text: plainOf(html),
    quote: "",
    direction: outgoing ? "outgoing" : "incoming",
    folder: entry.folder,
    read: outgoing || !entry.unread,
    deliveredTo: outgoing ? "" : (seed.to ?? "river@vael.email"),
    attachmentIds: index === 1 ? attachments.map((file) => file.id) : [],
    createdAt: iso(minutes),
    render: index === 1 ? renderOf(seed) : renderOf({ ...seed, html, designed: false, css: "" }),
    ...(outgoing ? {} : { authenticity: authenticity(seed) }),
    ...(seed.contentType
      ? { mime: { contentType: seed.contentType, imported: false, messageId: `<${id}@example>` } }
      : {}),
    ...(seed.code && index === 1
      ? { detectedCode: { value: seed.code, messageId: `${id}-m1` } }
      : {}),
  });
  return {
    id,
    subject: seed.subject,
    starred: entry.starred,
    labelIds: entry.labelIds,
    snoozedUntil: entry.snoozedUntil,
    previousFolder: null,
    revision: 1,
    updatedAt: iso(lastMinutes(seed)),
    attachments,
    messages: [
      message(1, seed.from, seed.html, seed.minutes, seed.outgoing),
      ...(seed.replies ?? []).map((reply, index) =>
        message(index + 2, reply.from, reply.html, reply.minutes, reply.outgoing),
      ),
    ],
  };
}

function alias(id: string, address: string, description: string, extra: Partial<Alias> = {}) {
  return {
    id,
    address,
    description,
    generated: false,
    enabled: true,
    order: Number(id.slice(1)),
    keep: false,
    closesAt: null,
    ...extra,
  };
}

export const bootstrap: Bootstrap = {
  mode: "production",
  filtering: { pending: false, error: false },
  mailbox: {
    id: "mock-mailbox",
    address: "river@vael.email",
    plan: "plus",
    timezone: "UTC",
    timezoneChosen: true,
    settings: {
      ...defaultSettings,
      previews: true,
      defaultIdentity: "i1",
      desktopNotifications: true,
      theme: previewTheme,
    },
    generation: 1,
    createdAt: iso(day * 90),
  },
  resources: {
    services: [
      {
        id: "s1",
        name: "Workshop Weekly",
        senderDomains: ["workshop.example"],
        aliasIds: ["a2"],
        muted: false,
        order: 0,
      },
      {
        id: "s2",
        name: "Field Notes",
        senderDomains: ["fieldnotes.example"],
        aliasIds: ["a1"],
        muted: false,
        order: 1,
      },
      {
        id: "s3",
        name: "GitHub",
        senderDomains: ["github.com"],
        aliasIds: ["a3"],
        muted: true,
        order: 2,
      },
    ],
    contacts: [
      ["Mara Ellis", "mara@example.org", "Knows every path along the river.", true],
      ["Noah Bennett", "noah@example.org", "", true],
      ["Ines Duarte", "ines@studio-duarte.example", "Contracts", false],
      ["Jun Park", "jun@example.net", "", false],
      ["Otto Lindqvist", "otto@example.com", "Has a piano", false],
    ].map(([name, email, notes, favorite], order) => ({
      id: "c" + (order + 1),
      name: String(name),
      emails: [String(email)],
      notes: String(notes),
      favorite: !!favorite,
      order,
    })),
    aliases: [
      alias("a1", "shop.k4d2@vael.pw", "Shopping", { keep: true }),
      alias("a2", "letters@vael.pw", "Newsletters"),
      alias("a3", "code@vael.pw", "Code hosting"),
      alias("a4", "quiet-harbor-71@vael.pw", "Harbor", {
        generated: true,
        closesAt: iso(-day * 5),
      }),
      alias("a5", "old-forum@vael.pw", "Forum from years ago", { enabled: false }),
    ],
    domains: [
      {
        id: "d1",
        name: "riverside.example",
        verified: true,
        token: "vael-verify=3f9c2a",
        order: 0,
        verificationState: "verified",
        checkedAt: iso(300),
        recipients: [{ id: "r1", address: "hello@riverside.example" }],
      },
    ],
    identities: [
      {
        id: "i1",
        email: "river@vael.email",
        name: "River",
        signature: "<p>River</p>",
        domainId: null,
        order: 0,
      },
      {
        id: "i2",
        email: "letters@vael.pw",
        name: "River",
        signature: "",
        domainId: null,
        order: 1,
      },
    ],
    folders: [
      { id: "f1", name: "Recipes", order: 0 },
      { id: "f2", name: "House", order: 1 },
    ],
    labels: [
      { id: "l1", name: "Work", color: "sage", order: 0 },
      { id: "l2", name: "Projects", color: "blue", order: 1 },
    ],
    rules: [
      {
        id: "u1",
        name: "Newsletters out of the way",
        enabled: true,
        match: "any",
        conditions: [{ field: "from", value: "readingroom.example" }],
        actions: [{ type: "archive", value: "" }],
        order: 0,
      },
    ],
    "saved-searches": [{ id: "q1", name: "With files", query: "has:attachment", order: 0 }],
  },
  counts: {},
  storage: { used: 214_600_000, limit: 5_000_000_000 },
  capabilities: { send: true, domains: 3, customAliases: 50, generatedAliases: 999 },
};

export const aliasSenders = [
  {
    aliasId: "a1",
    address: "shop.k4d2@vael.pw",
    senders: [
      { domain: "fieldnotes.example", since: iso(day * 40) },
      { domain: "studiosupply.example", since: iso(day * 3) },
    ],
  },
  {
    aliasId: "a3",
    address: "code@vael.pw",
    senders: [{ domain: "github.com", since: iso(day * 60) }],
  },
];

export const account = {
  address: "river@vael.email",
  createdAt: iso(day * 90),
  plan: "plus",
  plusExpiresAt: iso(-day * 200),
  revision: 1,
  status: "active",
  storage: {
    messages: 121_000_000,
    drafts: 400_000,
    attachments: 88_200_000,
    sources: 5_000_000,
    used: 214_600_000,
    limit: 5_000_000_000,
    breakdownAvailable: true,
    attachmentTypes: { pdf: 31_000_000, image: 52_000_000, other: 5_200_000 },
  },
  security: {
    twoFactor: true,
    totp: true,
    passkeyCount: 1,
    keyVersion: 1,
    keySuffix: "4821",
    keyChangedAt: null,
    devices: [],
    recoveryCount: 8,
  },
  sessions: [
    {
      id: "x1",
      name: "VaelMail Desktop · Linux",
      current: true,
      simulated: false,
      lastActive: iso(1),
      expiresAt: iso(-day * 20),
    },
    {
      id: "x2",
      name: "Firefox · Android",
      current: false,
      simulated: false,
      lastActive: iso(day),
      expiresAt: iso(-day * 12),
    },
  ],
  purchases: [],
  activity: [
    { id: "e1", title: "Signed in", createdAt: iso(2) },
    { id: "e2", title: "Added an alias", createdAt: iso(day * 5) },
    { id: "e3", title: "Bought Plus for 12 months", createdAt: iso(day * 90) },
  ],
} as unknown as AccountSnapshot;

export const checkup = [
  ["second_factor", "ok", "Second lock", "An authenticator app is on."],
  ["passkey", "ok", "Passkey", "One passkey is saved."],
  ["recovery_codes", "ok", "Backup codes", "8 unused codes left."],
  ["mailbox_encryption", "todo", "Encrypted mailbox", "Only you could open your stored mail."],
  ["sign_in_alerts", "ok", "Sign-in alerts", "You get a mail when a new device signs in."],
  ["sessions", "warn", "Signed-in browsers", "2 devices are signed in."],
  ["app_passwords", "ok", "Mail app passwords", "None in use."],
  ["inactivity", "ok", "Closing an unused account", "Your account is never deleted."],
  ["account_number", "ok", "Account number", "Created within the last year."],
].map(([id, status, title, detail]) => ({
  id,
  status,
  title,
  detail,
  action: { label: "Open", href: "/dashboard/security" },
}));

export const securityEvents = [
  {
    id: "v1",
    kind: "login",
    createdAt: iso(2),
    data: { browser: "VaelMail Desktop", os: "Linux" },
  },
  { id: "v2", kind: "login", createdAt: iso(day), data: { browser: "Firefox", os: "Android" } },
  { id: "v3", kind: "passkey_added", createdAt: iso(day * 12), data: null },
];

export const payOptions = [
  ["XMR", "XMR", "Monero", 10, "0.1432"],
  ["BTC", "BTC", "Bitcoin", 2, "0.00033"],
  ["USDT", "TRON", "TRON (TRC-20)", 20, "32.41"],
  ["LTC", "LTC", "Litecoin", 6, "0.3911"],
  ["ETH", "ETH", "Ethereum", 12, "0.0098"],
  ["SOL", "SOL", "Solana", 32, "0.1712"],
].map(([asset, network, networkName, confirmations, estimate]) => ({
  asset,
  network,
  networkName,
  confirmations,
  memoRequired: false,
  networkAliases: [],
  estimate,
}));
