import type { Draft } from "@/lib/mail/types";
import {
  account,
  aliasSenders,
  bootstrap,
  checkup,
  conversation,
  counts,
  iso,
  listMail,
  mail,
  payOptions,
  securityEvents,
} from "./data";
import { encryptionRoutes, lockedReply, mailboxLocked, sourceOf } from "./encryption";
import { seeds } from "./messages";

type Args = Record<string, unknown> | undefined;
type Reply = { status: number; value: unknown };

const frames = new Map<string, string>();
const drafts = new Map<string, Draft>();
const undo = new Map<string, () => void>();
let sequence = 0;

const picture =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 240"><rect width="560" height="240" fill="#dfe8d0"/><path d="M0 190 120 110l90 60 110-100 240 130v40H0z" fill="#7fa05a"/><path d="M0 215 160 160l140 50 120-60 140 60v30H0z" fill="#47662f"/><circle cx="430" cy="62" r="26" fill="#fbf6df"/></svg>';

export function mockFrame(id: string): string {
  const html = frames.get(id) ?? "";
  return URL.createObjectURL(new Blob([html], { type: "text/html" }));
}

let desktopSettings: unknown = {
  closeToTray: true,
  startHidden: false,
  autostart: false,
  trayUnreadDot: true,
  notifications: { enabled: true, showSender: false, sound: true },
  updates: { auto: true },
  cache: { enabled: true, encryptedMailboxes: false, maxThreads: 200 },
  proxy: { mode: "system", url: "" },
  graphics: "auto",
};

const uuid = () => `00000000-0000-4000-8000-${String(++sequence).padStart(12, "0")}`;
const respond = (status: number, value: unknown): Reply => ({ status, value });
const missing = () => respond(404, { code: "not_found", message: "not found" });

function draftOf(id: string): Draft {
  return {
    id,
    revision: 1,
    identityId: "i1",
    to: [],
    cc: [],
    bcc: [],
    subject: "",
    html: "",
    editor: null,
    plain: false,
    attachmentIds: [],
    threadId: null,
    quote: "",
    updatedAt: new Date().toISOString(),
  };
}

function act(body: { type: string; ids?: string[]; value?: string }): Reply {
  const before: [string, string][] = [];
  const ids = body.ids ?? [];
  for (const id of ids) {
    const entry = mail.get(id);
    if (!entry) continue;
    before.push([id, JSON.stringify({ ...entry, seed: undefined })]);
    if (body.type === "read") entry.unread = false;
    if (body.type === "unread") entry.unread = true;
    if (body.type === "star") entry.starred = true;
    if (body.type === "unstar") entry.starred = false;
    if (["archive", "trash", "spam"].includes(body.type)) entry.folder = body.type;
    if (body.type === "restore" || body.type === "unsnooze") entry.folder = "inbox";
    if (body.type === "move") entry.folder = body.value ?? "inbox";
    if (body.type === "snooze") {
      entry.folder = "snoozed";
      entry.snoozedUntil = body.value ?? null;
    }
    if (body.type === "label" && body.value) {
      entry.labelIds = [...new Set([...entry.labelIds, body.value])];
    }
    if (body.type === "unlabel") {
      entry.labelIds = entry.labelIds.filter((label) => label !== body.value);
    }
    if (body.type === "delete") mail.delete(id);
  }
  const undoId = uuid();
  undo.set(undoId, () => {
    for (const [id, saved] of before) {
      const entry = mail.get(id);
      if (entry) Object.assign(entry, JSON.parse(saved), { seed: entry.seed });
    }
  });
  return respond(200, { count: ids.length, undoId, expiresAt: iso(-1) });
}

