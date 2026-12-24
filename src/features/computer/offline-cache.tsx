import { useEffect, useState } from "react";
import { toast } from "sonner";
import { bridge } from "@/lib/bridge";
import { Confirm } from "@/ui/controls";
import { Button } from "@/ui/controls";
import { SettingRow, SwitchRow } from "@/ui/setting-row";
import { useDesktopSettings } from "./use-desktop-settings";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function OfflineCacheSection() {
  const { settings, update } = useDesktopSettings();
  const [size, setSize] = useState(0);
  const [keychain, setKeychain] = useState(true);

  useEffect(() => {
    void bridge.cache
      .size()
      .then(setSize)
      .catch(() => undefined);
    void bridge.desktop
      .info()
      .then((info) => setKeychain(info.keychain))
      .catch(() => undefined);
  }, []);

  if (!settings) return null;

  return (
    <>
      <SwitchRow
        title="Keep recent mail on this computer"
        description={
          keychain
            ? "In one encrypted file. VaelMail opens at once and you can read without internet."
            : "Your system has no safe place for the key, so this is off."
        }
        checked={settings.cache.enabled && keychain}
        disabled={!keychain}
        onChange={(enabled) =>
          void update((current) => ({ ...current, cache: { ...current.cache, enabled } }))
        }
      />
      <SwitchRow
        title="Also when my mailbox is encrypted"
        description="Off to start: mail from an encrypted mailbox is never written to disk."
        checked={settings.cache.encryptedMailboxes}
        disabled={!settings.cache.enabled || !keychain}
        onChange={(encryptedMailboxes) =>
          void update((current) => ({
            ...current,
            cache: { ...current.cache, encryptedMailboxes },
          }))
        }
      />
      <SettingRow title="Space it takes" description={`${formatSize(size)} on this computer.`}>
        <Confirm
          title="Delete the saved mail?"
          description="Only the copy on this computer goes. Your mailbox stays as it is."
          confirm="Delete the copy"
          danger
          trigger={(open) => <Button onClick={open}>Delete the copy</Button>}
          action={async () => {
            await bridge.cache.clear();
            setSize(await bridge.cache.size());
            toast.success("Saved mail deleted");
          }}
        />
      </SettingRow>
    </>
  );
}
