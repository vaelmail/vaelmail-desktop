import { toast } from "sonner";
import { FolderSimpleIcon, TagIcon } from "@phosphor-icons/react";
import { useWorkspace } from "@/features/mail/workspace";
import {
  advancedSearchFields,
  joinAdvancedSearch,
  type splitAdvancedSearch,
} from "@/lib/mail/search";
import type { MailAction } from "@/lib/mail/types";
import { Button, Modal } from "@/ui/controls";
import { useMail } from "@/features/mailbox/context";
import { localInputValue, mailDate, snoozeChoices } from "@/lib/mail/date";
import { ShortcutHelp } from "./shortcut-help";
export type ActionModalKind = "move" | "label" | "snooze" | "delete";
export type JobModalState = {
  draftId: string;
  id: string;
  state: string;
  dueAt?: string;
  rejectedRecipients?: string[];
  recipientResultUnknown?: boolean;
};
export function AdvancedSearchModal({
  open,
  onClose,
  text,
  setText,
  fields,
  setFields,
  onSearch,
}: {
  open: boolean;
  onClose: () => void;
  text: string;
  setText: (value: string) => void;
  fields: ReturnType<typeof splitAdvancedSearch>["fields"];
  setFields: (
    update: (
      current: ReturnType<typeof splitAdvancedSearch>["fields"],
    ) => ReturnType<typeof splitAdvancedSearch>["fields"],
  ) => void;
  onSearch: (query: string) => void;
}) {
  const { data, request, refresh } = useMail();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Search"
      description="Fill in only what you remember."
    >
      <form
        className="wm-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSearch(joinAdvancedSearch(text, fields));
        }}
      >
        <label>
          Words
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        {advancedSearchFields.map((key) => (
          <label key={key}>
            {
              {
                from: "From",
                to: "To",
                subject: "Subject",
                before: "Before this day",
                after: "After this day",
              }[key]
            }
            <input
              type={["before", "after"].includes(key) ? "date" : "text"}
              value={fields[key]}
              onChange={(e) => setFields((s) => ({ ...s, [key]: e.target.value }))}
            />
          </label>
        ))}
        <p className="wm-muted">You can also type is:unread, has:attachment or in:archive.</p>
        <div className="wm-modal-actions">
          <Button
            onClick={() => {
              const saved = joinAdvancedSearch(text, fields);
              void request("saved-searches", "POST", {
                name: (saved || "Saved search").slice(0, 80),
                query: saved || "is:unread",
                order: data.resources["saved-searches"].length,
              })
                .then(refresh)
                .then(() => toast.success("Search saved"))
                .catch((e) => toast.error(e.message));
            }}
          >
            Save this search
          </Button>
          <Button type="submit" primary>
            Search
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function ShortcutsModal({
  open,
  onClose,
  go,
}: {
  open: boolean;
  onClose: () => void;
  go: (destination: string) => void;
}) {
  const { data } = useMail();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Keyboard shortcuts"
      description={
        data.mailbox.settings.shortcuts
          ? "Single keys do nothing while you type."
          : "Single-key shortcuts are turned off in Settings."
      }
    >
      <ShortcutHelp />
      <div className="wm-modal-actions">
        <Button
          onClick={() => {
            onClose();
            go("settings/shortcuts");
          }}
        >
          Shortcut settings
        </Button>
        <Button primary onClick={onClose}>
          Done
        </Button>
      </div>
    </Modal>
  );
}
export function ActionModal({
  kind,
  onClose,
  busy,
  runAction,
  go,
  snoozeTime,
  setSnoozeTime,
}: {
  kind: ActionModalKind | null;
  onClose: () => void;
  busy: boolean;
  runAction: (type: MailAction["type"], value?: string, ids?: string[]) => Promise<void>;
  go: (destination: string) => void;
  snoozeTime: string;
  setSnoozeTime: (value: string) => void;
}) {
  const { data } = useMail();
  return (
    <Modal
      open={!!kind}
      onClose={onClose}
      title={
        kind === "delete"
          ? "Delete this mail forever?"
          : kind === "snooze"
            ? "Remind me later"
            : kind === "move"
              ? "Move to folder"
              : "Add a label"
      }
      description={kind === "delete" ? "You can’t get it back." : undefined}
    >
      {kind === "move" || kind === "label" ? (
        <div className="wm-choice-list">
          {data.resources[kind === "move" ? "folders" : "labels"].map((r) => (
            <Button key={r.id} busy={busy} onClick={() => void runAction(kind, r.id)}>
              {kind === "move" ? <FolderSimpleIcon size={18} /> : <TagIcon size={18} />}
              {r.name}
            </Button>
          ))}
          <Button
            onClick={() => {
              onClose();
              go("settings/organization");
            }}
          >
            Folders and labels
          </Button>
        </div>
      ) : kind === "snooze" ? (
        <div className="wm-form">
          {kind === "snooze" &&
            snoozeChoices().map((choice) => (
              <Button
                key={choice.label}
                busy={busy}
                onClick={() => void runAction("snooze", choice.at.toISOString())}
              >
                {choice.label}
              </Button>
            ))}
          <label>
            Or choose a time
            <input
              type="datetime-local"
              min={kind === "snooze" ? localInputValue(new Date()) : undefined}
              value={snoozeTime}
              onChange={(e) => setSnoozeTime(e.target.value)}
            />
          </label>
          <p className="wm-muted">The mail comes back at that time, even while you are away.</p>
          <Button
            primary
            busy={busy}
            disabled={!snoozeTime}
            onClick={() => void runAction("snooze", new Date(snoozeTime).toISOString())}
          >
            Remind me then
          </Button>
        </div>
      ) : (
        <div className="wm-modal-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button danger busy={busy} onClick={() => void runAction("delete")}>
            Delete forever
          </Button>
        </div>
      )}
    </Modal>
  );
}
export function JobModal({
  job,
  onClose,
  clearSelection,
}: {
  job: JobModalState | null;
  onClose: () => void;
  clearSelection: () => void;
}) {
  const { data, request, refresh } = useMail();
  const due =
    job?.state === "scheduled" && job.dueAt
      ? mailDate(job.dueAt, "EEE d MMM 'at' HH:mm", data.mailbox.timezone)
      : "";
  return (
    <Modal
      open={!!job}
      onClose={() => {
        onClose();
        clearSelection();
      }}
      title={
        job?.state === "transport-unknown"
          ? "We are not sure it was delivered"
          : job?.state === "submitting"
            ? "Sending your message"
            : job?.state === "sent-copy-pending"
              ? "Saving your copy in Sent"
              : job?.state === "sent-partial"
                ? "Some addresses did not accept it"
                : job?.state === "sent"
                  ? "Your message was sent on"
                  : job?.state === "failed"
                    ? "Your message was not accepted"
                    : job?.state === "blocked"
                      ? "Sending is paused"
                      : job?.state === "scheduled"
                        ? "Waiting to be sent"
                        : "Your message is about to be sent"
      }
      description={
        job?.state === "transport-unknown"
          ? "We lost the answer from the mail server. We will check again without sending twice. Please don’t send another copy yet."
          : job?.state === "sent-copy-pending"
            ? "Your message was accepted. We are still saving your copy. This does not prove it reached the inbox."
            : ["sent", "sent-partial"].includes(job?.state || "")
              ? "The mail server accepted it. This does not prove it reached the inbox."
              : job?.state === "submitting"
                ? "Wait a moment. It can no longer be stopped."
                : due
                  ? "It will be sent on " + due + "."
                  : "Stop it to change the message or pick another time."
      }
    >
      <div className="wm-modal-actions">
        {job?.rejectedRecipients?.length ? (
          <p role="status">Not accepted: {job.rejectedRecipients.join(", ")}</p>
        ) : null}
        {job?.recipientResultUnknown ? (
          <p role="status">The message was accepted. We can’t tell you about each address.</p>
        ) : null}
        <Button onClick={onClose}>Close</Button>
        <Button
          primary
          disabled={!job || !["queued", "scheduled", "blocked", "failed"].includes(job.state)}
          onClick={() => {
            if (!job) return;
            void request<{
              id: string;
            }>("jobs/" + job.id + "/cancel", "POST", {})
              .then((d) => {
                useWorkspace.getState().openDraft(d.id);
                onClose();
                clearSelection();
                return refresh();
              })
              .catch((e) => toast.error(e.message));
          }}
        >
          Stop and edit
        </Button>
      </div>
    </Modal>
  );
}
