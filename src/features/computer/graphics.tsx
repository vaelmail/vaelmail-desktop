import type { GraphicsMode } from "@/lib/bridge/desktop";
import { VaelSelect } from "@/ui/select";
import { SettingRow } from "@/ui/setting-row";
import { useAppInfo } from "./use-app-info";
import { useDesktopSettings } from "./use-desktop-settings";

const states = {
  full: "In use now: fast.",
  adjusted: "In use now: fast, with a small change for your graphics card.",
  compatible: "In use now: safe.",
};

export function GraphicsSection() {
  const { settings, update } = useDesktopSettings();
  const info = useAppInfo();
  if (!settings || info?.os !== "linux") return null;

  return (
    <SettingRow
      title="Graphics"
      description={`${states[info.graphics]} Choose Safe if the window stays empty or closes by itself. It counts from the next start.`}
    >
      <VaelSelect
        aria-label="Graphics"
        value={settings.graphics}
        onChange={(event) =>
          void update((current) => ({
            ...current,
            graphics: event.target.value as GraphicsMode,
          }))
        }
      >
        <option value="auto">Automatic</option>
        <option value="full">Fast</option>
        <option value="compatible">Safe</option>
      </VaelSelect>
    </SettingRow>
  );
}
