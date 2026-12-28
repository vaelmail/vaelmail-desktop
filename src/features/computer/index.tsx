import { Set } from "@/ui/setting-row";
import { GraphicsSection } from "./graphics";
import { MailHandlerSection } from "./mail-handler";
import { NetworkSection } from "./network";
import { NotificationsSection } from "./notifications";
import { OfflineCacheSection } from "./offline-cache";
import { StartupSection } from "./startup";
import { UpdatesSection } from "./updates";

export function ComputerSettings() {
  return (
    <>
      <Set title="Window and start">
        <StartupSection />
        <MailHandlerSection />
        <GraphicsSection />
      </Set>
      <Set title="Reading without internet">
        <OfflineCacheSection />
      </Set>
      <Set title="Connection">
        <NetworkSection />
      </Set>
      <Set title="Updates">
        <UpdatesSection />
      </Set>
    </>
  );
}

export { NotificationsSection };
