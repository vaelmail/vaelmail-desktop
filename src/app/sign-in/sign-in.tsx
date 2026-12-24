import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRightIcon, EyeIcon, EyeSlashIcon, KeyIcon } from "@phosphor-icons/react";
import { bridge, BridgeError } from "@/lib/bridge";
import type { SessionEndReason } from "@/lib/bridge/events";
import type { SessionOutcome } from "@/lib/bridge/session";
import { Button } from "@/ui/controls";
import { BrandMark } from "@/shell/brand";
import { Wallpaper } from "@/shell/wallpaper";
import { useSession } from "../session";
import { PasskeyStep } from "./passkey-step";

type Step = "key" | "totp" | "recovery" | "passkey";

const notices: Record<SessionEndReason, string> = {
  expired: "You were signed out because it has been a while. Sign in again.",
  revoked: "This device was signed out. Sign in again.",
  signedOut: "You signed out.",
};

function rejection(outcome: { status: number; code: string }): string {
  if (outcome.status === 429) return "Too many tries. Wait a few minutes, then try again.";
  if (outcome.code === "verification_expired") return "This took too long. Start again.";
  if (outcome.code === "passkey_declined")
    return "You said no in the browser. Start again if that was a mistake.";
  if (outcome.status === 404) return "Passkeys don't work right now. Use another way.";
  if (outcome.status >= 500) return "VaelMail does not answer right now. Try again in a minute.";
  return "That did not match. Check it and try again.";
}

function failure(error: unknown): string {
  if (error instanceof BridgeError) {
    if (error.failure.kind === "offline")
      return "We can't reach VaelMail. Check your internet and try again.";
    if (error.failure.kind === "challenge") {
      return `VaelMail is checking the traffic. Try again in ${error.failure.retryAfter} seconds.`;
    }
  }
  return "That did not work. Try again.";
}

