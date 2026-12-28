import { NotificationsSection } from "@/features/computer";
import { useMail } from "@/features/mailbox/context";
import { setTextSize, useTextSize } from "@/lib/desktop/text-size";
import { openShortcuts } from "@/shell/commands";
import { useLayout } from "@/shell/layout";
import { Button } from "@/ui/controls";
import { ChoiceRow, Set, SettingRow, SwitchRow } from "@/ui/setting-row";

export function GeneralSettings() {
  const { data, setSettings } = useMail();
  const s = data.mailbox.settings;
  const layout = useLayout();
  const size = useTextSize();
  const place = s.reader === "full" ? "off" : layout.place;

  return (
    <>
      <Set title="How it looks">
        <ChoiceRow
          title="Colours"
          anchor="color theme"
          value={s.theme}
          options={[
            ["dark", "Dark"],
            ["light", "Light"],
            ["system", "Same as my computer"],
          ]}
          onChange={(theme) => setSettings({ theme })}
        />
        <ChoiceRow
          title="Text size"
          anchor="text size everywhere"
          value={size}
          options={[
            ["normal", "Normal"],
            ["large", "Large"],
            ["xl", "Extra large"],
          ]}
          onChange={setTextSize}
        />
        <ChoiceRow
          title="Text size inside messages"
          anchor="message text size"
          value={String(s.bodySize)}
          options={[
            ["14", "Small"],
            ["16", "Normal"],
            ["18", "Large"],
          ]}
          onChange={(next) => setSettings({ bodySize: Number(next) as typeof s.bodySize })}
        />
        <ChoiceRow
          title="Message list"
          anchor="inbox density"
          value={s.density}
          options={[
            ["comfortable", "Two lines"],
            ["compact", "One line, in columns"],
          ]}
          onChange={(density) => setSettings({ density })}
        />
        <SwitchRow
          title="Show the first words of a message"
          anchor="message previews"
          checked={s.previews}
          onChange={(previews) => setSettings({ previews })}
        />
        <ChoiceRow
          title="Where a message opens"
          anchor="reading pane"
          value={place}
          options={[
            ["right", "On the right"],
            ["below", "Below the list"],
            ["off", "On its own"],
          ]}
          onChange={(next) => {
            if (next !== "off") layout.set({ place: next });
            return setSettings({ reader: next === "off" ? "full" : "split" });
          }}
        />
      </Set>
      <Set title="Alerts" id="setting-desktop-notifications">
        <NotificationsSection />
        <SwitchRow
          title="Tell me inside VaelMail too"
          description="When a waiting message leaves, or one you put off comes back."
          anchor="mail activity in the app"
          checked={s.inAppNotifications}
          onChange={(inAppNotifications) => setSettings({ inAppNotifications })}
        />
      </Set>
      <Set title="Keyboard" id="setting-keyboard">
        <SwitchRow
          title="Single-key shortcuts"
          description="Such as R to reply and E to archive. They do nothing while you type."
          anchor="keyboard shortcuts"
          checked={s.shortcuts}
          onChange={(shortcuts) => setSettings({ shortcuts })}
        />
        <SettingRow title="All shortcuts">
          <Button onClick={openShortcuts}>Show</Button>
        </SettingRow>
      </Set>
    </>
  );
}
