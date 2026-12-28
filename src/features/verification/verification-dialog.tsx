import { useEffect, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "@phosphor-icons/react";
import { Button } from "@/ui/controls";
import { bridge } from "@/lib/bridge";
import { useVerification } from "./store";

export function useCountdown(deadline: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [deadline]);
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function VerificationDialog() {
  const state = useVerification((store) => store.state);
  const open = useVerification((store) => store.open);
  const deadline = useVerification((store) => store.deadline);
  const setOpen = useVerification((store) => store.setOpen);
  const left = useCountdown(deadline);
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const captcha = state?.phase === "captcha" ? state : null;

  useEffect(() => {
    setSending(false);
    setCode("");
  }, [captcha?.image]);

  if (!captcha) return null;

  const submit = () => {
    const value = code.trim();
    if (!value || sending) return;
    setSending(true);
    void bridge.verification.answer(value);
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="wm-backdrop" />
        <Dialog.Popup className="wm-dialog" initialFocus={input}>
          <div className="wm-modal-heading">
            <div>
              <Dialog.Title className="wm-title">Quick security check</Dialog.Title>
              <Dialog.Description className="wm-muted">
                VaelMail is very busy right now. This goes on by itself in {left} seconds, or type
                the code to go on now.
              </Dialog.Description>
            </div>
            <Dialog.Close className="wm-icon" aria-label="Hide">
              <XIcon size={16} />
            </Dialog.Close>
          </div>
          <form
            className="wm-form"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            {captcha.image ? (
              <img
                className="wm-captcha"
                src={`data:image/png;base64,${captcha.image}`}
                width={240}
                height={84}
                alt="Distorted code of five letters and digits"
              />
            ) : (
              <p className="wm-muted">There is no picture right now. Waiting instead.</p>
            )}
            <label>
              Code from the picture
              <input
                ref={input}
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                maxLength={8}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={captcha.wrong || undefined}
                disabled={!captcha.image}
              />
            </label>
            {captcha.wrong && (
              <p className="wm-field-error" role="alert">
                That code did not match. Try the new picture.
              </p>
            )}
            <div className="wm-modal-actions">
              <Button onClick={() => void bridge.verification.newImage()}>New picture</Button>
              <Button primary type="submit" disabled={!code.trim() || sending}>
                {sending ? "Checking…" : "Continue"}
              </Button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function VerificationStatus() {
  const state = useVerification((store) => store.state);
  const deadline = useVerification((store) => store.deadline);
  const setOpen = useVerification((store) => store.setOpen);
  const left = useCountdown(state?.phase === "captcha" ? deadline : 0);
  if (!state) return null;
  const label =
    state.phase === "checking"
      ? "Checking connection…"
      : state.phase === "captcha"
        ? `Security check, ${left} seconds`
        : state.phase === "done"
          ? "Verified"
          : "Check failed, retrying";
  return (
    <button
      type="button"
      className="vx-status-item"
      data-phase={state.phase}
      onClick={() => state.phase === "captcha" && setOpen(true)}
      aria-live="polite"
    >
      {label}
    </button>
  );
}
