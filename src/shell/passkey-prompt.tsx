import { useEffect, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { FingerprintIcon, XIcon } from "@phosphor-icons/react";
import { usePasskeyPrompt } from "@/lib/bridge";
import { Button } from "@/ui/controls";

function remaining(deadline: number) {
  const seconds = Math.max(0, Math.round((deadline - Date.now()) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function PasskeyPrompt() {
  const prompt = usePasskeyPrompt((state) => state.prompt);
  const cancel = usePasskeyPrompt((state) => state.cancel);
  const [, tick] = useState(0);
  const open = prompt.phase !== "idle";

  useEffect(() => {
    if (prompt.phase !== "waiting") return;
    const timer = window.setInterval(() => tick((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [prompt.phase]);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) cancel();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="wm-backdrop" />
        <Dialog.Popup className="wm-dialog vx-passkey-dialog">
          <div className="wm-modal-heading">
            <div>
              <Dialog.Title className="wm-title">Confirm with your passkey</Dialog.Title>
              <Dialog.Description className="wm-muted">
                Finish this in the browser window that just opened.
              </Dialog.Description>
            </div>
            <Dialog.Close className="wm-icon" aria-label="Cancel">
              <XIcon size={18} />
            </Dialog.Close>
          </div>
          <div className="vx-passkey" aria-live="polite">
            <div className="vx-passkey-intro">
              <FingerprintIcon size={32} weight="duotone" aria-hidden />
              <p>
                Passkeys belong to vaelmail.com, so your browser checks them. Approve there, and
                this goes on by itself.
              </p>
            </div>
            {prompt.phase === "waiting" ? (
              <div className="vx-passkey-waiting">
                <span className="vx-passkey-label">Check that the browser shows</span>
                <strong className="vx-passkey-code">
                  {prompt.code.slice(0, 3)} {prompt.code.slice(3)}
                </strong>
                <span className="vx-passkey-status">
                  <span className="vx-passkey-pulse" aria-hidden />
                  Waiting for you, {remaining(prompt.deadline)}
                </span>
              </div>
            ) : (
              <p className="wm-muted">Opening your browser…</p>
            )}
            <div className="wm-modal-actions">
              <Button onClick={cancel}>Cancel</Button>
            </div>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
