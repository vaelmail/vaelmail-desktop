import { memo } from "react";
import { ContextMenu } from "@base-ui/react/context-menu";
import {
  ArchiveIcon,
  ClockIcon,
  DotsThreeIcon,
  EnvelopeSimpleIcon,
  EnvelopeSimpleOpenIcon,
  LockSimpleIcon,
  PaperclipIcon,
  StarIcon,
  TimerIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { openUnlockPrompt } from "@/lib/encryption/lock-state";
import { mailDate } from "@/lib/mail/date";
import type { Label, MailAction, MailItem } from "@/lib/mail/types";
import { threadType } from "@/shell/mail-drop";
import { Dropdown, IconButton, type MenuEntry } from "@/ui/controls";
import { CodeCopy } from "./code-copy";
import { SenderIcon } from "./sender-icon";
import { TrackingBadge } from "./tracking";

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
  targetCount: number;
  active: boolean;
  selected: boolean;
  timezone: string;
  showPreview: boolean;
  onSelect: (selected: boolean, range: boolean) => void;
  onOpen: () => void;
  onStar: () => void;
  onQuick: (type: MailAction["type"]) => void;
  onSnooze: () => void;
};

function QuickActions({ item, onQuick, onSnooze }: Pick<Props, "item" | "onQuick" | "onSnooze">) {
  return (
    <span className="wm-row-quick">
      {item.folder !== "archive" && (
        <IconButton label="Archive" onClick={() => onQuick("archive")}>
          <ArchiveIcon size={16} />
        </IconButton>
      )}
      {item.folder !== "trash" && (
        <IconButton label="Move to trash" onClick={() => onQuick("trash")}>
          <TrashIcon size={16} />
        </IconButton>
      )}
      <IconButton label="Remind me later" onClick={onSnooze}>
        <TimerIcon size={16} />
      </IconButton>
      <IconButton
        label={item.unread ? "Mark as read" : "Mark as unread"}
        onClick={() => onQuick(item.unread ? "read" : "unread")}
      >
        {item.unread ? <EnvelopeSimpleOpenIcon size={16} /> : <EnvelopeSimpleIcon size={16} />}
      </IconButton>
    </span>
  );
}

export const MailRow = memo(function MailRow({
  item,
  labels,
  actions,
  targetCount,
  active,
  selected,
  timezone,
  showPreview,
  onSelect,
  onOpen,
  onStar,
  onQuick,
  onSnooze,
}: Props) {
  const date = item.dueAt || item.createdAt;
  const day = (value: string) => mailDate(value, "yyyy-MM-dd", timezone);
  const today = day(date) === day(new Date().toISOString());
  const state = item.status && stateText[item.status];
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
      >
        {item.threadId && (
          <label className="wm-row-side">
            <input
              type="checkbox"
              aria-label={
                "Select " +
                (item.locked ? "locked message" : item.subject || "message with no subject")
              }
              checked={selected}
              onChange={(event) =>
                onSelect(
                  event.target.checked,
                  "shiftKey" in event.nativeEvent && (event.nativeEvent as MouseEvent).shiftKey,
                )
              }
            />
          </label>
        )}
        <button
          type="button"
          className="wm-mail-hit"
          aria-current={active ? "true" : undefined}
          onClick={item.locked ? openUnlockPrompt : onOpen}
        >
          {item.locked ? (
            <span className="wm-sender-icon" aria-hidden>
              <LockSimpleIcon size={16} />
            </span>
          ) : (
            <SenderIcon sender={item.sender} messageId={item.messageId} />
          )}
          {item.unread && <span className="sr-only">Unread. </span>}
          <span className="wm-mail-copy">
            <span className="wm-mail-top">
              <span className="wm-mail-sender" title={item.locked ? undefined : item.sender.email}>
                {item.locked ? "Locked" : item.sender.name || item.sender.email || "Draft"}
              </span>
              {item.messageCount > 1 && (
                <small aria-label={item.messageCount + " messages"}>{item.messageCount}</small>
              )}
              <time dateTime={date} title={mailDate(date, "PPpp", timezone)}>
                {mailDate(date, today ? "HH:mm" : "MMM d", timezone)}
              </time>
            </span>
            <span className="wm-mail-subject">
              <span>
                {item.locked ? "Locked message. Unlock to read." : item.subject || "(No subject)"}
              </span>
              {item.tracking && <TrackingBadge tracking={item.tracking} />}
              {item.attachmentCount > 0 && <PaperclipIcon size={13} aria-label="Has attachments" />}
              {item.dueAt && <ClockIcon size={13} aria-label="Scheduled" />}
              {state && <span className="wm-mail-state">{state}</span>}
              {item.labelIds.map((id) => {
                const label = labels.find((entry) => entry.id === id);
                return (
                  label && <i key={id} className={"wm-dot " + label.color} title={label.name} />
                );
              })}
            </span>
            {showPreview && !item.locked && item.preview && (
              <span className="wm-mail-preview">{item.preview}</span>
            )}
          </span>
        </button>
        {item.detectedCode && <CodeCopy compact code={item.detectedCode} />}
        {item.threadId && (
          <span className="wm-row-end">
            <QuickActions item={item} onQuick={onQuick} onSnooze={onSnooze} />
            <Dropdown label="Message actions" className="wm-row-menu" items={actions}>
              <DotsThreeIcon size={18} />
            </Dropdown>
            <IconButton
              label={item.starred ? "Remove star" : "Add star"}
              className={"wm-row-star" + (item.starred ? " starred" : "")}
              aria-pressed={item.starred}
              onClick={onStar}
            >
              <StarIcon weight={item.starred ? "fill" : "regular"} size={16} />
            </IconButton>
          </span>
        )}
      </ContextMenu.Trigger>
      {item.threadId && (
        <ContextMenu.Portal>
          <ContextMenu.Positioner className="wm-menu-positioner">
            <ContextMenu.Popup className="wm-menu">
              <div className="wm-context-count">
                {targetCount} {targetCount === 1 ? "message" : "messages"}
              </div>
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
