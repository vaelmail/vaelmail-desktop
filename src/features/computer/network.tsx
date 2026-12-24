import { useEffect, useState } from "react";
import { toast } from "sonner";
import { bridge } from "@/lib/bridge";
import type { ProxyMode } from "@/lib/bridge/desktop";
import { Button } from "@/ui/controls";
import { VaelSelect } from "@/ui/select";
import { SettingRow } from "@/ui/setting-row";
import { useDesktopSettings } from "./use-desktop-settings";

export function NetworkSection() {
  const { settings, update } = useDesktopSettings();
  const [url, setUrl] = useState("");
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (settings) setUrl(settings.proxy.url);
  }, [settings]);

  if (!settings) return null;

  const test = async () => {
    setTesting(true);
    try {
      const result = await bridge.desktop.testConnection();
      if (result.ok) toast.success("We reached vaelmail.com");
      else toast.error("We could not reach vaelmail.com");
    } finally {
      setTesting(false);
    }
  };

  return (
    <>
      <SettingRow
        title="How VaelMail connects"
        description="You can send everything through your own proxy, such as Tor at socks5h://127.0.0.1:9050."
      >
        <VaelSelect
          aria-label="How VaelMail connects"
          value={settings.proxy.mode}
          onChange={(event) =>
            void update((current) => ({
              ...current,
              proxy: { ...current.proxy, mode: event.target.value as ProxyMode },
            }))
          }
        >
          <option value="system">Like the rest of my system</option>
          <option value="none">Directly, no proxy</option>
          <option value="manual">Through my own proxy</option>
        </VaelSelect>
      </SettingRow>
      {settings.proxy.mode === "manual" && (
        <SettingRow title="Proxy address" description="An http, https or socks5h address.">
          <input
            aria-label="Proxy address"
            value={url}
            placeholder="socks5h://127.0.0.1:9050"
            spellCheck={false}
            onChange={(event) => setUrl(event.target.value)}
            onBlur={() =>
              void update((current) => ({ ...current, proxy: { ...current.proxy, url } }))
            }
          />
        </SettingRow>
      )}
      <SettingRow title="Test the connection" description="See if VaelMail can reach the server.">
        <Button busy={testing} onClick={() => void test()}>
          Test
        </Button>
      </SettingRow>
    </>
  );
}
