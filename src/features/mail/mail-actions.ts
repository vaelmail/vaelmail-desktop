import type { MailAction, MailItem } from "@/lib/mail/types";
import type { MenuEntry } from "@/ui/controls";
type OrganizeAction = "move" | "label" | "snooze" | "delete";
export function mailActions({
  items,
  view,
  busy,
  run,
  organize,
}: {
  items: Pick<MailItem, "unread" | "starred">[];
  view: string;
  busy: boolean;
  run: (type: MailAction["type"]) => void;
  organize: (type: OrganizeAction) => void;
}): MenuEntry[] {
  const unread = items.some((item) => item.unread),
    starred = items.every((item) => item.starred);
  const bin = view === "trash" || view === "spam";
  const entries: (MenuEntry | false)[] = [
    {
      label: unread ? "Mark as read" : "Mark as unread",
      action: () => run(unread ? "read" : "unread"),
    },
    {
      label: starred ? "Remove star" : "Add star",
      action: () => run(starred ? "unstar" : "star"),
    },
    view !== "archive" && { label: "Archive", action: () => run("archive") },
    view !== "trash" && { label: "Move to trash", action: () => run("trash"), danger: true },
    { label: "Move to folder", action: () => organize("move") },
    { label: "Add label", action: () => organize("label") },
    !bin && { label: "Remind me later", action: () => organize("snooze") },
    view !== "inbox" && { label: "Move to inbox", action: () => run("restore") },
    view !== "spam" && { label: "Mark as spam", action: () => run("spam") },
    bin && { label: "Delete forever", action: () => organize("delete"), danger: true },
  ];
  return entries.flatMap((entry) => (entry ? [{ ...entry, disabled: busy }] : []));
}
