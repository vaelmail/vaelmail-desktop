import { useState } from "react";
import type { OpenTracking } from "@/lib/mail/types";
import { mailDate } from "@/lib/mail/date";
import { useMail } from "@/features/mailbox/context";
import { Button } from "@/ui/controls";

export function trackingText(tracking: OpenTracking): string {
  if (tracking.firstOpenedAt) return "Seen";
  if (tracking.state === "expired") return "Tracking ended";
  return tracking.state === "stopped" ? "Tracking stopped" : "Not seen yet";
}

export function TrackingDetails({ tracking }: { tracking: OpenTracking }) {
  const { data, request, refresh } = useMail();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const live = tracking.state === "active" || tracking.state === "seen";
  const windowEnded = tracking.state === "expired";
  return (
    <details className="wm-tracking-details">
      <summary>{trackingText(tracking)}</summary>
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
      {error && (
        <p className="wm-field-error" role="alert">
          {error}
        </p>
      )}
    </details>
  );
}
