import { toast } from "sonner";
import { bridge } from "@/lib/bridge";
import { Button } from "@/ui/controls";
import { SettingRow } from "@/ui/setting-row";
import { useAppInfo } from "./use-app-info";

const platform = navigator.userAgent.includes("Mac")
  ? "macos"
  : navigator.userAgent.includes("Windows")
    ? "windows"
    : "linux";

const descriptions = {
  macos: "Email links open here. macOS may ask you to confirm.",
  windows: "Email links open here. Windows shows its settings so you can confirm.",
  linux: "Email links on websites open a new message here.",
};

export function MailHandlerSection() {
  const info = useAppInfo();
  const supported = info?.mailHandler ?? true;

  return (
    <SettingRow
      title="Use VaelMail for email links"
      description={
        supported
          ? descriptions[platform]
          : "A portable copy leaves no trace on a computer, so it can't do this."
      }
    >
      {supported && (
        <Button
          onClick={async () => {
            const registered = await bridge.desktop.registerMailHandler();
            if (registered) toast.success("Email links now open in VaelMail");
            else toast.error("Your system did not accept the change");
          }}
        >
          Use VaelMail
        </Button>
      )}
    </SettingRow>
  );
}
