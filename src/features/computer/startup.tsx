import { SwitchRow } from "@/ui/setting-row";
import { useAppInfo } from "./use-app-info";
import { useDesktopSettings } from "./use-desktop-settings";

export const portableNote = "A portable copy leaves no trace on a computer, so it cannot do this.";

export function StartupSection() {
  const { settings, update } = useDesktopSettings();
  const info = useAppInfo();
  if (!settings) return null;
  const autostart = info?.autostart ?? true;

  return (
    <>
      <SwitchRow
        title="Keep running in the tray"
        description="Closing the window hides VaelMail, and new mail still reaches you."
        checked={settings.closeToTray}
        onChange={(closeToTray) => void update((current) => ({ ...current, closeToTray }))}
      />
      <SwitchRow
        title="Start with this computer"
        {...(autostart ? {} : { description: portableNote })}
        disabled={!autostart}
        checked={settings.autostart && autostart}
        onChange={(autostart) => void update((current) => ({ ...current, autostart }))}
      />
      <SwitchRow
        title="Start in the tray, without a window"
        checked={settings.startHidden}
        onChange={(startHidden) => void update((current) => ({ ...current, startHidden }))}
      />
      <SwitchRow
        title="Show in the tray when there is unread mail"
        checked={settings.trayUnreadDot}
        onChange={(trayUnreadDot) => void update((current) => ({ ...current, trayUnreadDot }))}
      />
    </>
  );
}
