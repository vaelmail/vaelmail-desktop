import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { copyText } from "@/lib/copy-text";
import type { MailInsights } from "@/lib/mail/types";
import { IconButton } from "@/ui/controls";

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
    <IconButton
      label={copied ? "Code copied" : "Copy verification code " + code.value}
      onClick={() => void copy()}
      onBlur={() => setCopied(false)}
      className="wm-copy-code"
    >
      {compact && <span>{code.value}</span>}
      {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
    </IconButton>
  );
  return compact ? (
    button
  ) : (
    <div className="wm-code-block" data-source-message={code.messageId}>
      <div>
        <span>Verification code</span>
        <strong>{code.value}</strong>
      </div>
      {button}
    </div>
  );
}