function draftRoutes(parts: string[], method: string, body: unknown): Reply {
  const [id, action] = parts;
  if (!id) {
    const draft = { ...draftOf(uuid()), ...(body as object) };
    drafts.set(draft.id, draft);
    return respond(201, draft);
  }
  const stored = drafts.get(id) ?? draftOf(id);
  if (action === "files") return respond(200, []);
  if (action === "prepare-send") {
    return respond(200, { id, revision: stored.revision, files: [] });
  }
  if (action === "send") {
    return respond(200, {
      id: uuid(),
      draftId: id,
      dueAt: new Date(Date.now() + 10_000).toISOString(),
      state: "queued",
      key: uuid(),
      createdAt: new Date().toISOString(),
      threadId: null,
    });
  }
  if (method === "DELETE") {
    drafts.delete(id);
    return respond(200, {});
  }
  if (method === "PATCH") {
    const next = {
      ...stored,
      ...(body as object),
      id,
      revision: stored.revision + 1,
      updatedAt: new Date().toISOString(),
    };
    drafts.set(id, next);
    return respond(200, next);
  }
  return respond(200, stored);
}

function resourceRoutes(parts: string[], method: string, body: unknown): Reply {
  const [collection = "", id] = parts;
  const store = bootstrap.resources as unknown as Record<string, { id: string }[]>;
  const rows = store[collection];
  if (!rows) return missing();
  if (method === "GET") return respond(200, rows);
  if (method === "POST" && !id) {
    const input = body as { address?: string; domain?: string; generated?: boolean };
    const row = {
      ...(body as object),
      id: uuid(),
      ...(collection === "aliases"
        ? {
            address: `${(!input.generated && input.address?.split("@")[0]) || "quiet-meadow-" + sequence}@${input.domain ?? "vael.pw"}`,
            enabled: true,
            generated: !!input.generated,
          }
        : {}),
    };
    rows.push(row);
    return respond(201, row);
  }
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) return respond(200, {});
  if (method === "DELETE") rows.splice(index, 1);
  else Object.assign(rows[index]!, body);
  return respond(200, rows[index] ?? {});
}

function webmail(parts: string[], query: string, method: string, body: unknown): Reply {
  const [area = "", id = "", rest = ""] = parts;
  switch (area) {
    case "settings":
      Object.assign(bootstrap.mailbox.settings, body);
      return respond(200, bootstrap.mailbox.settings);
    case "timezone":
      Object.assign(bootstrap.mailbox, body);
      return respond(200, {});
    case "bootstrap":
      return respond(200, structuredClone({ ...bootstrap, counts: counts() }));
    case "mail":
      return respond(200, listMail(new URLSearchParams(query), mailboxLocked()));
    case "threads": {
      if (mailboxLocked()) return lockedReply;
      const value = conversation(decodeURIComponent(id));
      return value ? respond(200, value) : missing();
    }
    case "actions":
      return act(body as Parameters<typeof act>[0]);
    case "undo":
      undo.get(id)?.();
      return respond(200, {});
    case "jobs":
      if (rest === "cancel") return respond(200, [...drafts.values()].at(-1) ?? draftOf(uuid()));
      return respond(200, []);
    case "sync":
      return respond(200, {});
    case "alias-senders":
      return respond(200, aliasSenders);
    case "drafts":
      return draftRoutes(parts.slice(1), method, body);
    case "messages":
      return respond(200, rest === "images" ? { grant: "mock-grant" } : {});
    case "services":
      if (id === "workspace") {
        return respond(200, {
          services: bootstrap.resources.services.map((service, index) => ({
            ...service,
            messageCount: 12 - index * 3,
            latestActivity: iso(400 * (index + 1)),
          })),
          suggestions: [
            {
              domain: "readingroom.example",
              name: "The Reading Room",
              aliasIds: [],
              messageCount: 6,
              latestActivity: iso(3000),
            },
          ],
        });
      }
      return resourceRoutes(parts, method, body);
    default:
      return resourceRoutes(parts, method, body);
  }
}

function accountRoutes(parts: string[], method: string, body: unknown): Reply {
  const [area = "", action = ""] = parts;
  if (!area) return respond(200, method === "GET" ? account : { ok: true });
  if (area === "encryption") return encryptionRoutes(action, body);
  if (area === "security-checkup") return respond(200, { items: checkup });
  if (area === "security-events") return respond(200, { events: securityEvents });
  if (area === "inactivity") return respond(200, { months: null });
  if (area === "credentials") return respond(200, []);
  if (area === "passkeys") {
    return respond(200, [
      { id: "k1", label: "key-7f3a", createdAt: iso(60 * 24 * 12), lastUsedAt: iso(2) },
    ]);
  }
  return method === "GET" ? missing() : respond(200, {});
}

