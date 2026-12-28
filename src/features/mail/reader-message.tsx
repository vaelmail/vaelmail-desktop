import { DotsThreeIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useMail } from "@/features/mailbox/context";
import { bridge } from "@/lib/bridge";
import { detectPgp } from "@/lib/encryption/pgp-mime";
import { sendersOf } from "@/lib/mail/alias-senders";
import { download } from "@/lib/mail/client";
import { mailDate } from "@/lib/mail/date";
import type { Alias, Attachment, Message } from "@/lib/mail/types";
import { useNextTheme as useTheme } from "@/lib/theme";
import dynamic from "@/ui/dynamic";
import { Dropdown } from "@/ui/controls";
import { SecondSender, useAliasSenders } from "./alias-watch";
import { SenderWarning } from "./authenticity";
import { CodeCopy } from "./code-copy";
import { sizeText } from "./mail-text";
import { MessageContent } from "./message-content";

const PgpMessage = dynamic(() => import("./pgp-message").then((m) => m.PgpMessage), {
  ssr: false,
  loading: () => <p role="status">Opening the locked message…</p>,
});

export type ReplyMode = "reply" | "all" | "forward";

const attachmentPath = (id: string) => "/api/webmail/attachments/" + id;

export function saveMessage(message: Message): void {
  download("/api/webmail/messages/" + message.id + "/source", "message.eml");
}

export function useAlias(address: string): Alias | undefined {
  const { data } = useMail();
  return data.resources.aliases.find((item) => item.address === address.toLowerCase());
}

function DeliveredTo({ message, onPause }: { message: Message; onPause: (alias: Alias) => void }) {
  const alias = useAlias(message.deliveredTo);
  const senders = useAliasSenders(!!alias);
  const from = message.from.email.split("@").at(-1)?.toLowerCase() ?? "";
  const others = (sendersOf(senders, message.deliveredTo)?.senders ?? [])
    .map((sender) => sender.domain)
    .filter((domain) => domain !== from && !from.endsWith("." + domain));
  if (message.direction === "outgoing") {
    return <p className="wm-delivered">to {message.to.map((r) => r.email).join(", ")}</p>;
  }
  return (
    <p className="wm-delivered">
      to{" "}
      <span translate="no">{message.deliveredTo || message.to.map((r) => r.email).join(", ")}</span>
      {others.length > 0 &&
        `, also used by ${others[0]}${others.length > 1 ? ` and ${others.length - 1} more` : ""}`}
      {alias?.enabled && (
        <button type="button" className="wm-link" onClick={() => onPause(alias)}>
          Pause this address
        </button>
      )}
      {alias && !alias.enabled && " (paused)"}
    </p>
  );
}

function Files({
  files,
  onPreview,
}: {
  files: Attachment[];
  onPreview: (file: Attachment) => void;
}) {
  if (!files.length) return null;
  return (
    <ul className="wm-files" aria-label="Files">
      {files.map((file) => (
        <li
          key={file.id}
          draggable
          title="Drag it somewhere to save it"
          onPointerDown={() =>
            void bridge.files.stageAttachment(attachmentPath(file.id), file.name).catch(() => null)
          }
          onDragStart={(event) => {
            event.preventDefault();
            void bridge.files.dragAttachment(attachmentPath(file.id), file.name).catch(() => {
              toast.error("We could not drag this file. Use Save instead.");
            });
          }}
        >
          <button type="button" className="wm-file-name" onClick={() => onPreview(file)}>
            {file.name}
          </button>
          <span>{sizeText(file.bytes)}</span>
          <button type="button" className="wm-link" onClick={() => onPreview(file)}>
            Open
          </button>
          <button
            type="button"
            className="wm-link"
            onClick={() => download(attachmentPath(file.id), file.name)}
          >
            Save
          </button>
        </li>
      ))}
    </ul>
  );
}

