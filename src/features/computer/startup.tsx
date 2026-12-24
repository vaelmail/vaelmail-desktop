import { SwitchRow } from "@/ui/setting-row";
import { useAppInfo } from "./use-app-info";
import { useDesktopSettings } from "./use-desktop-settings";

export function StartupSection() {
  const { settings, update } = useDesktopSettings();
  const info = useAppInfo();
  if (!settings) return null;
  const autostart = info?.autostart ?? true;

  return (
    <>
      <SwitchRow
        title="Keep running in the tray"
        description="Closing the window hides VaelMail, so new mail still reaches you."
        checked={settings.closeToTray}
        onChange={(closeToTray) => void update((current) => ({ ...current, closeToTray }))}
      />
      <SwitchRow
        title="Start with this computer"
        description={
          autostart
            ? "Opens VaelMail when you log in."
            : "A portable copy leaves no trace on a computer, so it can't do this."
        }
        disabled={!autostart}
        checked={settings.autostart && autostart}
        onChange={(autostart) => void update((current) => ({ ...current, autostart }))}
      />
      <SwitchRow
        title="Start hidden"
        description="When it starts with this computer, stay in the tray and open no window."
        checked={settings.startHidden}
        onChange={(startHidden) => void update((current) => ({ ...current, startHidden }))}
      />
      <SwitchRow
        title="Mark unread mail in the tray"
        description="The tray icon changes while you have unread mail."
        checked={settings.trayUnreadDot}
        onChange={(trayUnreadDot) => void update((current) => ({ ...current, trayUnreadDot }))}
      />
    </>
  );
}
