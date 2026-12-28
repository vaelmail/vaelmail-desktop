import { Popover } from "@base-ui/react/popover";
import { useQuery } from "@tanstack/react-query";
import { connectionLabel, useConnection } from "@/features/connection/store";
import { sizeText, count } from "@/features/mail/mail-text";
import type { MailState } from "@/features/mailbox/context";
import { outboxMarker, useNetworkOnline } from "@/features/mailbox/outbox";
import { VerificationStatus } from "@/features/verification/verification-dialog";
import { bridge } from "@/lib/bridge";
import { applications } from "@/lib/desktop/registry";
import { useMailboxLock } from "@/lib/encryption/lock-state";
import { mailDate } from "@/lib/mail/date";
import { Button } from "@/ui/controls";
import { checkMail, toggleLock, useEncryptionState } from "./commands";
import { raiseDraft, useDrafts } from "./drafts";
import { useMailControls } from "./mail-controls";
import { openHref } from "./store";

const explain = {
  connected: "New mail shows up the moment it arrives.",
  connecting: "Opening a live line to your mailbox.",
  polling: "The live line is down, so VaelMail asks for new mail now and then.",
  offline: "You see the mail saved on this computer. New mail comes when the connection is back.",
};

function Connection({ mail }: { mail: MailState }) {
  const status = useConnection((state) => state.status);
  const online = useConnection((state) => state.online);
  const label = connectionLabel({ status, online });
  const state = online ? status : "offline";
  const waiting = useQuery({
    queryKey: ["outbox", mail.data.mailbox.id],
    queryFn: async () => {
      const records = await bridge.recovery.list(mail.data.mailbox.id);
      return records.filter((record) => record.key.includes(outboxMarker)).length;
    },
    refetchInterval: 15_000,
    staleTime: 0,
  });
  const checked =
    mail.lastSync && state !== "offline"
      ? mailDate(new Date(mail.lastSync).toISOString(), "HH:mm", mail.data.mailbox.timezone)
      : "";
  return (
    <Popover.Root>
      <Popover.Trigger
        className="vx-status-item vx-connection"
        data-state={state}
        aria-label={`Connection: ${label}`}
      >
        {mail.refreshing ? "Checking for mail…" : label}
        {!mail.refreshing && checked && state === "connected" && `, ${checked}`}
        {!!waiting.data && `, ${count(waiting.data, "message")} waiting to be sent`}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" align="end" sideOffset={4} className="wm-menu-positioner">
          <Popover.Popup className="vx-popover" aria-label="Connection">
            <strong>{label}</strong>
            <p>{explain[state]}</p>
            <Button onClick={() => checkMail(mail)}>Check now</Button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function StatusBar({ mail, mailShown }: { mail: MailState; mailShown: boolean }) {
  const { title, total, targets } = useMailControls((state) => state.controls);
  const online = useNetworkOnline();
  const locked = useMailboxLock((state) => state.locked);
  const encryption = useEncryptionState();
  const { aside, replies } = useDrafts(mailShown);
  const unread = mail.data.counts.inbox ?? 0;
  const { used, limit } = mail.data.storage;
  const summary = !mailShown
    ? count(unread, "unread message")
    : targets > 1
      ? `${targets} selected`
      : total === null
        ? title
        : `${title}: ${count(total, "message")}${title === "Inbox" ? `, ${unread} unread` : ""}`;

  return (
    <footer className="vx-status" data-offline={!online || undefined}>
      <span className="vx-status-item" role="status">
        {summary}
      </span>
      {aside.map((draft) => (
        <button
          key={draft.id}
          type="button"
          className="vx-status-item vx-status-draft"
          title="Open this draft again"
          onClick={() => raiseDraft(draft, replies[draft.instanceId ?? ""])}
        >
          Draft: {draft.title ?? applications.compose.title}
        </button>
      ))}
      <span className="vx-status-space" />
      <VerificationStatus />
      <Connection mail={mail} />
      {(encryption !== "off" || locked) && (
        <button
          type="button"
          className="vx-status-item vx-lock"
          data-locked={locked || undefined}
          title={locked ? "Unlock the mailbox" : "Lock the mailbox"}
          onClick={() => toggleLock(locked)}
        >
          {locked ? "Mailbox locked" : "Mailbox unlocked"}
        </button>
      )}
      <button
        type="button"
        className="vx-status-item"
        title="Storage and plan"
        onClick={() => void openHref("/webmail/settings/storage")}
      >
        {sizeText(used)} of {sizeText(limit)}
      </button>
    </footer>
  );
}