function Relay({ message }: { message: Message }) {
  const relay = message.relayAcceptance;
  if (!relay) return null;
  return (
    <div role="status" className="wm-muted">
      <p>The mail server accepted it. This does not prove it reached the inbox.</p>
      {relay.rejectedRecipients.length > 0 && (
        <p>Not accepted: {relay.rejectedRecipients.join(", ")}</p>
      )}
      {relay.recipientResultUnknown && <p>We can’t tell you about each address.</p>}
    </div>
  );
}

export function ReaderMessage({
  message: m,
  index,
  collapsed,
  single,
  files,
  onToggle,
  onReply,
  onPreview,
  onDetails,
  onPause,
}: {
  message: Message;
  index: number;
  collapsed: boolean;
  single: boolean;
  files: Attachment[];
  onToggle: () => void;
  onReply: (mode: ReplyMode) => void;
  onPreview: (file: Attachment) => void;
  onDetails: () => void;
  onPause: (alias: Alias) => void;
}) {
  const { data, request } = useMail();
  const { resolvedTheme } = useTheme();
  const { mailbox } = data;
  const light = resolvedTheme === "light";
  const locked = detectPgp({ contentType: m.mime?.contentType, text: m.text });
  const name = m.from.name || m.from.email;
  const who = (
    <>
      <strong>{name}</strong>
      {collapsed ? (
        <span>{locked ? "Encrypted message" : m.text.trim().slice(0, 160)}</span>
      ) : (
        m.from.name && <span>{m.from.email}</span>
      )}
    </>
  );

  return (
    <article className="wm-message" data-collapsed={collapsed || undefined}>
      <header className="wm-message-heading">
        {single ? (
          <div className="wm-sender">{who}</div>
        ) : (
          <button type="button" className="wm-sender" onClick={onToggle} aria-expanded={!collapsed}>
            {who}
          </button>
        )}
        <time dateTime={m.createdAt}>
          {mailDate(m.createdAt, "EEE d MMM, HH:mm", mailbox.timezone)}
        </time>
        <Dropdown
          label={`More for this message from ${name}`}
          items={[
            { label: "Reply", action: () => onReply("reply") },
            { label: "Reply all", action: () => onReply("all") },
            { label: "Forward", action: () => onReply("forward") },
            { label: "Message details", action: onDetails },
            { label: "Save as a file", action: () => saveMessage(m) },
            {
              label: "Add sender to contacts",
              action: () =>
                void request("contacts", "POST", {
                  name: m.from.name || "",
                  emails: [m.from.email],
                  notes: "",
                  favorite: false,
                  order: data.resources.contacts.length,
                })
                  .then(() => toast.success("Contact saved"))
                  .catch((e) => toast.error(e.message)),
            },
          ]}
        >
          <DotsThreeIcon size={16} />
        </Dropdown>
        {!collapsed && <DeliveredTo message={m} onPause={onPause} />}
      </header>
      {!collapsed && (
        <>
          <SenderWarning authenticity={m.authenticity} from={m.from.email} />
          <div className="wm-message-body" style={{ fontSize: mailbox.settings.bodySize }}>
            <Relay message={m} />
            {m.detectedCode && m.detectedCode.messageId === m.id && (
              <CodeCopy code={m.detectedCode} />
            )}
            <SecondSender
              to={m.deliveredTo}
              from={m.from.email}
              onPause={() => {
                const alias = data.resources.aliases.find(
                  (item) => item.address === m.deliveredTo.toLowerCase(),
                );
                if (alias) onPause(alias);
              }}
            />
            {locked ? (
              <PgpMessage
                key={mailbox.id + mailbox.generation + m.id}
                message={m}
                index={index}
                light={light}
              />
            ) : (
              <MessageContent
                key={[
                  mailbox.id,
                  mailbox.generation,
                  m.threadId,
                  m.id,
                  m.imageVersion,
                  mailbox.settings.images,
                  mailbox.settings.blockTrackingPixels,
                  mailbox.settings.stripTrackingLinks,
                  mailbox.settings.warnSuspiciousLinks,
                ].join()}
                message={m}
                index={index}
                light={light}
              />
            )}
          </div>
          <Files files={files} onPreview={onPreview} />
        </>
      )}
    </article>
  );
}
