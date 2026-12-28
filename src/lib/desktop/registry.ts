export type Bounds = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };

export type CloseBehavior = "safe" | "save";

export type AppDefinition = {
  title: string;
  href: string;
  minimum: Size;
  size: Size;
  multiple: boolean;
  close: CloseBehavior;
  startMenu: boolean;
};

const documentSize: Size = { width: 960, height: 700 };
const minimum: Size = { width: 420, height: 320 };

function app(title: string, href: string, options: Partial<AppDefinition> = {}): AppDefinition {
  return {
    title,
    href,
    minimum,
    size: documentSize,
    multiple: false,
    close: "safe",
    startMenu: true,
    ...options,
  };
}

export const applications = {
  mail: app("Mail", "/webmail/inbox", { size: { width: 1280, height: 780 } }),
  compose: app("New message", "/webmail/compose", {
    multiple: true,
    close: "save",
    startMenu: false,
    size: { width: 760, height: 680 },
  }),
  contacts: app("Contacts", "/webmail/contacts"),
  aliases: app("Addresses", "/webmail/aliases"),
  settings: app("Settings", "/webmail/settings/general"),
  about: app("About VaelMail", "/desktop/about", {
    minimum: { width: 360, height: 300 },
    size: { width: 560, height: 520 },
  }),
} satisfies Record<string, AppDefinition>;

export type AppId = keyof typeof applications;

export type AppLocation = {
  appId: AppId;
  href: string;
  instanceId?: string | undefined;
  title?: string | undefined;
};

export const mailViews = [
  "",
  "inbox",
  "starred",
  "sent",
  "drafts",
  "scheduled",
  "snoozed",
  "archive",
  "spam",
  "trash",
  "all",
  "search",
  "folders",
  "labels",
];

export const settingsPages = [
  "general",
  "mail",
  "addresses",
  "privacy",
  "sign-in",
  "storage",
  "computer",
  "data",
] as const;

export type SettingsPage = (typeof settingsPages)[number];

const settings = (page: SettingsPage) => "/webmail/settings/" + page;

const encryptionControl = "setting-mailbox-encryption";

const redirects: Record<string, string> = {
  "/webmail/services": "/webmail/aliases",
  "/webmail/settings": settings("general"),
  "/webmail/settings/appearance": settings("general"),
  "/webmail/settings/notifications": settings("general"),
  "/webmail/settings/shortcuts": settings("general"),
  "/webmail/settings/reading": settings("mail"),
  "/webmail/settings/compose": settings("mail"),
  "/webmail/settings/organization": settings("mail"),
  "/webmail/settings/rules": settings("mail"),
  "/webmail/settings/plugins": settings("privacy"),
  "/webmail/settings/session": settings("sign-in"),
  "/dashboard": settings("general"),
  "/dashboard/overview": settings("general"),
  "/dashboard/addresses": "/webmail/aliases",
  "/dashboard/addresses/domains": settings("addresses"),
  "/dashboard/security": settings("sign-in"),
  "/dashboard/checkup": settings("sign-in"),
  "/dashboard/storage": settings("storage"),
  "/dashboard/billing": settings("storage"),
  "/dashboard/data": settings("data"),
  "/desktop/appearance": settings("general"),
  "/desktop/settings": settings("computer"),
};

export function resolveApplication(href: string): AppLocation | null {
  if (!href.startsWith("/") || href.startsWith("//")) return null;
  const url = new URL(href, "https://desktop.invalid");
  const trimmed = url.pathname.replace(/\/$/, "") || "/";
  const moved = redirects[trimmed] ?? trimmed;
  const path =
    moved === settings("sign-in") && url.searchParams.get("control") === encryptionControl
      ? settings("privacy")
      : moved;
  const target = path + url.search + url.hash;
  const at = (appId: AppId): AppLocation => ({ appId, href: target });
  const [area, section = "", rest = ""] = path.split("/").filter(Boolean);

  if (area === "desktop") return section === "about" ? at("about") : null;
  if (area !== "webmail") return null;
  if (section === "compose") return at("compose");
  if (section === "aliases") return at(rest ? "mail" : "aliases");
  if (section === "contacts") return at("contacts");
  if (section === "settings") {
    return (settingsPages as readonly string[]).includes(rest) ? at("settings") : null;
  }
  return mailViews.includes(section) ? at("mail") : null;
}

export function windowIdFor(location: AppLocation): string {
  return location.appId === "compose" && location.instanceId
    ? `compose:${location.instanceId}`
    : location.appId;
}
