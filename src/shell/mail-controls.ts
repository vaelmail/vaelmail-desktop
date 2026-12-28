import { create } from "zustand";

export type MailCommand =
  | "reply"
  | "replyAll"
  | "forward"
  | "archive"
  | "trash"
  | "spam"
  | "restore"
  | "delete"
  | "move"
  | "label"
  | "later"
  | "read"
  | "star"
  | "block"
  | "details"
  | "saveFile"
  | "pause"
  | "selectAll"
  | "clearSelection"
  | "newest"
  | "oldest"
  | "unreadOnly"
  | "detailedSearch";

export type MailControls = {
  view: string;
  title: string;
  total: number | null;
  targets: number;
  open: boolean;
  unread: boolean;
  starred: boolean;
  sortable: boolean;
  sort: "newest" | "oldest";
  unreadOnly: boolean;
  query: string;
  address: string | null;
  panes: "right" | "below" | "single";
};

type Store = {
  controls: MailControls;
  run: (command: MailCommand) => void;
};

export const idleControls: MailControls = {
  view: "inbox",
  title: "Inbox",
  total: null,
  targets: 0,
  open: false,
  unread: false,
  starred: false,
  sortable: true,
  sort: "newest",
  unreadOnly: false,
  query: "",
  address: null,
  panes: "single",
};

export const useMailControls = create<Store>(() => ({
  controls: idleControls,
  run: () => undefined,
}));

type ReaderView = { thread: string | null; plain: boolean; setPlain: (plain: boolean) => void };

export const useReaderView = create<ReaderView>((set) => ({
  thread: null,
  plain: false,
  setPlain: (plain) => set({ plain }),
}));

export function focusSearch(): void {
  document.getElementById("mail-search")?.focus();
}
