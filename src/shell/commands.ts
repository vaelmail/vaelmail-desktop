import { useMemo } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import type { MailState } from "@/features/mailbox/context";
import { bridge } from "@/lib/bridge";
import { native } from "@/lib/bridge/invoke";
import { copyText } from "@/lib/copy-text";
import { setTextSize, useTextSize } from "@/lib/desktop/text-size";
import { encryptionQueryKey, encryptionStatus, lockMailbox } from "@/lib/encryption/api";
import { openUnlockPrompt, useMailboxLock } from "@/lib/encryption/lock-state";
import { useLayout } from "./layout";
import { focusSearch, useMailControls, useReaderView, type MailCommand } from "./mail-controls";
import { openPalette } from "./palette";
import { openHref, useDesktop } from "./store";

export type Command = {
  label: string;
  keys?: string;
  enabled?: boolean;
  checked?: boolean;
  hidden?: boolean;
  run: () => void;
};

const releases = "https://github.com/vaelmail/vaelmail-desktop/releases";
const external = (url: string) => () => void bridge.files.openExternal(url);
const page = (href: string) => () => void openHref(href);

export function useEncryptionState() {
  const status = useQuery({
    queryKey: encryptionQueryKey,
    queryFn: ({ signal }) => encryptionStatus(signal),
    staleTime: 60_000,
    retry: false,
  });
  return status.data?.state ?? "off";
}

export function toggleLock(locked: boolean): void {
  if (locked) openUnlockPrompt();
  else void lockMailbox().catch((error: Error) => toast.error(error.message));
}

export function copyAddress(address: string): void {
  void copyText(address).then(
    () => toast.success("Address copied"),
    () => toast.error("We could not copy it. Select the address and copy it yourself."),
  );
}

export function checkMail(mail: MailState): void {
  void bridge.realtime.reconnect();
  void mail.refresh().catch(() => toast.error("We could not check for mail. Try again."));
}

export function showMail(): void {
  const { windows, dispatch } = useDesktop.getState();
  if (windows.some((window) => window.id === "mail")) dispatch({ type: "activate", id: "mail" });
  else void openHref("/webmail/inbox");
}

