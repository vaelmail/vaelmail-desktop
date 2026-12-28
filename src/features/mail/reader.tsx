import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMail } from "@/features/mailbox/context";
import { isMailboxLockedFailure, openUnlockPrompt } from "@/lib/encryption/lock-state";
import { detectPgp } from "@/lib/encryption/pgp-mime";
import { ApiError } from "@/lib/mail/client";
import { mailDate } from "@/lib/mail/date";
import { mailScope, threadOptions } from "@/lib/mail/queries";
import { replySubject } from "@/lib/mail/reply-subject";
import type { Alias, Attachment, MailAction, Message, Recipient } from "@/lib/mail/types";
import { useReaderView } from "@/shell/mail-controls";
import { Button, Empty, Failure, Loading } from "@/ui/controls";
import { loadError } from "./mail-text";
import { PauseAddress } from "./pause-address";
import { BlockSender, FilePreview, MessageDetails } from "./reader-dialogs";
import { ReaderMessage, saveMessage, type ReplyMode } from "./reader-message";

export type ReaderCommands = {
  reply: () => void;
  replyAll: () => void;
  forward: () => void;
  block: () => void;
  details: () => void;
  saveFile: () => void;
  pause: () => void;
  address: string | null;
  starred: boolean;
};

export function Reader({
  id,
  back,
  backLabel,
  action,
  onCommands,
  active = true,
}: {
  id: string;
  back?: () => void;
  backLabel: string;
  action: (type: MailAction["type"], value?: string, ids?: string[]) => Promise<void>;
  onCommands?: (commands: ReaderCommands | null) => void;
  active?: boolean;
}) {
  const { data, request, compose, refresh } = useMail(),
    [details, setDetails] = useState<Message | null>(null),
    [expanded, setExpanded] = useState<string[]>([]),
    [preview, setPreview] = useState<Attachment | null>(null),
    [blocking, setBlocking] = useState(""),
    [pausing, setPausing] = useState<Alias | null>(null);
  const { mailbox, resources } = data;
  const q = useQuery({
    ...threadOptions(mailScope(mailbox.id, mailbox.generation), id),
    enabled: active,
  });

  useEffect(() => useReaderView.setState({ thread: id, plain: false }), [id]);

  const marked = useRef(new Set<string>());
  useEffect(() => {
    const messages = q.data?.messages;
    if (!active || !messages || !mailbox.settings.markRead) return;
    const fresh = messages.filter(
      (m) => m.direction === "incoming" && !m.read && !marked.current.has(m.id),
    );
    for (const m of messages) marked.current.add(m.id);
    if (!fresh.length) return;
    void request("actions", "POST", { type: "read", ids: [id] })
      .then(refresh)
      .catch(() => {
        for (const m of fresh) marked.current.delete(m.id);
      });
  }, [q.data, id, mailbox.settings.markRead, request, refresh, active]);

  const reply = useCallback(
    (message: Message, mode: ReplyMode) => {
      const own = new Set([
        mailbox.address,
        ...resources.identities.map((i) => i.email),
        ...resources.aliases.map((a) => a.address),
      ]);
      const recipients =
        mode === "forward"
          ? []
          : message.direction === "outgoing"
            ? message.to
            : [message.replyTo || message.from];
      const dedupe = (list: Recipient[]) =>
        list.filter(
          (r, i) => !own.has(r.email) && list.findIndex((x) => x.email === r.email) === i,
        );
      const addressed = new Set(
        (message.direction === "outgoing" ? [message.from] : [...message.to, ...message.cc]).map(
          (r) => r.email.toLowerCase(),
        ),
      );
      const identity =
        (mode === "forward"
          ? undefined
          : resources.identities.find((i) => addressed.has(i.email.toLowerCase()))) ||
        resources.identities.find((i) => i.id === mailbox.settings.defaultIdentity) ||
        resources.identities[0];
      void compose({
        to: dedupe(mode === "all" ? [...recipients, ...message.to] : recipients),
        cc:
          mode === "all"
            ? dedupe(message.cc).filter((r) => !recipients.some((x) => x.email === r.email))
            : [],
        subject: replySubject(message.subject, mode),
        threadId: mode === "forward" ? null : id,
        replyToMessageId: mode === "forward" ? null : message.id,
        quote: detectPgp({ contentType: message.mime?.contentType, text: message.text })
          ? ""
          : "<blockquote><p>" +
            mailDate(message.createdAt, "PPp", mailbox.timezone) +
            ", " +
            message.from.email.replace(/[<&]/g, "") +
            "</p>" +
            message.html +
            "</blockquote>",
        html: "<p></p>" + (identity?.signature || ""),
        ...(identity ? { identityId: identity.id } : {}),
        attachmentIds: mode === "forward" ? message.attachmentIds : [],
      });
    },
    [mailbox, resources, compose, id],
  );

  const latest = q.data?.messages.at(-1);
  const received = q.data?.messages.findLast((m) => m.direction === "incoming");
  const alias = resources.aliases.find(
    (item) => item.enabled && item.address === received?.deliveredTo.toLowerCase(),
  );

  useEffect(() => {
    onCommands?.(
      latest
        ? {
            reply: () => reply(latest, "reply"),
            replyAll: () => reply(latest, "all"),
            forward: () => reply(latest, "forward"),
            block: () => received && setBlocking(received.from.email),
            details: () => setDetails(latest),
            saveFile: () => saveMessage(latest),
            pause: () => alias && setPausing(alias),
            address: alias?.address ?? null,
            starred: !!q.data?.starred,
          }
        : null,
    );
    return () => onCommands?.(null);
  }, [latest, received, alias, reply, onCommands, q.data?.starred]);

  const bar = back && (
    <div className="wm-reader-back">
      <Button onClick={back}>Back to {backLabel}</Button>
    </div>
  );

  if (q.isPending)
    return (
      <section className="wm-reader">
        {bar}
        {q.fetchStatus === "paused" ? (
          <Empty
            title="This message is not saved on this computer"
            description="It opens by itself when the connection is back."
          />
        ) : (
          <Loading what="Opening the message…" />
        )}
      </section>
    );
  if (q.error)
    return (
      <section className="wm-reader">
        {bar}
        {isMailboxLockedFailure(
          q.error instanceof ApiError ? q.error.status : 0,
          q.error instanceof ApiError ? q.error.detail : null,
        ) ? (
          <Empty title="This message is locked" description="Your mailbox key opens it.">
            <Button primary onClick={openUnlockPrompt}>
              Unlock
            </Button>
          </Empty>
        ) : (
          <Failure error={loadError(q.error)} retry={() => void q.refetch()} />
        )}
      </section>
    );

  const c = q.data;
  const last = c.messages.at(-1)!;
  const answerTo = last.direction === "outgoing" ? last.to[0] : last.replyTo || last.from;
  const several = last.to.length + last.cc.length > 1;

  return (
    <section className="wm-reader" aria-label="Open message">
      {bar}
      <div className="wm-reader-scroll">
        <div className="wm-subject-heading">
          <h1>{c.subject || "(No subject)"}</h1>
          {(c.labelIds.length > 0 || c.snoozedUntil) && (
            <div className="wm-reader-labels">
              {c.labelIds.map((labelId) => {
                const label = resources.labels.find((entry) => entry.id === labelId);
                return (
                  label && (
                    <button
                      type="button"
                      key={labelId}
                      className={"wm-label " + label.color}
                      title={"Remove the label " + label.name}
                      onClick={() => void action("unlabel", labelId, [id])}
                    >
                      {label.name}
                    </button>
                  )
                );
              })}
              {c.snoozedUntil && (
                <span className="wm-muted">
                  Comes back {mailDate(c.snoozedUntil, "PPp", mailbox.timezone)}.{" "}
                  <button
                    type="button"
                    className="wm-link"
                    onClick={() => void action("unsnooze", undefined, [id])}
                  >
                    Bring it back now
                  </button>
                </span>
              )}
            </div>
          )}
        </div>
        {c.messages.map((message, index) => (
          <ReaderMessage
            key={message.id}
            message={message}
            index={index}
            single={c.messages.length === 1}
            collapsed={index < c.messages.length - 1 && !expanded.includes(message.id)}
            files={c.attachments.filter((file) => message.attachmentIds.includes(file.id))}
            onToggle={() =>
              setExpanded((open) =>
                open.includes(message.id)
                  ? open.filter((entry) => entry !== message.id)
                  : [...open, message.id],
              )
            }
            onReply={(mode) => reply(message, mode)}
            onPreview={setPreview}
            onDetails={() => setDetails(message)}
            onPause={setPausing}
          />
        ))}
      </div>
      <div className="wm-reply-box">
        <button type="button" onClick={() => reply(last, "reply")}>
          Reply to {answerTo?.name || answerTo?.email}
        </button>
        {several && <Button onClick={() => reply(last, "all")}>Reply all</Button>}
      </div>
      <BlockSender
        email={blocking}
        onClose={() => setBlocking("")}
        onBlocked={() => void action("spam", undefined, [id])}
      />
      <PauseAddress alias={pausing} onClose={() => setPausing(null)} />
      <MessageDetails message={details} onClose={() => setDetails(null)} />
      <FilePreview file={preview} onClose={() => setPreview(null)} />
    </section>
  );
}
