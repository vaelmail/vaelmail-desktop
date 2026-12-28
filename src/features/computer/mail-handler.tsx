import { toast } from "sonner";
import { bridge } from "@/lib/bridge";
import { Button } from "@/ui/controls";
import { SettingRow } from "@/ui/setting-row";
import { portableNote } from "./startup";
import { useAppInfo } from "./use-app-info";

export function MailHandlerSection() {
  const info = useAppInfo();
  const supported = info?.mailHandler ?? true;

  return (
    <SettingRow
      title="Use VaelMail for email links"
      {...(supported ? {} : { description: portableNote })}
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
