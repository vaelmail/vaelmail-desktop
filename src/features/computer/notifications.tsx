import { useEffect, useState } from "react";
import { toast } from "sonner";
import { bridge } from "@/lib/bridge";
import type { NotificationPermission } from "@/lib/bridge/desktop";
import { Button } from "@/ui/controls";
import { SettingRow, SwitchRow } from "@/ui/setting-row";
import { useMail } from "@/features/mailbox/context";
import { useDesktopSettings } from "./use-desktop-settings";

const blocked = "Your system blocks alerts. Allow VaelMail in its settings.";

export function NotificationsSection() {
  const { settings, update } = useDesktopSettings();
  const { data, setSettings } = useMail();
  const [permission, setPermission] = useState<NotificationPermission>("unknown");

  useEffect(() => {
    void bridge.desktop
      .notificationPermission()
      .then(setPermission)
      .catch(() => undefined);
  }, []);

  if (!settings) return null;
  const server = data.mailbox.settings.desktopNotifications;

  return (
    <>
      <SwitchRow
        title="Alerts for new mail"
        checked={server && settings.notifications.enabled}
        onChange={async (enabled) => {
          if (enabled && permission !== "granted") {
            const result = await bridge.desktop.requestNotificationPermission();
            setPermission(result);
            if (result === "denied") {
              toast.error(blocked);
              return;
            }
          }
          await Promise.all([
            setSettings({ desktopNotifications: enabled }),
            update((current) => ({
              ...current,
              notifications: { ...current.notifications, enabled },
            })),
          ]);
        }}
      />
      <SwitchRow
        title="Show who wrote and the subject"
        description="Anyone who can see your screen can read it."
        checked={settings.notifications.showSender}
        onChange={(showSender) =>
          void update((current) => ({
            ...current,
            notifications: { ...current.notifications, showSender },
          }))
        }
      />
      <SwitchRow
        title="Play a sound"
        checked={settings.notifications.sound}
        onChange={(sound) =>
          void update((current) => ({
            ...current,
            notifications: { ...current.notifications, sound },
          }))
        }
      />
      <SettingRow title="Test" {...(permission === "denied" ? { description: blocked } : {})}>
        <Button onClick={() => void bridge.desktop.testNotification()}>Send a test alert</Button>
      </SettingRow>
      <SettingRow title="No alerts for a while">
        <Button onClick={() => void bridge.desktop.pauseNotifications(60)}>1 hour</Button>
        <Button onClick={() => void bridge.desktop.pauseNotifications(60 * 24)}>
          Until tomorrow
        </Button>
        <Button onClick={() => void bridge.desktop.pauseNotifications(null)}>Turn on again</Button>
      </SettingRow>
    </>
  );
}
