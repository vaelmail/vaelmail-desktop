import type { CheckupItem } from "@/lib/encryption/api";

const controls: Record<string, string> = {
  "two-factor": "/dashboard/security?control=setting-two-factor-authentication",
  passkeys: "/dashboard/security?control=setting-passkeys",
  "recovery-codes": "/dashboard/security?control=setting-recovery-codes",
  encryption: "/dashboard/security?control=setting-mailbox-encryption",
  openpgp: "/dashboard/security?control=setting-mailbox-encryption",
  activity: "/dashboard/security?control=setting-security-events",
  sessions: "/dashboard/security?control=setting-sessions",
  "app-passwords": "/dashboard/security?control=setting-mail-apps",
  inactivity: "/dashboard/data?control=setting-inactivity",
  "account-number": "/dashboard/security?control=setting-account-key",
};

export function checkupHref(href: string | undefined) {
  if (!href || !href.startsWith("/") || href.startsWith("//") || href.includes("\\")) return null;
  return controls[href.split("#")[1] || ""] || href;
}

const titles: Record<string, string> = {
  second_factor: "Second lock",
  passkey: "Passkey",
  recovery_codes: "Backup codes",
  mailbox_encryption: "Encrypted mailbox",
  openpgp: "OpenPGP key",
  sign_in_alerts: "Sign-in alerts",
  sessions: "Signed-in browsers",
  app_passwords: "Mail app passwords",
  inactivity: "Closing an unused account",
  account_number: "Account number",
};

const scored = new Set(["second_factor", "passkey", "recovery_codes", "sessions", "app_passwords"]);

export type ChecklistItem = CheckupItem & { optional: boolean };

export function checklist(items: CheckupItem[]): ChecklistItem[] {
  const locked = items.some((item) => item.id === "second_factor" && item.status === "ok");
  return items.map((item) => {
    const next: ChecklistItem = {
      ...item,
      title: titles[item.id] || item.title,
      optional: !scored.has(item.id),
    };
    if (item.id === "passkey" && locked && item.status !== "ok")
      return {
        ...next,
        status: "ok",
        detail: "You already have a second lock. A passkey is one more way.",
      };
    if (item.id === "inactivity" && item.status !== "ok")
      return { ...next, status: "ok", detail: "Your account is never deleted for being unused." };
    if (item.id === "account_number" && item.status !== "ok")
      return { ...next, status: "ok", detail: "You can replace it if someone may have seen it." };
    return next;
  });
}

export function checkupScore(items: ChecklistItem[]) {
  const counted = items.filter((item) => !item.optional);
  return {
    total: counted.length,
    done: counted.filter((item) => item.status === "ok").length,
    missing: counted.filter((item) => item.status !== "ok"),
  };
}
