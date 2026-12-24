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
  command: ShortcutCommand;
};

type ShortcutGroup = { title: string; items: readonly Shortcut[] };

const s = (
  keys: readonly string[],
  display: string,
  label: string,
  command: ShortcutCommand,
): Shortcut => ({ keys, display, label, command });

export const shortcutGroups: readonly ShortcutGroup[] = [
  {
    title: "Navigation",
    items: [
      s(["j"], "J", "Next message", "next"),
      s(["k"], "K", "Previous message", "previous"),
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
    title: "Conversation",
    items: [
      s(["c"], "C", "Compose", "compose"),
      s(["r"], "R", "Reply", "reply"),
      s(["a"], "A", "Reply all", "replyAll"),
      s(["f"], "F", "Forward", "forward"),
      s(["e"], "E", "Archive", "archive"),
      s(["#"], "#", "Move to trash", "trash"),
      s(["!"], "!", "Report spam", "spam"),
      s(["s"], "S", "Star or unstar", "star"),
      s(["I"], "Shift I", "Mark as read", "read"),
      s(["U"], "Shift U", "Mark as unread", "unread"),
      s(["x"], "X", "Select or deselect message", "select"),
      s(["*"], "*", "Select or clear loaded messages", "selectAll"),
    ],
  },
  {
    title: "Anywhere",
    items: [
      s(["?"], "?", "Show keyboard shortcuts", "help"),
      s(["k"], "Ctrl / ⌘ K", "Find an action", "palette"),
      s(["Enter"], "Ctrl / ⌘ Enter", "Send your message", "compose"),
    ],
  },
];

const bindings: readonly Shortcut[] = shortcutGroups.flatMap((group) =>
  group.items.filter((item) => !item.display.startsWith("Ctrl")),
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
  "go:settings": "settings/appearance",
};
