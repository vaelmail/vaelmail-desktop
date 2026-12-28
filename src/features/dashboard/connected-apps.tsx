import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/mail/client";
import { AccountSection } from "@/features/dashboard/ui";
import { Button } from "@/ui/controls";

type Grant = {
  id: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  current: boolean;
  unexpired: boolean;
};

export function ConnectedApps() {
  const [grants, setGrants] = useState<Grant[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<Set<string>>(new Set());

  useEffect(() => {
    const controller = new AbortController();
    void api<Grant[]>("/api/vaelmask", "GET", undefined, undefined, controller.signal)
      .then((value) => setGrants(Array.isArray(value) ? value : []))
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 404) setGrants([]);
        else setError("We could not load the connected apps.");
      });
    return () => controller.abort();
  }, []);

  const active = (grants || []).filter(
    (grant) => !grant.revoked_at && grant.current && grant.unexpired,
  );

  async function revoke(id: string) {
    setBusy((old) => new Set(old).add(id));
    setError("");
    try {
      await api("/api/vaelmask", "POST", { action: "revoke", id });
      setGrants((old) => old?.filter((grant) => grant.id !== id) ?? null);
    } catch {
      setError("We could not disconnect it. Try again.");
    } finally {
      setBusy((old) => {
        const next = new Set(old);
        next.delete(id);
        return next;
      });
    }
  }

  return (
    <AccountSection id="setting-connected-apps" title="VaelMask in your browser">
      {!grants && !error ? (
        <p className="wm-muted" role="status">
          Loading…
        </p>
      ) : active.length ? (
        active.map((grant) => (
          <div className="wm-line" key={grant.id}>
            <div>
              <h3>VaelMask</h3>
              <p>
                Connected on {new Date(grant.created_at).toLocaleDateString()}, until{" "}
                {new Date(grant.expires_at).toLocaleDateString()}
              </p>
            </div>
            <Button disabled={busy.has(grant.id)} onClick={() => void revoke(grant.id)}>
              {busy.has(grant.id) ? "Disconnecting…" : "Disconnect"}
            </Button>
          </div>
        ))
      ) : (
        !error && <p className="wm-muted">Not connected to any browser.</p>
      )}
      {error && (
        <p className="wm-field-error" role="alert">
          {error}
        </p>
      )}
    </AccountSection>
  );
}