export function SignIn() {
  const notice = useSession((state) => state.notice);
  const signedIn = useSession((state) => state.signedIn);
  const [step, setStep] = useState<Step>("key");
  const [key, setKey] = useState("");
  const [factor, setFactor] = useState("");
  const [methods, setMethods] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => field.current?.focus(), [step]);

  const settle = (outcome: SessionOutcome) => {
    if (outcome.kind === "signedIn") {
      signedIn();
      return;
    }
    if (outcome.kind === "rejected") {
      setError(rejection(outcome));
      return;
    }
    if (outcome.kind === "waiting") return;
    setMethods(outcome.methods);
    setFactor("");
    if (outcome.methods.includes("totp")) setStep("totp");
    else if (outcome.methods.includes("passkey")) setStep("passkey");
    else setStep("recovery");
  };

  const choose = (next: Step) => {
    setStep(next);
    setFactor("");
    setError("");
  };

  const run = async (work: () => Promise<SessionOutcome>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      settle(await work());
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setBusy(false);
    }
  };

  const submitKey = (event: FormEvent) => {
    event.preventDefault();
    if (!/^[0-9]{16}$/.test(key)) {
      setError(`An account number has 16 digits. This has ${key.length}.`);
      return;
    }
    void run(async () => {
      const outcome = await bridge.session.start(key);
      setKey("");
      return outcome;
    });
  };

  const submitFactor = (event: FormEvent) => {
    event.preventDefault();
    void run(() => bridge.session.finish(factor.trim()));
  };

  const restart = () => {
    setStep("key");
    setFactor("");
    setError("");
  };

  const register = () => void bridge.files.openExternal("https://vaelmail.com/register");

  const digits = key.replace(/(\d{4})(?=\d)/g, "$1 ");
  const twoFactor = step !== "key";

  return (
    <div className="vx-signin">
      <aside className="vx-signin-art" aria-hidden>
        <Wallpaper />
        <div className="vx-signin-art-copy">
          <BrandMark size={40} />
          <p>Mail without a phone number.</p>
          <span>
            Your account is a 16-digit number. VaelMail never asks for your name, a phone number or
            another email address.
          </span>
        </div>
      </aside>
      <section className="vx-signin-panel">
        <div className="vx-signin-card" key={step}>
          <h1>{twoFactor ? "One more step" : "Sign in"}</h1>
          <p className="vx-signin-lead">
            {step === "key"
              ? "Use the account number you got when you signed up."
              : step === "totp"
                ? "Type the six digits from your authenticator app."
                : step === "recovery"
                  ? "Type one of your backup codes. Each code works once."
                  : "Confirm that it is you with your passkey."}
          </p>
          {notice && step === "key" && (
            <p role="status" className="vx-signin-notice">
              {notices[notice]}
            </p>
          )}
          {step === "key" ? (
            <form onSubmit={submitKey} noValidate aria-busy={busy}>
              <label htmlFor="account-number">Account number</label>
              <div className="vx-key-field" data-invalid={!!error || undefined}>
                <KeyIcon size={18} aria-hidden />
                <input
                  id="account-number"
                  ref={field}
                  name="accountKey"
                  type={revealed ? "text" : "password"}
                  inputMode="numeric"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={revealed ? 19 : 22}
                  value={revealed ? digits : key}
                  disabled={busy}
                  aria-invalid={!!error || undefined}
                  aria-describedby="signin-help"
                  onChange={(event) => {
                    setKey(event.target.value.replace(/\D/g, "").slice(0, 16));
                    setError("");
                  }}
                />
                <button
                  type="button"
                  className="vx-icon-button"
                  aria-label={revealed ? "Hide the number" : "Show the number"}
                  title={revealed ? "Hide the number" : "Show the number"}
                  aria-pressed={revealed}
                  disabled={busy}
                  onClick={() => setRevealed((current) => !current)}
                >
                  {revealed ? <EyeSlashIcon size={17} /> : <EyeIcon size={17} />}
                </button>
              </div>
              <div className="vx-key-progress" aria-hidden>
                {Array.from({ length: 4 }, (_, group) => (
                  <i
                    key={group}
                    style={{
                      transform: `scaleX(${Math.max(0, Math.min(4, key.length - group * 4)) / 4})`,
                    }}
                  />
                ))}
              </div>
              {error && (
                <p className="wm-field-error" role="alert">
                  {error}
                </p>
              )}
              <Button type="submit" primary busy={busy} className="vx-signin-submit">
                {busy ? "Checking…" : "Sign in"}
              </Button>
              <p id="signin-help" className="vx-signin-help">
                Nobody can look up a lost number, not even us. Backup codes only replace your second
                step.
              </p>
              <button type="button" className="vx-link" onClick={register}>
                Make a new account <ArrowUpRightIcon size={14} aria-hidden />
              </button>
            </form>
          ) : step === "passkey" ? (
            <PasskeyStep
              onSignedIn={signedIn}
              onRecovery={() => choose("recovery")}
              onTotp={methods.includes("totp") ? () => choose("totp") : undefined}
              onRestart={restart}
              describe={rejection}
            />
          ) : (
            <form onSubmit={submitFactor} noValidate aria-busy={busy}>
              <label htmlFor="second-factor">
                {step === "totp" ? "Code from your app" : "Backup code"}
              </label>
              <div className="vx-key-field" data-code={step} data-invalid={!!error || undefined}>
                <input
                  id="second-factor"
                  ref={field}
                  value={factor}
                  disabled={busy}
                  inputMode={step === "totp" ? "numeric" : "text"}
                  autoComplete="one-time-code"
                  spellCheck={false}
                  maxLength={step === "totp" ? 6 : 80}
                  onChange={(event) => {
                    setFactor(event.target.value);
                    setError("");
                  }}
                />
              </div>
              {error && (
                <p className="wm-field-error" role="alert">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                primary
                busy={busy}
                className="vx-signin-submit"
                disabled={step === "totp" ? !/^\d{6}$/.test(factor) : factor.trim() === ""}
              >
                {busy ? "Checking…" : "Continue"}
              </Button>
              <div className="vx-signin-other">
                {step === "totp" && (
                  <button type="button" className="vx-link" onClick={() => choose("recovery")}>
                    Use a backup code
                  </button>
                )}
                {step === "recovery" && methods.includes("totp") && (
                  <button type="button" className="vx-link" onClick={() => choose("totp")}>
                    Use the app
                  </button>
                )}
                {methods.includes("passkey") && (
                  <button type="button" className="vx-link" onClick={() => choose("passkey")}>
                    Use a passkey
                  </button>
                )}
                <button type="button" className="vx-link" onClick={restart}>
                  Start over
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
