import { useContext, useId, type ReactNode } from "react";
import { toast } from "sonner";
import { copyText } from "@/lib/copy-text";
import { passkeyFactor } from "@/lib/bridge";
import { Button, Modal } from "@/ui/controls";
import { Set } from "@/ui/setting-row";
import { AccountContext } from "./context";

export const AccountDialog = Modal;

export function AccountSection({
  title,
  description,
  children,
  id,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <Set title={title} {...(id ? { id } : {})} help={description}>
      {children}
    </Set>
  );
}
export const digits = (value: string) => value.replace(/\D/g, "").slice(0, 16);
export const digitCount = (value: string) =>
  value ? `${value.length} of 16 digits.` : "16 digits.";

export function VerificationFields({
  number,
  factor,
  onNumber,
  onFactor,
  twoFactor,
  busy,
}: {
  number: string;
  factor: string;
  onNumber: (value: string) => void;
  onFactor: (value: string) => void;
  twoFactor: boolean;
  busy: boolean;
}) {
  const id = useId();
  const hasPasskeys = !!useContext(AccountContext)?.account.security.passkeyCount;
  const usingPasskey = factor === passkeyFactor;
  return (
    <fieldset className="wm-verify" disabled={busy}>
      <legend>Confirm it&#39;s you</legend>
      <label htmlFor={id + "-number"}>Account number</label>
      <input
        id={id + "-number"}
        name="accountKey"
        required
        pattern="[0-9]{16}"
        aria-describedby={id + "-count"}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={40}
        value={number}
        onChange={(e) => onNumber(digits(e.target.value))}
        spellCheck={false}
      />
      <p className="wm-help" id={id + "-count"}>
        {digitCount(number)} Only you have this number. We cannot get it back.
      </p>
      {twoFactor && hasPasskeys && (
        <div className="wm-row">
          <Button onClick={() => onFactor(usingPasskey ? "" : passkeyFactor)}>
            {usingPasskey ? "Use a code instead" : "Use a passkey"}
          </Button>
          {usingPasskey && (
            <p className="wm-help">Your browser opens to check the passkey when you continue.</p>
          )}
        </div>
      )}
      {twoFactor && !usingPasskey && (
        <>
          <label htmlFor={id + "-factor"}>Code from your app, or a backup code</label>
          <input
            id={id + "-factor"}
            name="factor"
            required
            autoComplete="one-time-code"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={80}
            value={factor}
            onChange={(e) => onFactor(e.target.value)}
          />
        </>
      )}
    </fieldset>
  );
}
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="wm-modal-actions">{children}</div>;
}
export function SecretValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="wm-secret">
      <span>{label}</span>
      <div>
        <code translate="no">{value}</code>
        <CopyButton value={value} />
      </div>
    </div>
  );
}
export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  return (
    <Button
      onClick={() =>
        void copyText(value)
          .then(() => toast.success("Copied"))
          .catch(() => toast.error("We could not copy it. Select the text and copy it yourself."))
      }
    >
      {label}
    </Button>
  );
}
export function InlineError({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="wm-field-error">
      {message}
    </p>
  ) : null;
}
