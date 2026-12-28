import type { Authenticity } from "@/lib/mail/types";

const sources: Record<Authenticity["source"], string> = {
  vael: "Checked by VaelMail when the message arrived",
  legacy: "Checked by the old reca.st server when the message arrived",
  internal: "Sent through VaelMail by a signed-in account",
  own: "Sent from this account",
  none: "No checks were recorded for this message",
};

const verdicts: Record<Authenticity["verdict"], string> = {
  verified: "It really comes from this sender",
  unverified: "The sender could not be proven",
  spoofed: "It may not come from this sender",
};

export function SenderWarning({
  authenticity: a,
  from,
}: {
  authenticity: Authenticity | undefined;
  from: string;
}) {
  if (!a || a.source === "own") return null;
  if (a.verdict !== "spoofed" && !a.warnings.length) return null;
  const spoofed = a.verdict === "spoofed";
  return (
    <div
      className="wm-notice wm-sender-warning"
      data-tone={spoofed ? "bad" : undefined}
      role="alert"
    >
      <div>
        <strong>
          {spoofed ? `This may not be from ${from}.` : "Be careful with this message."}
        </strong>{" "}
        {spoofed && "It failed the checks that prove who sent it. Do not open its links or files."}
        {[...a.reasons, ...a.warnings].map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </div>
  );
}

export function senderChecks(a: Authenticity | undefined): [string, string][] {
  if (!a) return [];
  const checked = a.source === "vael" || a.source === "legacy";
  return [
    ["Sender check", verdicts[a.verdict]],
    ["Checked by", sources[a.source]],
    ...(checked
      ? ([
          ["SPF", (a.spf || "none") + (a.spfDomain ? ` (${a.spfDomain})` : "")],
          [
            "DKIM",
            a.dkim.map((d) => d.result + (d.domain ? ` (${d.domain})` : "")).join(", ") || "none",
          ],
          ["DMARC", (a.dmarc || "none") + (a.dmarcPolicy ? ` (policy ${a.dmarcPolicy})` : "")],
        ] as [string, string][])
      : []),
  ];
}
