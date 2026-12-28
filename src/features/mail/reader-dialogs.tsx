import { useState } from "react";
import { toast } from "sonner";
import { useMail } from "@/features/mailbox/context";
import { mailDate } from "@/lib/mail/date";
import type { Attachment, Message } from "@/lib/mail/types";
import dynamic from "@/ui/dynamic";
import { Button, Modal } from "@/ui/controls";
import { senderChecks } from "./authenticity";
import { sizeText } from "./mail-text";

const AttachmentPreview = dynamic(
  () => import("./attachment-preview").then((m) => m.AttachmentPreview),
  { ssr: false, loading: () => <p role="status">Opening the file…</p> },
);

export function BlockSender({
  email,
  onClose,
  onBlocked,
}: {
  email: string;
  onClose: () => void;
  onBlocked: () => void;
}) {
  const { data, request } = useMail();
  const [busy, setBusy] = useState(false);
  const block = () => {
    setBusy(true);
    void request("rules", "POST", {
      name: "Block " + email,
      enabled: true,
      match: "all",
      conditions: [{ field: "from", value: email }],
      actions: [{ type: "spam", value: "" }],
      order: data.resources.rules.length,
    })
      .then(() => {
        toast.success(email + " is blocked");
        onClose();
        onBlocked();
      })
      .catch((e) => toast.error(e.message))
      .finally(() => setBusy(false));
  };
  return (
    <Modal
      open={!!email}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={"Block " + email + "?"}
      description="New mail from this address goes to Spam. This conversation moves there too. You can undo it in Settings, Mail, Rules."
    >
      <div className="wm-modal-actions">
        <Button disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button danger busy={busy} onClick={block}>
          Block this sender
        </Button>
      </div>
    </Modal>
  );
}

export function MessageDetails({
  message,
  onClose,
}: {
  message: Message | null;
  onClose: () => void;
}) {
  const { data } = useMail();
  const rows: [string, string][] = message
    ? [
        ["From", message.from.email],
        ["To", message.to.map((r) => r.email).join(", ")],
        ["Cc", message.cc.map((r) => r.email).join(", ") || "None"],
        ["Delivered to", message.deliveredTo || "Not given"],
        ["Date", mailDate(message.createdAt, "PPpp", data.mailbox.timezone)],
        ["Subject", message.subject || "(No subject)"],
        ["Message ID", message.mime?.messageId || "Not given"],
        ["Content type", message.mime?.contentType || "text/html; charset=utf-8"],
        ...(message.mime?.imported
          ? ([["Sender check", "Imported mail, not checked"]] as [string, string][])
          : senderChecks(message.authenticity)),
      ]
    : [];
  return (
    <Modal wide open={!!message} onClose={onClose} title="Message details">
      <dl className="wm-facts">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

export function FilePreview({ file, onClose }: { file: Attachment | null; onClose: () => void }) {
  return (
    <Modal
      wide
      open={!!file}
      onClose={onClose}
      title={file?.name || "File"}
      description={file ? sizeText(file.bytes) : undefined}
    >
      {file && (
        <>
          <AttachmentPreview key={file.id} file={file} />
          <div className="wm-modal-actions">
            <Button onClick={onClose}>Close</Button>
            <a
              className="wm-button primary"
              href={"/api/webmail/attachments/" + file.id}
              download={file.name}
            >
              Save
            </a>
          </div>
        </>
      )}
    </Modal>
  );
}
