import { useAccount } from "@/features/dashboard/context";
import { sizeText as formatSize } from "@/features/mail/mail-text";
import { ProductionBilling } from "@/features/dashboard/production-billing";
import { MailLink } from "@/ui/controls";
import { Set } from "@/ui/setting-row";
import { AccountGate } from "./account-gate";

const kinds: [RegExp, string][] = [
  [/^image/, "Images"],
  [/^audio\//, "Audio"],
  [/^video\//, "Video"],
  [/pdf|document|text\/|sheet|presentation|officedocument/, "Documents"],
];

function Storage() {
  const { account } = useAccount();
  const { storage, plan } = account;
  const share = storage.limit > 0 ? (storage.used / storage.limit) * 100 : 0;
  const files: Record<string, number> = {};
  for (const [type, bytes] of Object.entries(storage.attachmentTypes || {})) {
    const kind = kinds.find(([pattern]) => pattern.test(type))?.[1] ?? "Other files";
    files[kind] = (files[kind] ?? 0) + bytes;
  }
  const rows = [
    ["Messages", storage.messages],
    ["Drafts", storage.drafts],
    ["Files in messages", storage.attachments],
    ["Files you uploaded", storage.sources],
  ] as const;

  return (
    <Set
      title="Storage"
      id="setting-storage-plan"
      action={<strong>{`${formatSize(storage.used)} of ${formatSize(storage.limit)}`}</strong>}
    >
      <progress
        value={Math.min(storage.used, storage.limit)}
        max={Math.max(1, storage.limit)}
        aria-label="Storage used"
      />
      {share >= 80 && (
        <p className="wm-notice" data-tone={share >= 100 ? "bad" : undefined} role="status">
          {share >= 100
            ? "Your mailbox is full, so new mail cannot arrive."
            : "Your mailbox is nearly full."}{" "}
          {plan === "plus"
            ? "Delete some mail or files."
            : "Delete some mail, or get Plus for more room."}
        </p>
      )}
      {storage.breakdownAvailable && (
        <dl className="wm-facts">
          {rows
            .filter(([, bytes]) => bytes > 0)
            .map(([label, bytes]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {formatSize(bytes)}
                  {label === "Files in messages" &&
                    Object.keys(files).length > 0 &&
                    ` (${Object.entries(files)
                      .sort((a, b) => b[1] - a[1])
                      .map(([kind, size]) => `${kind.toLowerCase()} ${formatSize(size)}`)
                      .join(", ")})`}
                </dd>
              </div>
            ))}
        </dl>
      )}
      <p className="wm-row">
        <MailLink className="wm-button" href="/webmail/search?q=has%3Aattachment">
          Find mail with files
        </MailLink>
        <MailLink className="wm-button" href="/webmail/trash">
          Open Trash
        </MailLink>
      </p>
    </Set>
  );
}

export function StorageSettings() {
  return (
    <AccountGate>
      <Storage />
      <ProductionBilling />
    </AccountGate>
  );
}
