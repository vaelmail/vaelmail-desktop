import { useSession } from "@/app/session";
import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SirenIcon } from "@phosphor-icons/react";
import { Button } from "@/ui/controls";
import { ApiError } from "@/lib/mail/client";
import { panicLock, securityEvents, type SecurityEvent } from "@/lib/encryption/api";
import { saveOpenDrafts } from "@/lib/workspace-navigation";
import { AccountSection, InlineError } from "./ui";

const dateTimeLabel = (value: string) =>
  new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  }).format(new Date(value)) + " UTC";

function text(value: unknown) {
  return typeof value === "string" && value.length <= 40 ? value : "";
}

function eventLabel(event: SecurityEvent) {
  const d = event.data || {};
  switch (event.kind) {
    case "new_device_sign_in": {
      const device = [text(d.browser), text(d.os)].filter(Boolean).join(" on ");
      const network = d.onion === true ? " over Tor" : d.i2p === true ? " over I2P" : "";
      return "New sign-in" + (device ? " from " + device : "") + network;
    }
    case "panic_lock":
      return "Everything was locked: all browsers signed out, all app passwords removed";
    case "session_revoked":
    case "revoke":
      return "A browser was signed out from a sign-in alert";
    case "mailbox_encryption_enabled":
      return "Encrypted mailbox turned on";
    case "mailbox_key_changed":
      return "Mailbox key changed";
    case "mailbox_encryption_disabled":
      return d.cancelled === true
        ? "Encrypted mailbox cancelled before it finished"
        : "Encrypted mailbox turned off";
    default:
      return event.kind.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());
  }
}

export function SecurityEvents() {
  const events = useQuery({
    queryKey: ["security-events"],
    queryFn: ({ signal }) => securityEvents(signal),
    retry: false,
  });
  if (events.error instanceof ApiError && events.error.status === 404) return null;
  return (
    <AccountSection
      title="Recent sign-ins and changes"
      id="setting-security-events"
      description="The last 90 days. A sign-in from a new device also sends you an email."
    >
      {events.isPending && (
        <p className="da-muted" role="status">
          Loading...
        </p>
      )}
      {events.error && (
        <>
          <InlineError message="We could not load this list." />
          <Button onClick={() => void events.refetch()}>Try again</Button>
        </>
      )}
      {events.data && !events.data.length && (
        <p className="da-empty-message">Nothing yet. New sign-ins and changes show up here.</p>
      )}
      {!!events.data?.length && (
        <ul className="da-activity da-security-events">
          {events.data.slice(0, 20).map((event, i) => (
            <li key={event.id || event.kind + event.createdAt + i}>
              <span>{eventLabel(event)}</span>
              <time dateTime={event.createdAt}>{dateTimeLabel(event.createdAt)}</time>
            </li>
          ))}
        </ul>
      )}
    </AccountSection>
  );
}

export function PanicLock() {
  const [confirming, setConfirming] = useState(false),
    [understood, setUnderstood] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const id = useId();
  return (
    <AccountSection
      title="Lock everything"
      id="setting-panic-lock"
      description="For when you think someone else is in your account."
      danger
    >
      <div className="da-setting-row">
        <div>
          <h3>Lock everything now</h3>
          <p>
            Signs out every browser, this one too. Removes all app passwords. Disconnects Telegram
            and VaelMask and locks your encrypted mailbox. Your account number stays the same. If
            someone else may know it, replace it right after you sign in.
          </p>
        </div>
        {!confirming && (
          <Button
            danger
            aria-expanded={false}
            aria-controls={id + "-confirm"}
            onClick={() => {
              setConfirming(true);
              setUnderstood(false);
              setError("");
            }}
          >
            <SirenIcon size={16} aria-hidden />
            Lock everything
          </Button>
        )}
      </div>
      {confirming && (
        <div
          className="da-panic-confirm"
          id={id + "-confirm"}
          role="group"
          aria-label="Confirm locking everything"
        >
          <label className="da-checkbox">
            <input
              type="checkbox"
              checked={understood}
              disabled={busy}
              onChange={(e) => setUnderstood(e.target.checked)}
              autoFocus
            />
            I understand that I will be signed out and my mail apps will stop working
          </label>
          <InlineError message={error} />
          <div className="da-inline-actions">
            <Button disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              danger
              busy={busy}
              disabled={!understood}
              onClick={() => {
                setBusy(true);
                setError("");
                void (async () => {
                  try {
                    await saveOpenDrafts().catch(() => {});
                    await panicLock();
                    void useSession.getState().signOut();
                  } catch (e) {
                    setBusy(false);
                    setError(
                      (e as Error).message ||
                        "Locking did not finish. Try again, or replace your account number.",
                    );
                  }
                })();
              }}
            >
              Lock everything now
            </Button>
          </div>
        </div>
      )}
    </AccountSection>
  );
}
