import { useContext, useId, type ReactNode } from "react";
import { toast } from "sonner";
import { CopyIcon } from "@phosphor-icons/react";
import { copyText } from "@/lib/copy-text";
import { passkeyFactor } from "@/lib/bridge";
import { Button, Modal } from "@/ui/controls";
import { AccountContext } from "./context";

export function AccountDialog(props: Parameters<typeof Modal>[0]) {
  return <Modal {...props} className="da-overlay" />;
}
export function AccountSection({
  title,
  description,
  children,
  id,
  danger = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  id?: string;
  danger?: boolean;
}) {
  return (
    <section
      className={"da-section da-panel" + (danger ? " da-danger-section" : "")}
      id={id}
      tabIndex={id ? -1 : undefined}
    >
      <div className="da-panel-heading">
        <h2>{title}</h2>
        {description && <p className="da-muted">{description}</p>}
      </div>
      {children}
    </section>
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
    <fieldset className="da-verification" disabled={busy}>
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
      <p className="da-field-help" id={id + "-count"}>
        {digitCount(number)} Only you have this number. We cannot get it back.
      </p>
      {twoFactor && hasPasskeys && (
        <div className="da-inline-actions">
          <Button onClick={() => onFactor(usingPasskey ? "" : passkeyFactor)}>
            {usingPasskey ? "Use a code instead" : "Use a passkey"}
          </Button>
          {usingPasskey && (
            <p className="da-field-help">
              Your browser opens to check the passkey when you continue.
            </p>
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
  return <div className="da-dialog-actions">{children}</div>;
}
export function SecretValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="da-secret-value">
      <span>{label}</span>
      <div>
        <code translate="no">{value}</code>
        <CopyButton value={value} label={"Copy " + label.toLowerCase()} />
      </div>
    </div>
  );
}
export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  return (
    <Button
      aria-label={label}
      onClick={() =>
        void copyText(value)
          .then(() => toast.success("Copied"))
          .catch(() => toast.error("We could not copy it. Select the text and copy it yourself."))
      }
    >
      <CopyIcon size={16} aria-hidden />
      {label}
    </Button>
  );
}
export function InlineError({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="da-error">
      {message}
    </p>
  ) : null;
}
