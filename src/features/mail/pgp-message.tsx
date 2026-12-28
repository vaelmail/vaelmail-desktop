import { useReaderView } from "@/shell/mail-controls";
import { useEffect, useMemo, useState } from "react";
import { ApiError } from "@/lib/mail/client";
import { type Message } from "@/lib/mail/types";
import { messageSource } from "@/lib/encryption/api";
import { openUnlockPrompt, useMailboxLock } from "@/lib/encryption/lock-state";
import { detectPgp } from "@/lib/encryption/pgp-mime";
import { cachedDecryption, decryptStoredMessage, type DecryptResult } from "@/lib/encryption/pgp";
import { sanitizeDecryptedHtml } from "@/lib/encryption/sanitize";
import { useMail } from "@/features/mailbox/context";
import { MessageFrame } from "./message-frame";
import { Button } from "@/ui/controls";
import { sizeText } from "./mail-text";

type State =
  | { status: "decrypting" }
  | { status: "done"; result: DecryptResult }
  | { status: "locked" }
  | { status: "failed"; message: string };

const signatureCopy: Record<DecryptResult["signature"], string> = {
  valid: "Signed by the sender and checked",
  invalid: "The signature does not match the sender’s key",
  "unknown-key": "Signed, but we don’t know the sender’s key",
  unsigned: "Not signed",
};

export function PgpMessage({
  message,
  index,
  light,
}: {
  message: Message;
  index: number;
  light: boolean;
}) {
  const { data } = useMail();
  const unlocks = useMailboxLock((s) => s.unlocks),
    locks = useMailboxLock((s) => s.locks);
  const kind = detectPgp({ contentType: message.mime?.contentType, text: message.text })!;
  const cached = cachedDecryption(message.id);
  const [state, setState] = useState<State>(
    cached ? { status: "done", result: cached } : { status: "decrypting" },
  );
  const [attempt, setAttempt] = useState(0);
  const plain = useReaderView((state) => state.plain);
  const generation = data.mailbox.generation;
  const [seen, setSeen] = useState({ locks, unlocks });
  if (seen.locks !== locks || seen.unlocks !== unlocks) {
    setSeen({ locks, unlocks });
    if (seen.unlocks !== unlocks) setState({ status: "decrypting" });
    else if (state.status === "done") setState({ status: "locked" });
  }
  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        let source: Uint8Array | null = null;
        try {
          source = await messageSource(message.id);
        } catch (e) {
          if (e instanceof ApiError && e.status === 423) throw e;
          if (abort.signal.aborted) return;
          if (kind === "pgp-mime") throw e;
        }
        const result = await decryptStoredMessage({
          messageId: message.id,
          kind,
          source,
          fallbackText: message.text,
          senderEmail: message.direction === "incoming" ? message.from.email : undefined,
        });
        if (!abort.signal.aborted) setState({ status: "done", result });
      } catch (e) {
        if (abort.signal.aborted) return;
        if (e instanceof ApiError && (e.status === 423 || e.detail.code === "mailbox_locked"))
          setState({ status: "locked" });
        else
          setState({
            status: "failed",
            message:
              e instanceof ApiError
                ? e.message || "We could not load this message."
                : "Your OpenPGP key could not open this message. It may be locked with another key.",
          });
      }
    })();
    return () => abort.abort();
  }, [
    message.id,
    message.text,
    message.direction,
    message.from.email,
    kind,
    generation,
    unlocks,
    attempt,
  ]);
  const result = state.status === "done" ? state.result : null;
  const html = useMemo(
    () => (result?.content.html ? sanitizeDecryptedHtml(result.content.html) : null),
    [result],
  );
  const showPlain = plain || !html;
  return (
    <div className="wm-pgp-message">
      <p
        className={result?.signature === "invalid" ? "wm-notice" : "wm-muted wm-pgp-line"}
        data-tone={result?.signature === "invalid" ? "bad" : undefined}
        role="status"
      >
        End-to-end encrypted with OpenPGP.
        {result && ` ${signatureCopy[result.signature]}.`}
      </p>
      {state.status === "decrypting" && (
        <p className="wm-muted" role="status">
          Opening it on this device…
        </p>
      )}
      {state.status === "locked" && (
        <div className="wm-notice" data-tone="plain">
          <p>Unlock your mailbox to read this message.</p>
          <Button onClick={openUnlockPrompt}>Unlock</Button>
        </div>
      )}
      {state.status === "failed" && (
        <div className="wm-notice" data-tone="bad" role="alert">
          <p>{state.message}</p>
          <Button
            onClick={() => {
              setState({ status: "decrypting" });
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </div>
      )}
      {result && (
        <>
          {result.content.protectedSubject && (
            <p className="wm-muted">
              Locked subject: <strong>{result.content.protectedSubject}</strong>
            </p>
          )}
          {showPlain ? (
            <pre className="wm-plain-message">
              {result.content.text || "This message has no plain text version."}
            </pre>
          ) : (
            <MessageFrame
              title={`Unlocked message ${index + 1}`}
              html={html!}
              light={light}
              fontSize={data.mailbox.settings.bodySize}
            />
          )}
          {result.content.attachments.length > 0 && (
            <ul className="wm-files" aria-label="Files">
              {result.content.attachments.map((file, i) => (
                <li key={i + file.name}>
                  <span className="wm-file-name">{file.name}</span>
                  <span>{sizeText(file.bytes.length)}, opened on this device</span>
                  <button
                    type="button"
                    className="wm-link"
                    onClick={() => saveDecrypted(file.name, file.bytes)}
                  >
                    Save
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function saveDecrypted(name: string, bytes: Uint8Array) {
  const url = URL.createObjectURL(
    new Blob([bytes as BlobPart], { type: "application/octet-stream" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name.replace(/[/\\]/g, "_") || "attachment";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
