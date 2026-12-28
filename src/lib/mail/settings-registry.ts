import type { SettingsPage } from "@/lib/desktop/registry";

type SettingControl = {
  href: string;
  title: string;
  synonyms: string;
  anchor: string;
};

export const settingId = (title: string) =>
  "setting-" +
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-$/, "");

const entries: Record<SettingsPage, [title: string, synonyms: string, anchor?: string][]> = {
  general: [
    ["Colours", "colors theme night day system dark light mode appearance", "color theme"],
    ["Text size", "font bigger small large zoom", "text size everywhere"],
    ["Text size inside messages", "font bigger small large readability", "message text size"],
    ["Message list", "inbox density compact columns lines rows spacing", "inbox density"],
    ["Show the first words of a message", "preview snippet", "message previews"],
    ["Where a message opens", "reading pane split full right below layout", "reading pane"],
    ["Alerts for new mail", "desktop notifications push sound", "desktop notifications"],
    ["Tell me inside VaelMail too", "notification in app alert", "mail activity in the app"],
    ["Single-key shortcuts", "keyboard keys hotkeys commands", "keyboard shortcuts"],
  ],
  mail: [
    ["Mark as read on open", "unread"],
    ["Group conversations", "threads grouping replies"],
    ["Default order", "sort newest oldest"],
    ["After archiving or deleting", "next message list", "after moving a conversation"],
    ["Send new mail from", "default sending identity sender from", "default sending identity"],
    ["Write without formatting", "plain rich editor html", "start in plain text"],
    ["Time to take a message back", "undo send delay cancel seconds", "undo send window"],
    ["Time zone", "timezone clock schedule country city"],
    ["Name and signature", "sender identity identities", "sending identities"],
    ["Folders", "archive move sort"],
    ["Labels", "tags colours"],
    ["Saved searches", "filter"],
    ["Rules", "automation sender block filter sort"],
  ],
  addresses: [
    ["Main address", "account email"],
    ["Aliases", "extra addresses service pause random custom"],
    ["Your own domains", "dns verification custom domain", "custom domains"],
  ],
  privacy: [
    ["Encrypted mailbox", "encryption mailbox key lock openpgp pgp", "mailbox encryption"],
    ["Pictures in messages", "message images remote tracking load", "message images"],
    ["Take tracking tags out of links", "strip utm fbclid gclid url", "strip tracking links"],
    ["Keep tracking pictures blocked", "pixels beacon invisible", "block tracking pixels"],
    [
      "Warn when a link goes somewhere else",
      "phishing suspicious domain warning",
      "warn about suspicious links",
    ],
    ["Remove hidden details from files", "metadata exif gps author pdf", "strip metadata"],
    ["Remind me about a file I forgot", "missing attachment attach", "missing attachment reminder"],
    [
      "Let me see if a message was opened",
      "seen read receipt tracking pixel",
      "add tracking pixel",
    ],
    ["Keep a copy of what I am writing", "draft recovery crash offline", "local draft recovery"],
    ["Messages cannot run code", "html script security isolation", "message isolation"],
  ],
  "sign-in": [
    [
      "Two-step sign-in",
      "two-factor 2fa totp authenticator second lock",
      "two-factor authentication",
    ],
    ["Backup codes", "recovery codes lost phone", "recovery codes"],
    ["Passkeys", "fingerprint face security key"],
    ["Account number", "password key login credential replace", "account key"],
    ["Where you are signed in", "sign out logout session devices browsers", "sessions"],
    ["Other mail apps", "app password imap smtp thunderbird", "mail apps"],
    ["Telegram", "bot"],
    ["Recent sign-ins and changes", "security events activity log", "security events"],
    ["Lock everything", "panic hacked stolen", "panic lock"],
  ],
  storage: [
    ["Storage", "quota capacity free usage full", "storage plan"],
    ["Plus", "buy extend payment renewal upgrade billing price", "buy or extend plus"],
  ],
  computer: [
    ["Keep running in the tray", "close window background"],
    ["Start with this computer", "autostart boot login"],
    ["Use VaelMail for email links", "mailto default app"],
    ["Graphics", "crash gpu drawing window slow"],
    ["Keep recent mail on this computer", "offline cache internet"],
    ["Connection", "proxy tor network socks", "how vaelmail connects"],
    ["Updates", "version newer", "version"],
  ],
  data: [
    ["Download your things", "export mbox backup save"],
    ["Close my account if I stop using it", "inactivity unused", "inactivity"],
    ["Delete your account", "remove close"],
  ],
};

const controls: SettingControl[] = Object.entries(entries).flatMap(([page, rows]) =>
  rows.map(([title, synonyms, anchor = title.toLowerCase()]) => ({
    href: "/webmail/settings/" + page,
    title,
    synonyms,
    anchor,
  })),
);

export function searchSettings(query: string): SettingControl[] {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return controls.filter((control) =>
    terms.every((term) => `${control.title} ${control.synonyms}`.toLowerCase().includes(term)),
  );
}
