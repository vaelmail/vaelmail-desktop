import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/mail/client";
import { useMail } from "@/features/mailbox/context";
import { bridge } from "@/lib/bridge";
import { Button } from "@/ui/controls";
import { useAccount, dateLabel } from "./context";
import {
  AccountSection,
  AccountDialog,
  VerificationFields,
  DialogActions,
  InlineError,
} from "./ui";

type Key = { id: string; label: string; created_at: string };

export function Passkeys() {
  const { account } = useAccount();
  const { refresh } = useMail();
  const [keys, setKeys] = useState<Key[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<Key | null>(null);
  const [number, setNumber] = useState("");
  const [factor, setFactor] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const flight = useRef(false);

  useEffect(() => {
    const abort = new AbortController();
    api<Key[]>("/api/account/passkeys", "GET", undefined, undefined, abort.signal)
      .then((values) => {
        if (abort.signal.aborted) return;
        setKeys(values);
        setLoaded(true);
      })
      .catch(() => {
        if (!abort.signal.aborted) setError("We could not load your passkeys.");
      });
    return () => abort.abort();
  }, []);

  const close = () => {
    if (flight.current) return;
    setTarget(null);
    setNumber("");
    setFactor("");
    setAcknowledged(false);
    setError("");
  };

  const remove = async () => {
    if (flight.current || !target) return;
    flight.current = true;
    setBusy(true);
    setError("");
    try {
      await api("/api/account", "POST", {
        action: "passkey-remove",
        accountKey: number,
        ...(factor ? { factor } : {}),
        id: target.id,
      });
      setKeys(await api<Key[]>("/api/account/passkeys"));
      await refresh();
      setTarget(null);
      setNumber("");
      setFactor("");
      setAcknowledged(false);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status < 500) setFactor("");
      setError(
        failure instanceof Error
          ? failure.message
          : "We could not change your passkeys. Check again in a moment.",
      );
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };

  const lastFactor = keys.length === 1 && !account.security.totp;

  return (
    <>
      <AccountSection
        title="Passkeys"
        id="setting-passkeys"
        description="A second lock with your fingerprint, face or a security key. You still need your account number."
      >
        <div className="da-setting-row">
          <div>
            <h3>Add one on the website</h3>
            <p>
              A passkey belongs to vaelmail.com, so you make it there. Here you can see and remove
              yours.
            </p>
          </div>
          <Button
            onClick={() =>
              void bridge.files.openExternal("https://vaelmail.com/dashboard/security")
            }
          >
            Open vaelmail.com
          </Button>
        </div>
        {keys.map((key) => (
          <div className="da-setting-row" key={key.id}>
            <div>
              <h3>{key.label}</h3>
              <p>Added {dateLabel(key.created_at)}</p>
            </div>
            <Button
              onClick={() => {
                setTarget(key);
                setError("");
              }}
            >
              Remove
            </Button>
          </div>
        ))}
        {loaded && keys.length === 0 && (
          <p className="da-empty-message" role="status">
            No passkeys yet. A passkey lets your own device confirm it is you.
          </p>
        )}
        {!loaded && !error && (
          <p role="status" className="da-muted">
            Loading your passkeys...
          </p>
        )}
        <InlineError message={!target ? error : ""} />
      </AccountSection>
      <AccountDialog open={!!target} onClose={close} title="Remove this passkey?">
        <form
          className="wm-form"
          onSubmit={(event) => {
            event.preventDefault();
            void remove();
          }}
        >
          <p>
            {lastFactor
              ? "This is your only second lock. Without it, two-step sign-in turns off and your backup codes are deleted. Your account number alone opens your account."
              : "This passkey will stop working. Your other ways to confirm still work."}
          </p>
          <label className="da-checkbox">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
              disabled={busy}
            />
            I understand what happens when I remove it
          </label>
          <VerificationFields
            number={number}
            factor={factor}
            onNumber={setNumber}
            onFactor={setFactor}
            twoFactor={account.security.twoFactor}
            busy={busy}
          />
          <InlineError message={error} />
          <DialogActions>
            <Button disabled={busy} onClick={close}>
              Cancel
            </Button>
            <Button
              danger
              busy={busy}
              disabled={
                !acknowledged || !/^\d{16}$/.test(number) || (account.security.twoFactor && !factor)
              }
              onClick={() => void remove()}
            >
              Remove passkey
            </Button>
          </DialogActions>
        </form>
      </AccountDialog>
    </>
  );
}
