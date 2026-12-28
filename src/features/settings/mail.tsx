import { useState } from "react";
import { useMail } from "@/features/mailbox/context";
import { ResourceList } from "@/features/mail/resource-list";
import { Button } from "@/ui/controls";
import { VaelSelect } from "@/ui/select";
import { SelectRow, Set, SettingRow, SwitchRow } from "@/ui/setting-row";

function localTime(zone: string) {
  try {
    const time = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: zone,
    }).format(new Date());
    return `It is ${time} there now.`;
  } catch {
    return "";
  }
}

function TimeZone() {
  const { data, request, refresh } = useMail();
  const [zone, setZone] = useState(data.mailbox.timezone);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = ["UTC", ...Intl.supportedValuesOf("timeZone").filter((entry) => entry !== "UTC")];
  if (!zones.includes(zone)) zones.unshift(zone);
  const save = (next: string) => {
    const previous = zone;
    setZone(next);
    setSaving(true);
    setError("");
    void request("timezone", "PATCH", { timezone: next })
      .then(refresh)
      .catch((failure: Error) => {
        setZone(previous);
        setError(failure.message);
      })
      .finally(() => setSaving(false));
  };
  return (
    <SettingRow
      title="Time zone"
      description={
        error ? (
          <span className="wm-field-error" role="alert">
            {error}
          </span>
        ) : (
          localTime(zone)
        )
      }
    >
      {here && here !== zone && (
        <Button disabled={saving} onClick={() => save(here)}>
          Use {here.replace(/_/g, " ")}
        </Button>
      )}
      <VaelSelect
        aria-label="Time zone"
        value={zone}
        disabled={saving}
        onChange={(event) => save(event.target.value)}
      >
        {zones.map((entry) => (
          <option key={entry} value={entry}>
            {entry.replace(/_/g, " ")}
          </option>
        ))}
      </VaelSelect>
    </SettingRow>
  );
}

export function MailSettings() {
  const { data, setSettings } = useMail();
  const s = data.mailbox.settings;
  return (
    <>
      <Set title="Reading">
        <SwitchRow
          title="Mark as read on open"
          checked={s.markRead}
          onChange={(markRead) => setSettings({ markRead })}
        />
        <SwitchRow
          title="Group conversations"
          checked={s.grouping}
          onChange={(grouping) => setSettings({ grouping })}
        />
        <SelectRow
          title="Default order"
          value={s.sort}
          options={[
            ["newest", "Newest first"],
            ["oldest", "Oldest first"],
          ]}
          onChange={(sort) => setSettings({ sort })}
        />
        <SelectRow
          title="After archiving or deleting"
          anchor="after moving a conversation"
          value={s.afterAction}
          options={[
            ["next", "Open the next message"],
            ["list", "Go back to the list"],
          ]}
          onChange={(afterAction) => setSettings({ afterAction })}
        />
      </Set>
      <Set title="Writing">
        <SelectRow
          title="Send new mail from"
          anchor="default sending identity"
          value={s.defaultIdentity}
          options={data.resources.identities.map((identity) => [identity.id, identity.email])}
          onChange={(defaultIdentity) => setSettings({ defaultIdentity })}
        />
        <SwitchRow
          title="Write without formatting"
          anchor="start in plain text"
          checked={s.plainText}
          onChange={(plainText) => setSettings({ plainText })}
        />
        <SelectRow
          title="Time to take a message back"
          anchor="undo send window"
          value={s.undoSeconds}
          options={[
            [0, "No wait"],
            [5, "5 seconds"],
            [10, "10 seconds"],
            [20, "20 seconds"],
            [30, "30 seconds"],
          ]}
          onChange={(undoSeconds) => setSettings({ undoSeconds })}
        />
        <TimeZone />
      </Set>
      <div id="setting-sending-identities" tabIndex={-1}>
        <ResourceList collection="identities" />
      </div>
      <ResourceList collection="folders" />
      <ResourceList collection="labels" />
      <ResourceList collection="saved-searches" />
      <ResourceList collection="rules" />
    </>
  );
}
