import { memo, type MouseEvent } from "react";
import { ContextMenu } from "@base-ui/react/context-menu";
import { ClockIcon, PaperclipIcon, StarIcon } from "@phosphor-icons/react";
import { openUnlockPrompt } from "@/lib/encryption/lock-state";
import { mailDate, rowDate } from "@/lib/mail/date";
import type { Label, MailItem } from "@/lib/mail/types";
import { threadType } from "@/shell/mail-drop";
import type { MenuEntry } from "@/ui/controls";
import { CodeCopy } from "./code-copy";
import { trackingText } from "./tracking";

const stateText: Partial<Record<NonNullable<MailItem["status"]>, string>> = {
  blocked: "Paused",
  failed: "Not sent",
  submitting: "Sending",
  "sent-copy-pending": "Sent, saving your copy",
  "sent-partial": "Some addresses refused it",
  sent: "Sent on",
  "transport-unknown": "Not sure it arrived",
};

type Props = {
  item: MailItem;
  labels: Label[];
  actions: MenuEntry[];
  address: string | null;
  targetCount: number;
  active: boolean;
  selected: boolean;
  timezone: string;
  showPreview: boolean;
  onOpen: () => void;
  onSelect: (range: boolean) => void;
};

export const MailRow = memo(function MailRow({
  item,
  labels,
  actions,
  address,
  targetCount,
  active,
  selected,
  timezone,
  showPreview,
  onOpen,
  onSelect,
}: Props) {
  const date = item.dueAt || item.createdAt;
  const state = item.status && stateText[item.status];
  const code = item.locked ? undefined : item.detectedCode;
  const bare =
    !state &&
    !item.tracking &&
    !item.labelIds.length &&
    !item.dueAt &&
    !item.attachmentCount &&
    !item.starred &&
    !address;
  const sender = item.locked ? "Locked" : item.sender.name || item.sender.email || "Draft";

  const click = (event: MouseEvent) => {
    if (item.locked) openUnlockPrompt();
    else if (item.threadId && (event.ctrlKey || event.metaKey || event.shiftKey)) {
      event.preventDefault();
      onSelect(event.shiftKey);
    } else onOpen();
  };

  return (
    <ContextMenu.Root
      onOpenChange={(open, details) => {
        if (open && !item.threadId) details.cancel();
      }}
    >
      <ContextMenu.Trigger
        render={<div />}
        draggable={!!item.threadId}
        onDragStart={(event) => {
          if (!item.threadId) return;
          event.dataTransfer.setData(threadType, item.threadId);
          event.dataTransfer.effectAllowed = "move";
        }}
        className="wm-mail-row"
        data-unread={item.unread || undefined}
        data-active={active || undefined}
        data-selected={selected || undefined}
        data-code={!!code || undefined}
        data-bare={bare || undefined}
      >
        <button
          type="button"
          className="wm-mail-hit"
          aria-current={active ? "true" : undefined}
          aria-pressed={selected || undefined}
          onClick={click}
        >
          <span className="wm-mail-mark">
            {item.unread && <span className="sr-only">Unread. </span>}
          </span>
          <span className="wm-mail-sender" title={item.locked ? undefined : item.sender.email}>
            {sender}
            {item.messageCount > 1 && (
              <small aria-label={item.messageCount + " messages"}> {item.messageCount}</small>
            )}
          </span>
          <time dateTime={date} title={mailDate(date, "PPpp", timezone)}>
            {rowDate(date, timezone)}
          </time>
          <span className="wm-mail-subject">
            <span>
              {item.locked ? "Locked message. Unlock to read." : item.subject || "(No subject)"}
            </span>
            {showPreview && !item.locked && item.preview && (
              <span className="wm-mail-preview">{item.preview}</span>
            )}
          </span>
          <span className="wm-mail-end">
            {state && <span className="wm-mail-state">{state}</span>}
            {item.tracking && <span className="wm-mail-state">{trackingText(item.tracking)}</span>}
            {item.labelIds.map((id) => {
              const label = labels.find((entry) => entry.id === id);
              return label && <i key={id} className={"wm-dot " + label.color} title={label.name} />;
            })}
            {item.dueAt && <ClockIcon size={14} aria-label="Scheduled" />}
            {item.attachmentCount > 0 && <PaperclipIcon size={14} aria-label="Has files" />}
            {item.starred && <StarIcon size={14} weight="fill" aria-label="Starred" />}
            {address && (
              <span className="wm-mail-address" title={"To " + item.deliveredTo}>
                {address}
              </span>
            )}
          </span>
        </button>
        {code && <CodeCopy compact code={code} />}
      </ContextMenu.Trigger>
      {item.threadId && (
        <ContextMenu.Portal>
          <ContextMenu.Positioner className="wm-menu-positioner">
            <ContextMenu.Popup className="wm-menu">
              {targetCount > 1 && (
                <div className="wm-context-count">{targetCount} messages selected</div>
              )}
              {actions.map((entry) => (
                <ContextMenu.Item
                  key={entry.label}
                  className={"wm-menu-item" + (entry.danger ? " danger" : "")}
                  disabled={entry.disabled}
                  onClick={entry.action}
                >
                  {entry.label}
                </ContextMenu.Item>
              ))}
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      )}
    </ContextMenu.Root>
  );
});
