import { useEffect, useState } from "react";
import { toast } from "sonner";
import { copyText } from "@/lib/copy-text";
import type { MailInsights } from "@/lib/mail/types";

export function CodeCopy({
  code,
  compact = false,
}: {
  code: NonNullable<MailInsights["detectedCode"]>;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await copyText(code.value);
      setCopied(true);
      toast.success("Code copied");
    } catch {
      toast.error("We could not copy the code. Select it in the message and copy it.");
    }
  };
  const button = (
    <button
      type="button"
      aria-label={copied ? "Code copied" : "Copy verification code " + code.value}
      title={copied ? "Code copied" : "Copy this code"}
      onClick={() => void copy()}
      onBlur={() => setCopied(false)}
      className="wm-copy-code"
    >
      {copied ? "Copied" : compact ? "Copy " + code.value : "Copy"}
    </button>
  );
  return compact ? (
    button
  ) : (
    <div className="wm-code-block" data-source-message={code.messageId}>
      <span>Sign-in code</span>
      <strong>{code.value}</strong>
      {button}
    </div>
  );
}
