export type ShortcutCommand =
  | "compose"
  | "search"
  | "help"
  | "palette"
  | "back"
  | "next"
  | "previous"
  | "archive"
  | "trash"
  | "spam"
  | "star"
  | "read"
  | "unread"
  | "select"
  | "selectAll"
  | "reply"
  | "replyAll"
  | "forward"
  | "move"
  | "label"
  | "later"
  | "go:inbox"
  | "go:starred"
  | "go:sent"
  | "go:drafts"
  | "go:archive"
  | "go:all"
  | "go:contacts"
  | "go:settings";

type Shortcut = {
  keys: readonly string[];
  display: string;
  label: string;
  command: ShortcutCommand | null;
};

type ShortcutGroup = { title: string; items: readonly Shortcut[] };

const s = (
  keys: readonly string[],
  display: string,
  label: string,
  command: ShortcutCommand,
): Shortcut => ({ keys, display, label, command });

const fixed = (display: string, label: string): Shortcut => ({
  keys: [],
  display,
  label,
  command: null,
});

export const shortcutGroups: readonly ShortcutGroup[] = [
  {
    title: "Moving around",
    items: [
      s(["j"], "J", "Next message", "next"),
      s(["k"], "K", "Previous message", "previous"),
      s(["ArrowDown"], "Down", "Next message", "next"),
      s(["ArrowUp"], "Up", "Previous message", "previous"),
      s(["u"], "U", "Back to list", "back"),
      s(["Escape"], "Esc", "Close message or clear selection", "back"),
      s(["/"], "/", "Search mail", "search"),
      s(["g", "i"], "G then I", "Go to inbox", "go:inbox"),
      s(["g", "s"], "G then S", "Go to starred", "go:starred"),
      s(["g", "t"], "G then T", "Go to sent", "go:sent"),
      s(["g", "d"], "G then D", "Go to drafts", "go:drafts"),
      s(["g", "e"], "G then E", "Go to archive", "go:archive"),
      s(["g", "a"], "G then A", "Go to all mail", "go:all"),
      s(["g", "c"], "G then C", "Go to contacts", "go:contacts"),
      s(["g", ","], "G then ,", "Go to settings", "go:settings"),
    ],
  },
  {
    title: "Messages",
    items: [
      s(["c"], "C", "New message", "compose"),
      s(["r"], "R", "Reply", "reply"),
      s(["a"], "A", "Reply all", "replyAll"),
      s(["f"], "F", "Forward", "forward"),
      s(["e"], "E", "Archive", "archive"),
      s(["Delete"], "Del", "Delete", "trash"),
      s(["#"], "#", "Delete", "trash"),
      s(["v"], "V", "Move to a folder", "move"),
      s(["l"], "L", "Add a label", "label"),
      s(["b"], "B", "Remind me later", "later"),
      s(["!"], "!", "Mark as spam", "spam"),
      s(["s"], "S", "Add or remove the star", "star"),
      s(["I"], "Shift I", "Mark as read", "read"),
      s(["U"], "Shift U", "Mark as unread", "unread"),
      s(["x"], "X", "Select the message, or not", "select"),
      s(["*"], "*", "Select all messages, or none", "selectAll"),
    ],
  },
  {
    title: "Anywhere",
    items: [
      s(["?"], "?", "Show these shortcuts", "help"),
      fixed("Ctrl N", "New message"),
      fixed("Ctrl F", "Search mail"),
      fixed("Ctrl K", "Find a command"),
      fixed("Ctrl 1, 2, 3", "Mail, addresses, contacts"),
      fixed("Ctrl ,", "Settings"),
      fixed("Ctrl \\", "Show or hide the folders"),
      fixed("F5", "Check for mail"),
      fixed("F10", "Go to the menu"),
      fixed("Ctrl Enter", "Send your message"),
    ],
  },
];

const bindings: readonly Shortcut[] = shortcutGroups.flatMap((group) =>
  group.items.filter((item) => item.command !== null),
);

export const mutatingCommands: ReadonlySet<ShortcutCommand> = new Set([
  "archive",
  "trash",
  "spam",
  "star",
  "read",
  "unread",
  "compose",
  "reply",
  "replyAll",
  "forward",
]);

export const CHORD_TIMEOUT_MS = 1500;

type ShortcutMatcher = {
  press(key: string, now?: number): ShortcutCommand | "pending" | null;
  reset(): void;
};

export function createShortcutMatcher(timeout = CHORD_TIMEOUT_MS): ShortcutMatcher {
  let prefix: string | null = null,
    prefixAt = 0;
  const prefixes = new Set(bindings.filter((b) => b.keys.length > 1).map((b) => b.keys[0]));
  return {
    press(key, now = Date.now()) {
      if (prefix !== null && now - prefixAt <= timeout) {
        const first = prefix;
        prefix = null;
        const chord = bindings.find(
          (b) => b.keys.length === 2 && b.keys[0] === first && b.keys[1] === key,
        );
        return chord ? chord.command : null;
      }
      prefix = null;
      if (prefixes.has(key)) {
        prefix = key;
        prefixAt = now;
        return "pending";
      }
      return bindings.find((b) => b.keys.length === 1 && b.keys[0] === key)?.command ?? null;
    },
    reset() {
      prefix = null;
    },
  };
}

export const goDestinations: Partial<Record<ShortcutCommand, string>> = {
  "go:inbox": "inbox",
  "go:starred": "starred",
  "go:sent": "sent",
  "go:drafts": "drafts",
  "go:archive": "archive",
  "go:all": "all",
  "go:contacts": "contacts",
  "go:settings": "settings/general",
};
