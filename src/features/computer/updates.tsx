import { useEffect, useState } from "react";
import { toast } from "sonner";
import { bridge, on } from "@/lib/bridge";
import type { UpdateInfo } from "@/lib/bridge/desktop";
import { Button } from "@/ui/controls";
import { SettingRow, SwitchRow } from "@/ui/setting-row";
import { useAppInfo } from "./use-app-info";
import { useDesktopSettings } from "./use-desktop-settings";

const releases = "https://github.com/vaelmail/vaelmail-desktop/releases/latest";

export function UpdatesSection() {
  const { settings, update } = useDesktopSettings();
  const [supported, setSupported] = useState(false);
  const [available, setAvailable] = useState<UpdateInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const info = useAppInfo();
  const portable = info?.packaged === "portable";
  const version = info ? `version ${info.version}` : "this version";

  useEffect(() => {
    void bridge.desktop.updates
      .supported()
      .then(setSupported)
      .catch(() => undefined);
    const listening = on("updates:progress", ({ received, total }) => {
      setProgress(total ? Math.round((received / total) * 100) : null);
    });
    return () => void listening.then((unlisten) => unlisten());
  }, []);

  if (!settings) return null;

  const check = async () => {
    setChecking(true);
    try {
      const found = await bridge.desktop.updates.check();
      setAvailable(found);
      if (!found) toast.success("You have the newest version");
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : "We could not look for updates");
    } finally {
      setChecking(false);
    }
  };

  const install = async () => {
    setProgress(0);
    try {
      await bridge.desktop.updates.install();
    } catch (failure) {
      setProgress(null);
      toast.error(typeof failure === "string" ? failure : "The update could not be installed");
    }
  };

  return (
    <>
      <SwitchRow
        title="Look for updates by itself"
        description="Asks GitHub. Nothing about your account is sent."
        checked={settings.updates.auto}
        disabled={!supported}
        onChange={(auto) => void update((current) => ({ ...current, updates: { auto } }))}
      />
      <SettingRow
        title="Version"
        description={
          portable
            ? "A portable copy does not update itself. Download the newest one and replace this file. Your data folder stays."
            : !supported
              ? "This build is updated by your package manager, or by downloading it again."
              : available
                ? `Version ${available.version} is ready.`
                : `You have ${version}.`
        }
      >
        {portable ? (
          <Button onClick={() => void bridge.files.openExternal(releases)}>Open downloads</Button>
        ) : (
          <Button
            busy={checking}
            disabled={!supported || progress !== null}
            onClick={() => void check()}
          >
            Look now
          </Button>
        )}
        {available && (
          <Button primary disabled={progress !== null} onClick={() => void install()}>
            {progress === null ? "Install and restart" : `Downloading ${progress}%`}
          </Button>
        )}
      </SettingRow>
    </>
  );
}
