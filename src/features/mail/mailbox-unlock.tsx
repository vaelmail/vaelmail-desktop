import { useEffect, useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/lib/mail/client";
import { unlockMailbox } from "@/lib/encryption/api";
import { dismissUnlockPrompt, useMailboxLock } from "@/lib/encryption/lock-state";
import { normalizeMailboxKey } from "@/lib/encryption/mailbox-key";
import { Wallpaper } from "@/shell/wallpaper";
import { Button } from "@/ui/controls";

export function MailboxUnlock() {
  const locked = useMailboxLock((s) => s.locked),
    prompt = useMailboxLock((s) => s.prompt);
  const client = useQueryClient();
  const [key, setKey] = useState(""),
    [visible, setVisible] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => {
    if (prompt) input.current?.focus();
  }, [prompt]);
  const dismiss = () => {
    setKey("");
    setVisible(false);
    setError("");
    dismissUnlockPrompt();
  };
  if (!locked) return null;
  if (!prompt) return null;
  const submit = async () => {
    if (busy) return;
    const normalized = normalizeMailboxKey(key);
    if (!normalized) {
      setKey("");
      setError("That is not a mailbox key. It has 32 letters and numbers, often in 8 groups of 4.");
      input.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      await unlockMailbox(normalized);
      setKey("");
      toast.success("Mailbox unlocked");
      await client.invalidateQueries();
    } catch (e) {
      setKey("");
      setError(
        e instanceof ApiError && e.detail.code === "mailbox_key_invalid"
          ? "That key did not open your mailbox. Check it and try again."
          : e instanceof ApiError && e.status === 429
            ? "Too many tries. Wait 15 minutes, then try again."
            : "We could not unlock your mailbox. Try again.",
      );
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      className="wm-unlock"
      role="dialog"
      aria-modal="false"
      aria-labelledby={id + "-title"}
      aria-describedby={id + "-help"}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !busy) {
          e.stopPropagation();
          dismiss();
        }
      }}
    >
      <Wallpaper />
      <form
        className="wm-unlock-panel"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h1 id={id + "-title"}>Your mailbox is locked</h1>
        <p id={id + "-help"}>Enter your mailbox key to read your mail on this computer.</p>
        <label htmlFor={id + "-key"}>Mailbox key</label>
        <div className="vx-key-field wm-unlock-input" data-invalid={!!error || undefined}>
          <input
            ref={input}
            id={id + "-key"}
            name="mailbox-key"
            type={visible ? "text" : "password"}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={80}
            placeholder="XXXX-XXXX-XXXX-…"
            value={key}
            disabled={busy}
            aria-invalid={!!error}
            onChange={(e) => {
              setKey(e.target.value);
              if (error) setError("");
            }}
            data-sensitive
          />
          <button
            type="button"
            className="wm-link"
            aria-label={visible ? "Hide mailbox key" : "Show mailbox key"}
            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
          >
            {visible ? "Hide" : "Show"}
          </button>
        </div>
        <p className="wm-help">Spaces, dashes and small letters are fine.</p>
        {error && (
          <p className="wm-field-error" role="alert">
            {error}
          </p>
        )}
        <div className="wm-row">
          <Button primary busy={busy} type="submit" disabled={!key.trim()}>
            Unlock
          </Button>
          <Button disabled={busy} onClick={dismiss}>
            Not now
          </Button>
        </div>
      </form>
    </div>
  );
}
