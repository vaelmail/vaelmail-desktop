import type { GraphicsMode } from "@/lib/bridge/desktop";
import { VaelSelect } from "@/ui/select";
import { SettingRow } from "@/ui/setting-row";
import { useAppInfo } from "./use-app-info";
import { useDesktopSettings } from "./use-desktop-settings";

const states = {
  full: "Right now: the fast way.",
  adjusted: "Right now: the fast way, with a small change for your graphics card.",
  compatible: "Right now: the safe way.",
};

export function GraphicsSection() {
  const { settings, update } = useDesktopSettings();
  const info = useAppInfo();
  if (!settings || info?.os !== "linux") return null;

  return (
    <SettingRow
      title="Drawing the window"
      description={`If VaelMail ever closes by itself, the next start uses the safe way. ${states[info.graphics]} Changes work after a restart.`}
    >
      <VaelSelect
        aria-label="Drawing the window"
        value={settings.graphics}
        onChange={(event) =>
          void update((current) => ({
            ...current,
            graphics: event.target.value as GraphicsMode,
          }))
        }
      >
        <option value="auto">Choose for me</option>
        <option value="full">Always the fast way</option>
        <option value="compatible">Always the safe way</option>
      </VaelSelect>
    </SettingRow>
  );
}
