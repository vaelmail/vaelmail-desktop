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
      <h2 className="vx-settings-group">Window and start</h2>
      <StartupSection />
      <MailHandlerSection />
      <GraphicsSection />
      <h2 className="vx-settings-group">Reading without internet</h2>
      <OfflineCacheSection />
      <h2 className="vx-settings-group">Connection</h2>
      <NetworkSection />
      <h2 className="vx-settings-group">Updates</h2>
      <UpdatesSection />
    </>
  );
}

export { NotificationsSection };
