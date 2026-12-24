type SettingControl = {
  destination?: string;
  section: string;
  title: string;
  description: string;
  synonyms: string;
  anchor: string;
};
export const settingId = (title: string) =>
  "setting-" +
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-$/, "");
const entries: [string, string, string, string, string?][] = [
  [
    "appearance",
    "Colors",
    "Dark, light or same as your device",
    "color theme night day system dark mode light mode",
    "color theme",
  ],
  [
    "appearance",
    "Space between messages",
    "Roomy or tight list",
    "inbox density compact comfortable spacing size rows",
    "inbox density",
  ],
  [
    "appearance",
    "Where a message opens",
    "Beside the list or on its own",
    "reading pane split full width layout",
    "reading pane",
  ],
  [
    "appearance",
    "Message text size",
    "How big the words in a message are",
    "font bigger small large readability",
    "message text size",
  ],
  ["reading", "Mark as read on open", "Mark opened messages as read", "unread"],
  ["reading", "Group conversations", "Keep replies together", "threads grouping"],
  ["reading", "Default order", "Newest or oldest first", "sort"],
  ["reading", "After moving a conversation", "What you see next", "next archive trash"],
  [
    "compose",
    "Send new mail from",
    "The address a new message starts with",
    "default sending identity sender from",
    "default sending identity",
  ],
  [
    "compose",
    "Write without formatting",
    "Start messages in plain text",
    "plain rich editor html toolbar",
    "start in plain text",
  ],
  [
    "compose",
    "Time to take a message back",
    "Wait before a message leaves",
    "undo send delay cancel seconds",
    "undo send window",
  ],
  [
    "compose",
    "Time zone",
    "Dates and mail you send later",
    "timezone clock schedule country city",
    "time zone",
  ],
  [
    "compose",
    "Your name and signature",
    "Names and signatures for your addresses",
    "signature sender identity identities",
    "sending identities",
  ],
  [
    "notifications",
    "Alerts inside VaelMail",
    "When waiting or snoozed mail arrives",
    "notification in app alert mute",
    "mail activity in the app",
  ],
  [
    "notifications",
    "Alerts on this device",
    "Alerts from this app",
    "desktop notifications push",
    "desktop notifications",
  ],
  [
    "privacy",
    "Sender logos",
    "The little logo of a sender",
    "website icons favicon company brand",
    "website icons",
  ],
  [
    "privacy",
    "Pictures in messages",
    "Never load, or ask first",
    "message images remote pictures tracking",
    "message images",
  ],
  [
    "privacy",
    "Messages cannot run code",
    "Always on",
    "html script security isolation",
    "message isolation",
  ],
  [
    "privacy",
    "No tracking before you allow it",
    "Always on",
    "pixels privacy tracking protection",
    "tracking protection",
  ],
  [
    "privacy",
    "Unsaved drafts on this device",
    "Copies of drafts kept on this computer",
    "local draft recovery offline",
    "local draft recovery",
  ],
  ["organization", "Folders", "Put mail into folders", "archive move"],
  ["organization", "Labels", "Make labels", "tags colors"],
  ["organization", "Saved searches", "Save a search", "filter"],
  ["rules", "Rules", "Sort new mail by itself", "automation sender block filter"],
  ["addresses", "Main address", "The address you receive on", "account email"],
  ["addresses", "Aliases", "Extra addresses", "service pause random custom send as"],
  ["addresses", "Custom domains", "Use your own domain", "dns verification"],
  [
    "storage",
    "Storage and plan",
    "How much room your mail takes",
    "quota capacity free plus usage",
    "storage plan",
  ],
  ["shortcuts", "Keyboard shortcuts", "Turn one-key shortcuts on or off", "keys hotkeys commands"],
  [
    "security",
    "Two-step sign-in",
    "A code from your phone, and backup codes",
    "two-factor authentication 2fa totp recovery password",
    "two-factor authentication",
  ],
  [
    "security",
    "Account number",
    "Replace the number you sign in with",
    "password key login credential delete sign-in",
    "account key",
  ],
  [
    "session",
    "Sign out",
    "Devices signed in to your account",
    "logout session devices",
    "sessions",
  ],
  [
    "data",
    "Delete account",
    "Close your account for good",
    "delete account remove close export download",
    "delete your account",
  ],
  [
    "billing",
    "Buy or extend Plus",
    "Pay ahead and see past payments",
    "payment renewal upgrade expiry receipt",
    "buy or extend plus",
  ],
  [
    "plugins",
    "Strip metadata",
    "Remove hidden details from files you send",
    "exif gps author pdf document metadata",
    "strip metadata",
  ],
  [
    "plugins",
    "Strip tracking links",
    "Remove tracking tags from links",
    "utm fbclid gclid url",
    "strip tracking links",
  ],
  [
    "plugins",
    "Block tracking pixels",
    "Keep tracking pictures blocked",
    "beacon invisible open",
    "block tracking pixels",
  ],
  [
    "plugins",
    "Warn about suspicious links",
    "Check links that look wrong",
    "phishing domain warning",
    "warn about suspicious links",
  ],
  [
    "plugins",
    "Missing attachment reminder",
    "Warn when you forget a file",
    "forgot file attach",
    "missing attachment reminder",
  ],
  [
    "plugins",
    "Add tracking pixel",
    "See if your message was opened",
    "seen read receipt sent",
    "add tracking pixel",
  ],
];
const settingControls: SettingControl[] = entries.map(
  ([section, title, description, synonyms, anchor = title.toLowerCase()]) => ({
    section,
    title,
    description,
    synonyms,
    anchor,
    destination: destinationFor(section, anchor),
  }),
);

function destinationFor(section: string, anchor: string) {
  if (section === "addresses")
    return anchor === "custom domains" ? "/dashboard/addresses/domains" : "/webmail/aliases";
  if (section === "session") return "/dashboard/security";
  if (
    section === "storage" ||
    section === "security" ||
    section === "billing" ||
    section === "data"
  )
    return "/dashboard/" + section;
  return undefined;
}

export function searchSettings(query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return settingControls.filter((control) =>
    terms.every((term) =>
      `${control.title} ${control.description} ${control.synonyms}`.toLowerCase().includes(term),
    ),
  );
}
