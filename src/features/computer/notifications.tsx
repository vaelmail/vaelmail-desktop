import { useEffect, useState } from "react";
import { toast } from "sonner";
import { bridge } from "@/lib/bridge";
import type { NotificationPermission } from "@/lib/bridge/desktop";
import { Button } from "@/ui/controls";
import { SettingRow, SwitchRow } from "@/ui/setting-row";
import { useMail } from "@/features/mailbox/context";
import { useDesktopSettings } from "./use-desktop-settings";

const permissionLabel: Record<NotificationPermission, string> = {
  granted: "Your system allows alerts.",
  denied: "Your system blocks alerts. Allow VaelMail in its settings.",
  unknown: "Your system will ask you the first time.",
};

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
        description="Shows an alert when mail arrives while you do something else."
        checked={server && settings.notifications.enabled}
        onChange={async (enabled) => {
          if (enabled && permission !== "granted") {
            const result = await bridge.desktop.requestNotificationPermission();
            setPermission(result);
            if (result === "denied") {
              toast.error("Your system blocks alerts. Allow VaelMail in its settings.");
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
        description="Off to start, so nothing private shows on a locked or shared screen."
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
        description="Uses the mail sound of your system."
        checked={settings.notifications.sound}
        onChange={(sound) =>
          void update((current) => ({
            ...current,
            notifications: { ...current.notifications, sound },
          }))
        }
      />
      <SettingRow title="Try it" description={permissionLabel[permission]}>
        <Button onClick={() => void bridge.desktop.testNotification()}>Send a test alert</Button>
      </SettingRow>
      <SettingRow title="Take a break" description="No alerts for a while. Mail still arrives.">
        <Button onClick={() => void bridge.desktop.pauseNotifications(60)}>1 hour</Button>
        <Button onClick={() => void bridge.desktop.pauseNotifications(60 * 24)}>
          Until tomorrow
        </Button>
        <Button onClick={() => void bridge.desktop.pauseNotifications(null)}>
          Alerts on again
        </Button>
      </SettingRow>
    </>
  );
}
