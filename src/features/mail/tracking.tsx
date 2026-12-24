import { useState } from "react";
import { EyeIcon } from "@phosphor-icons/react";
import type { OpenTracking } from "@/lib/mail/types";
import { mailDate } from "@/lib/mail/date";
import { useMail } from "@/features/mailbox/context";
import { Button } from "@/ui/controls";
export function TrackingBadge({ tracking }: { tracking: OpenTracking }) {
  const text = tracking.firstOpenedAt
    ? "Seen"
    : tracking.state === "expired"
      ? "Tracking ended"
      : tracking.state === "stopped"
        ? "Tracking stopped"
        : "Tracking on";
  return (
    <span
      className={`wm-tracking-badge ${tracking.firstOpenedAt ? "seen" : ""}`}
      title={
        tracking.firstOpenedAt
          ? "The tracking picture was loaded. This does not prove a person read it."
          : "Nothing has loaded the tracking picture. Images may be blocked."
      }
    >
      <EyeIcon size={13} />
      {text}
    </span>
  );
}
export function TrackingDetails({ tracking }: { tracking: OpenTracking }) {
  const { data, request, refresh } = useMail();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const live = tracking.state === "active" || tracking.state === "seen";
  const windowEnded = tracking.state === "expired";
  return (
    <details className="wm-tracking-details">
      <summary>
        <TrackingBadge tracking={tracking} />
        <span>Tracking details</span>
      </summary>
      <p>
        {tracking.firstOpenedAt
          ? `First loaded: ${mailDate(tracking.firstOpenedAt, "PPpp", data.mailbox.timezone)}.`
          : "Nothing has loaded it yet."}{" "}
        Mail scanners can mark it as Seen, and blocked images can hide that it was read. It does not
        tell you which person opened it.
      </p>
      {tracking.expiresAt && (
        <p>
          {tracking.state === "stopped"
            ? "Tracking stopped. It would have ended"
            : windowEnded
              ? "Tracking ended"
              : "Tracking ends"}{" "}
          {mailDate(tracking.expiresAt, "PP", data.mailbox.timezone)}.
        </p>
      )}
      {live && (
        <Button
          busy={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await request(`tracking/${tracking.id}`, "DELETE");
              await refresh();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Stop tracking
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