export function mockRequest(args: Args): Reply {
  const path = String(args?.path ?? "");
  const method = String(args?.method ?? "GET");
  const [route = "", query = ""] = path.split("?");
  const [, area = "", ...parts] = route.split("/").filter(Boolean);
  if (area === "webmail") return webmail(parts, query, method, args?.body);
  if (area === "account") return accountRoutes(parts, method, args?.body);
  if (route === "/api/billing/options") {
    return respond(200, { options: payOptions, checkoutEnabled: true });
  }
  if (route === "/api/billing/orders" && method === "GET") return respond(200, []);
  if (route === "/api/keys/contacts") return respond(200, []);
  if (route === "/api/keys/lookup") return respond(200, { found: false });
  if (method !== "GET") return respond(200, {});
  return missing();
}

export function mockArrive(): void {
  const id = "n" + ++sequence;
  mail.set(id, {
    seed: { ...seeds[0]!, id, subject: "Something new just arrived", minutes: 0, replies: [] },
    folder: "inbox",
    unread: true,
    starred: false,
    labelIds: [],
    snoozedUntil: null,
  });
}

export function mockAsset(path: string): { type: string; base64: string } | null {
  const source = /^\/api\/webmail\/messages\/([^/]+)\/source$/.exec(path)?.[1];
  if (source) return { type: "message/rfc822", base64: btoa(sourceOf(source) ?? "") };
  const pixel =
    "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC";
  if (!/^\/api\/webmail\/(sender-icon|messages\/[^/]+\/resources|attachments\/)/.test(path)) {
    return null;
  }
  return { type: "image/png", base64: pixel };
}

function appInfo() {
  return {
    version: import.meta.env.VITE_APP_VERSION ?? "dev",
    os: "linux",
    arch: "x86_64",
    webview: "browser",
    cacheSize: 4_200_000,
    keychain: true,
    packaged: "installer",
    autostart: true,
    mailHandler: true,
    updates: false,
    dataFolder: null,
    graphics: "full",
  };
}

const replies: Record<string, (args: Args) => unknown> = {
  session_status: () => ({
    signedIn: new URLSearchParams(window.location.search).get("signedOut") !== "1",
  }),
  session_start: () => ({ kind: "factor", methods: ["totp", "passkey", "recovery"] }),
  session_finish: () => ({ kind: "signedIn" }),
  session_passkey_start: () => ({ kind: "started", code: "482913", expiresIn: 300 }),
  session_passkey_poll: () => ({ kind: "waiting" }),
  session_action_passkey_start: () => ({ kind: "started", code: "517204", expiresIn: 300 }),
  session_action_passkey_poll: () => ({ kind: "waiting" }),
  attachment_drag: () => false,
  api_request: mockRequest,
  api_bytes: (args) => {
    const asset = mockAsset(String(args?.path));
    return Uint8Array.from(atob(asset?.base64 ?? ""), (char) => char.charCodeAt(0)).buffer;
  },
  api_image: () => ({
    ok: true,
    code: "",
    message: "",
    size: picture.length,
    dataUrl: "data:image/svg+xml;base64," + btoa(picture),
  }),
  cache_hydrate: () => ({ savedAt: null, entries: [] }),
  cache_open: () => false,
  cache_size: () => 4_200_000,
  desktop_settings_get: () => desktopSettings,
  desktop_settings_set: (args) => {
    desktopSettings = args?.settings;
  },
  app_info: appInfo,
  notification_permission: () => "granted",
  notification_request: () => "granted",
  updates_supported: () => false,
  mailto_take: () => [],
  recovery_list: () => [],
  realtime_status: () => "connected",
  connection_test: () => ({ ok: true, status: 200 }),
  frame_publish: (args) => {
    const id = crypto.randomUUID();
    frames.set(id, String(args?.html ?? ""));
    return { id };
  },
};

export function mockInvoke(command: string, args: Args): unknown {
  return replies[command]?.(args) ?? null;
}
