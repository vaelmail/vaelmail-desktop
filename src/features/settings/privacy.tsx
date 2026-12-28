import { toast } from "sonner";
import { MailboxEncryption } from "@/features/dashboard/mailbox-encryption";
import { useMail } from "@/features/mailbox/context";
import { recovery } from "@/lib/mail/client";
import { settingId } from "@/lib/mail/settings-registry";
import type { Settings } from "@/lib/mail/types";
import { Button } from "@/ui/controls";
import { SelectRow, Set, SettingRow, SwitchRow } from "@/ui/setting-row";
import { AccountGate } from "./account-gate";

type Check = {
  [K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];

const reading: [Check, string, string, string?][] = [
  ["stripTrackingLinks", "Take tracking tags out of links", "strip tracking links"],
  [
    "blockTrackingPixels",
    "Keep tracking pictures blocked",
    "block tracking pixels",
    "Even when you load the other pictures. Some trackers look like normal pictures and still get through.",
  ],
  [
    "warnSuspiciousLinks",
    "Warn when a link goes somewhere else than it says",
    "warn about suspicious links",
  ],
];

const sending: [Check, string, string, string?][] = [
  [
    "stripMetadata",
    "Remove hidden details from files",
    "strip metadata",
    "Such as the place a photo was taken. Documents may lose comments. Signed or unknown files ask you first.",
  ],
  ["attachmentReminder", "Remind me about a file I forgot", "missing attachment reminder"],
  [
    "addTrackingPixel",
    "Let me see if a message was opened",
    "add tracking pixel",
    "You choose again in each message. It works for 90 days, keeps only the time of the first opening, and mail scanners can set it off.",
  ],
];

export function PrivacySettings() {
  const { data, setSettings } = useMail();
  const s = data.mailbox.settings;
  const checks = (rows: typeof reading) =>
    rows.map(([key, title, anchor, help]) => (
      <SwitchRow
        key={key}
        title={title}
        anchor={anchor}
        description={help}
        checked={s[key]}
        onChange={(on) => setSettings({ [key]: on })}
      />
    ));
  return (
    <>
      <AccountGate>
        <MailboxEncryption />
      </AccountGate>
      <Set title="While you read">
        <SelectRow
          title="Pictures in messages"
          description="Loading one can tell the sender that you opened the mail."
          anchor="message images"
          value={s.images}
          options={[
            ["block", "Never load"],
            ["ask", "Ask first"],
          ]}
          onChange={(images) => setSettings({ images })}
        />
        {checks(reading)}
        <p className="wm-help" id={settingId("message isolation")} tabIndex={-1}>
          Always on: messages cannot run code, and senders never get your cookies or IP address.
        </p>
      </Set>
      <Set title="Before you send">{checks(sending)}</Set>
      <Set title="On this computer" id="setting-privacy-computer">
        <SwitchRow
          title="Keep a copy of what I am writing"
          description="Brings back an unsaved draft after a crash. Signing out or locking deletes it, and it is never kept while your mailbox is encrypted."
          anchor="local draft recovery"
          checked={s.localRecovery}
          onChange={(localRecovery) => setSettings({ localRecovery })}
        />
        <SettingRow title="Copies kept until now">
          <Button
            onClick={() =>
              void recovery.drafts
                .where("mailboxId")
                .equals(data.mailbox.id)
                .delete()
                .then(() => toast.success("Copies on this computer deleted"))
            }
          >
            Delete them
          </Button>
        </SettingRow>
      </Set>
    </>
  );
}