export function useCommands(mail: MailState, mailShown: boolean, onSignOut: () => void) {
  const { controls, run } = useMailControls();
  const { plain, setPlain } = useReaderView();
  const layout = useLayout();
  const size = useTextSize();
  const locked = useMailboxLock((state) => state.locked);
  const encrypted = useEncryptionState() === "enabled";
  const { mailbox } = mail.data;
  const { settings } = mailbox;

  return useMemo(() => {
    const some = mailShown && controls.targets > 0;
    const open = mailShown && controls.open;
    const act = (command: MailCommand) => () => run(command);
    const reader = settings.reader === "full" ? "off" : layout.place;
    const place = (next: "right" | "below" | "off") => () => {
      if (next !== "off") layout.set({ place: next });
      const mode = next === "off" ? "full" : "split";
      if (settings.reader !== mode) void mail.setSettings({ reader: mode });
    };
    const bin = controls.view === "trash" || controls.view === "spam";

    return {
      compose: { label: "New message", keys: "mod+N", run: () => void mail.compose() },
      newAddress: { label: "New address…", run: page("/webmail/aliases?new=1") },
      refresh: { label: "Check for mail", keys: "F5", run: () => checkMail(mail) },
      print: { label: "Print…", keys: "mod+P", enabled: open, run: () => window.print() },
      lock: {
        label: locked ? "Unlock the mailbox…" : "Lock the mailbox",
        hidden: !encrypted && !locked,
        run: () => toggleLock(locked),
      },
      settings: { label: "Settings", keys: "mod+,", run: page("/webmail/settings/general") },
      signOut: { label: "Sign out", run: onSignOut },
      close: {
        label: "Close window",
        keys: "mod+W",
        run: () => {
          if (native) void getCurrentWindow().close();
        },
      },

      search: {
        label: "Search mail",
        keys: "mod+F",
        run: () => {
          showMail();
          requestAnimationFrame(focusSearch);
        },
      },
      detailedSearch: {
        label: "Search by sender, date…",
        run: () => {
          showMail();
          run("detailedSearch");
        },
      },
      palette: { label: "Find a command…", keys: "mod+K", run: openPalette },
      selectAll: {
        label: "Select all messages",
        enabled: mailShown && controls.sortable && !!controls.total,
        run: act("selectAll"),
      },
      clearSelection: { label: "Clear selection", enabled: some, run: act("clearSelection") },
      folders: {
        label: "Folders and labels…",
        run: page("/webmail/settings/mail?control=setting-folders"),
      },
      rules: { label: "Rules…", run: page("/webmail/settings/mail?control=setting-rules") },

      twoLines: {
        label: "Two lines per message",
        checked: settings.density !== "compact",
        run: () => void mail.setSettings({ density: "comfortable" }),
      },
      columns: {
        label: "One line, in columns",
        checked: settings.density === "compact",
        run: () => void mail.setSettings({ density: "compact" }),
      },
      previews: {
        label: "Show the first words",
        checked: settings.previews,
        run: () => void mail.setSettings({ previews: !settings.previews }),
      },
      readerRight: {
        label: "Message on the right",
        checked: reader === "right",
        run: place("right"),
      },
      readerBelow: {
        label: "Message below the list",
        checked: reader === "below",
        run: place("below"),
      },
      readerOff: { label: "Message on its own", checked: reader === "off", run: place("off") },
      folderPane: {
        label: "Folder pane",
        keys: "mod+\\",
        checked: !layout.foldersHidden,
        run: () => layout.set({ foldersHidden: !layout.foldersHidden }),
      },
      newest: {
        label: "Newest first",
        checked: controls.sort === "newest",
        enabled: mailShown && controls.sortable,
        run: act("newest"),
      },
      oldest: {
        label: "Oldest first",
        checked: controls.sort === "oldest",
        enabled: mailShown && controls.sortable,
        run: act("oldest"),
      },
      unreadOnly: {
        label: "Only unread mail",
        checked: controls.unreadOnly,
        enabled: mailShown && controls.sortable,
        run: act("unreadOnly"),
      },
      formatted: {
        label: "Formatted",
        checked: !plain,
        enabled: open,
        run: () => setPlain(false),
      },
      plain: { label: "Plain text", checked: plain, enabled: open, run: () => setPlain(true) },
      textNormal: { label: "Normal", checked: size === "normal", run: () => setTextSize("normal") },
      textLarge: { label: "Large", checked: size === "large", run: () => setTextSize("large") },
      textXl: { label: "Extra large", checked: size === "xl", run: () => setTextSize("xl") },
      dark: {
        label: "Dark",
        checked: settings.theme === "dark",
        run: () => void mail.setSettings({ theme: "dark" }),
      },
      light: {
        label: "Light",
        checked: settings.theme === "light",
        run: () => void mail.setSettings({ theme: "light" }),
      },
      system: {
        label: "Same as my computer",
        checked: settings.theme === "system",
        run: () => void mail.setSettings({ theme: "system" }),
      },

      reply: { label: "Reply", keys: "R", enabled: open, run: act("reply") },
      replyAll: { label: "Reply all", keys: "A", enabled: open, run: act("replyAll") },
      forward: { label: "Forward", keys: "F", enabled: open, run: act("forward") },
      archive: {
        label: "Archive",
        keys: "E",
        enabled: some && controls.view !== "archive",
        run: act("archive"),
      },
      trash: bin
        ? { label: "Delete forever…", keys: "Del", enabled: some, run: act("delete") }
        : { label: "Delete", keys: "Del", enabled: some, run: act("trash") },
      restore: {
        label: "Move to Inbox",
        enabled: some && controls.view !== "inbox",
        run: act("restore"),
      },
      move: { label: "Move to folder…", keys: "V", enabled: some, run: act("move") },
      labels: { label: "Add a label…", keys: "L", enabled: some, run: act("label") },
      later: {
        label: "Remind me later…",
        keys: "B",
        enabled: some && !bin,
        run: act("later"),
      },
      read: {
        label: controls.unread ? "Mark as read" : "Mark as unread",
        keys: controls.unread ? "Shift+I" : "Shift+U",
        enabled: some,
        run: act("read"),
      },
      star: {
        label: controls.starred ? "Remove star" : "Add star",
        keys: "S",
        enabled: some,
        run: act("star"),
      },
      spam: {
        label: "Mark as spam",
        keys: "!",
        enabled: some && controls.view !== "spam",
        run: act("spam"),
      },
      block: { label: "Block this sender…", enabled: open, run: act("block") },
      saveFile: { label: "Save as a file…", enabled: open, run: act("saveFile") },
      details: { label: "Message details", enabled: open, run: act("details") },

      copyMain: { label: "Copy my address", run: () => copyAddress(mailbox.address) },
      pause: {
        label: controls.address ? `Pause ${controls.address}…` : "Pause this address…",
        enabled: open && !!controls.address,
        run: act("pause"),
      },
      addresses: { label: "All addresses", keys: "mod+2", run: page("/webmail/aliases") },
      contacts: { label: "Contacts", keys: "mod+3", run: page("/webmail/contacts") },
      mail: { label: "Mail", keys: "mod+1", run: showMail },

      shortcuts: { label: "Keyboard shortcuts", keys: "?", run: openShortcuts },
      help: { label: "Help on vaelmail.com", run: external("https://vaelmail.com/faq") },
      news: { label: "What is new", run: external(releases) },
      updates: {
        label: "Look for updates…",
        run: page("/webmail/settings/computer?control=setting-version"),
      },
      about: { label: "About VaelMail", run: page("/desktop/about") },
    } satisfies Record<string, Command>;
  }, [
    mail,
    mailShown,
    controls,
    run,
    plain,
    setPlain,
    layout,
    size,
    locked,
    encrypted,
    settings,
    mailbox.address,
    onSignOut,
  ]);
}

