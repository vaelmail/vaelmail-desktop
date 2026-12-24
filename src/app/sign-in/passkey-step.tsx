import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRightIcon, FingerprintIcon } from "@phosphor-icons/react";
import { bridge } from "@/lib/bridge";
import { Button } from "@/ui/controls";

type Rejection = { status: number; code: string };

type Props = {
  onSignedIn: () => void;
  onRecovery: () => void;
  onTotp: (() => void) | undefined;
  onRestart: () => void;
  describe: (rejection: Rejection) => string;
};

type Phase =
  | { kind: "idle" }
  | { kind: "opening" }
  | { kind: "waiting"; code: string; deadline: number }
  | { kind: "failed"; message: string };

const pollInterval = 2000;

function formatCode(code: string) {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}

function remaining(deadline: number) {
  const seconds = Math.max(0, Math.round((deadline - Date.now()) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function PasskeyStep({ onSignedIn, onRecovery, onTotp, onRestart, describe }: Props) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [, tick] = useState(0);
  const polling = useRef(false);

  const open = async () => {
    setPhase({ kind: "opening" });
    try {
      const result = await bridge.session.passkeyStart();
      if (result.kind === "rejected") {
        setPhase({ kind: "failed", message: describe(result) });
        return;
      }
      setPhase({
        kind: "waiting",
        code: result.code,
        deadline: Date.now() + result.expiresIn * 1000,
      });
    } catch {
      setPhase({ kind: "failed", message: "Your browser did not open. Try again." });
    }
  };

  const poll = useCallback(async () => {
    if (polling.current) return;
    polling.current = true;
    try {
      const outcome = await bridge.session.passkeyPoll();
      if (outcome.kind === "signedIn") onSignedIn();
      else if (outcome.kind === "rejected") {
        setPhase({ kind: "failed", message: describe(outcome) });
      }
    } catch {
      return;
    } finally {
      polling.current = false;
    }
  }, [describe, onSignedIn]);

  const waiting = phase.kind === "waiting";
  const deadline = waiting ? phase.deadline : 0;

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => {
      if (Date.now() >= deadline) {
        setPhase({ kind: "failed", message: "This took too long. Start again." });
        return;
      }
      tick((value) => value + 1);
      void poll();
    }, pollInterval);
    window.addEventListener("focus", poll);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, [waiting, deadline, poll]);

  useEffect(() => () => void bridge.session.passkeyCancel().catch(() => undefined), []);

  return (
    <div className="vx-passkey" aria-live="polite">
      <div className="vx-passkey-intro">
        <FingerprintIcon size={32} weight="duotone" aria-hidden />
        <p>
          Passkeys belong to vaelmail.com, so your browser checks them. We open a link that works
          once, you approve there, and this window signs in by itself.
        </p>
      </div>
      {phase.kind === "waiting" && (
        <div className="vx-passkey-waiting">
          <span className="vx-passkey-label">Check that the browser shows</span>
          <strong className="vx-passkey-code">{formatCode(phase.code)}</strong>
          <span className="vx-passkey-status">
            <span className="vx-passkey-pulse" aria-hidden />
            Waiting for you, {remaining(phase.deadline)}
          </span>
        </div>
      )}
      {phase.kind === "failed" && (
        <p className="wm-field-error" role="alert">
          {phase.message}
        </p>
      )}
      <div className="vx-signin-actions">
        {phase.kind === "waiting" ? (
          <Button onClick={() => void open()}>
            Open the browser again <ArrowUpRightIcon size={14} aria-hidden />
          </Button>
        ) : (
          <Button primary busy={phase.kind === "opening"} onClick={() => void open()}>
            Continue in the browser <ArrowUpRightIcon size={14} aria-hidden />
          </Button>
        )}
        {onTotp && <Button onClick={onTotp}>Use the app</Button>}
        <Button onClick={onRecovery}>Use a backup code</Button>
        <Button onClick={onRestart}>Start over</Button>
      </div>
    </div>
  );
}