export type Commands = ReturnType<typeof useCommands>;
export type CommandId = keyof Commands;

export function openShortcuts(): void {
  window.dispatchEvent(new Event("vael:shortcuts"));
}

export type MenuEntry = CommandId | "-" | { label: string; items: (CommandId | "-")[] };

export const menus: { label: string; items: MenuEntry[] }[] = [
  {
    label: "File",
    items: [
      "compose",
      "newAddress",
      "-",
      "refresh",
      "print",
      "-",
      "settings",
      "-",
      "lock",
      "signOut",
      "close",
    ],
  },
  {
    label: "Edit",
    items: [
      "selectAll",
      "clearSelection",
      "-",
      "search",
      "detailedSearch",
      "palette",
      "-",
      "folders",
      "rules",
    ],
  },
  {
    label: "View",
    items: [
      "twoLines",
      "columns",
      "previews",
      "-",
      "readerRight",
      "readerBelow",
      "readerOff",
      "folderPane",
      "-",
      { label: "Sort", items: ["newest", "oldest", "-", "unreadOnly"] },
      { label: "Message text", items: ["formatted", "plain"] },
      { label: "Text size", items: ["textNormal", "textLarge", "textXl"] },
      { label: "Colours", items: ["dark", "light", "system"] },
    ],
  },
  {
    label: "Message",
    items: [
      "reply",
      "replyAll",
      "forward",
      "-",
      "archive",
      "trash",
      "restore",
      "move",
      "labels",
      "later",
      "-",
      "read",
      "star",
      "spam",
      "block",
      "-",
      "saveFile",
      "details",
    ],
  },
  {
    label: "Address",
    items: ["newAddress", "copyMain", "-", "pause", "-", "addresses", "contacts"],
  },
  {
    label: "Help",
    items: ["shortcuts", "help", "-", "news", "updates", "about"],
  },
];
