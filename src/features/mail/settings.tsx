import { VaelSelect } from "@/ui/select";
import { MailLink as Link } from "@/ui/controls";
import { WorkspaceLink } from "@/shell/app-link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useWindowLocation } from "@/shell/window-context";
import { toast } from "sonner";
import {
  CheckIcon,
  DesktopIcon,
  GearSixIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  SunIcon,
} from "@phosphor-icons/react";
import { recovery } from "@/lib/mail/client";
import { settingsSections, type Settings } from "@/lib/mail/types";
import { TextSizeChoice } from "@/shell/text-size";
import { useMail } from "@/features/mailbox/context";
import { useWindowCloseGuard } from "@/shell/close-guard";
import { Button } from "@/ui/controls";
import { ResourcesPanel } from "./resources";
import { ComputerSettings, NotificationsSection } from "@/features/computer";
import { ShortcutHelp } from "./shortcut-help";
import { PluginsPanel } from "./plugins";
import { settingId, searchSettings } from "@/lib/mail/settings-registry";
import { useQuery } from "@tanstack/react-query";
import { encryptionStatus } from "@/lib/encryption/api";
import { encryptionQueryKey } from "@/lib/encryption/api";
const descriptions: Record<string, string> = {
  appearance: "Colors, spacing and text size.",
  reading: "How your list and your messages behave.",
  compose: "How new messages start.",
  notifications: "When VaelMail tells you about mail.",
  privacy: "What mail is allowed to do.",
  plugins: "Extra checks while you read and write.",
  organization: "Folders, labels and saved searches.",
  rules: "Sort new mail by itself.",
  shortcuts: "Keys that do things faster.",
  computer: "How VaelMail behaves on this computer.",
};
const sectionLabels: Record<string, string> = {
  appearance: "Appearance",
  reading: "Inbox and reading",
  compose: "Writing",
  notifications: "Alerts",
  privacy: "Privacy",
  plugins: "Extra protection",
  organization: "Folders and labels",
  rules: "Rules",
  shortcuts: "Keyboard",
  computer: "This computer",
};
const sectionGroups: [string, string[]][] = [
  ["Look", ["appearance", "reading"]],
  ["Messages", ["compose", "notifications"]],
  ["Safety", ["privacy", "plugins"]],
  ["Sorting", ["organization", "rules"]],
  ["App", ["shortcuts", "computer"]],
];
const saveLabels = { idle: "", saving: "Saving", saved: "Saved", failed: "Not saved" };
export function SettingsPanel({
  section,
  controlTarget,
}: {
  section: string;
  controlTarget?: string | null;
}) {
  const { data, request, refresh, setSettings, settingsSave, retrySettings } = useMail(),
    s = data.mailbox.settings;
  const routeFocus = useWindowLocation().searchParams.get("control");
  const root = useRef<HTMLDivElement>(null);
  const focus = controlTarget === undefined ? routeFocus : controlTarget;
  useWindowCloseGuard(() => {
    if (settingsSave.status === "saving" || settingsSave.status === "failed")
      throw new Error(
        "Finish saving your preferences before closing Settings. Use Retry if a save failed.",
      );
  });
  useEffect(() => {
    if (!focus) return;
    const row = root.current?.querySelector<HTMLElement>("#" + CSS.escape(focus));
    if (row) {
      row.scrollIntoView({ block: "center" });
      (
        row.querySelector<HTMLElement>(".vael-select") ||
        row.querySelector<HTMLElement>("input,select,textarea,button,a") ||
        row
      ).focus({ preventScroll: true });
    }
  }, [focus, section]);
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    navRef.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [section]);
  const [timeStatus, setTimeStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle"),
    [timeError, setTimeError] = useState("");
  const [query, setQuery] = useState(""),
    [timezone, setTimezone] = useState(data.mailbox.timezone);
  const current = settingsSections.find(([id]) => id === section) || settingsSections[0];
  const save = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    void setSettings({ [key]: value });
  const saveTimezone = (zone: string) => {
    const previous = timezone;
    setTimezone(zone);
    setTimeStatus("saving");
    setTimeError("");
    void request("timezone", "PATCH", { timezone: zone })
      .then(refresh)
      .then(() => setTimeStatus("saved"))
      .catch((e) => {
        setTimezone(previous);
        setTimeStatus("failed");
        setTimeError(e.message);
      });
  };
  const zones = ["UTC", ...Intl.supportedValuesOf("timeZone").filter((zone) => zone !== "UTC")];
  if (!zones.includes(timezone)) zones.unshift(timezone);
  const toggle = (
    key: keyof Settings,
    title: string,
    description: string,
    anchor?: string,
    children?: ReactNode,
  ) => (
    <SettingRow title={title} description={description} anchor={anchor}>
      <Switch label={title} checked={!!s[key]} onChange={(on) => save(key, on as never)} />
      {children}
    </SettingRow>
  );
  const select = <K extends keyof Settings>(
    key: K,
    title: string,
    description: string,
    options: [Settings[K], string][],
    anchor?: string,
  ) => (
    <SettingRow title={title} description={description} anchor={anchor}>
      <VaelSelect
        aria-label={title}
        value={String(s[key])}
        onChange={(e) => {
          const option = options.find(([value]) => String(value) === e.target.value);
          if (option) save(key, option[0]);
        }}
      >
        {options.map(([value, label]) => (
          <option value={String(value)} key={String(value)}>
            {label}
          </option>
        ))}
      </VaelSelect>
    </SettingRow>
  );
  const blocks: Record<string, ReactNode> = {
    appearance: (
      <>
        <div
          className="wm-setting-row wm-setting-colors"
          id={settingId("color theme")}
          tabIndex={-1}
        >
          <div>
            <h2>Colors</h2>
            <p>Choose dark or light.</p>
          </div>
          <div className="wm-theme-preview" role="group" aria-label="Colors">
            {themes.map(([theme, label, Icon]) => (
              <button
                type="button"
                key={theme}
                className={theme === "system" ? "dark system" : theme}
                aria-pressed={s.theme === theme}
                onClick={() => save("theme", theme)}
              >
                <span className="wm-theme-window" aria-hidden="true">
                  <span className="wm-theme-caption">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="wm-theme-body">
                    <span className="wm-theme-line" />
                    <span className="wm-theme-line short" />
                    <span className="wm-theme-chip" />
                  </span>
                </span>
                <span className="wm-theme-name">
                  <Icon size={16} aria-hidden />
                  {label}
                </span>
              </button>
            ))}
          </div>
        </div>
        {select(
          "density",
          "Space between messages",
          "Make room, or see more at once.",
          [
            ["comfortable", "Roomy"],
            ["compact", "Tight"],
          ],
          "inbox density",
        )}
        {select(
          "reader",
          "Where a message opens",
          "Beside the list works on wide screens.",
          [
            ["split", "Beside the list"],
            ["full", "On its own"],
          ],
          "reading pane",
        )}
        {select("bodySize", "Message text size", "How big the words in a message are.", [
          [14, "Small"],
          [16, "Normal"],
          [18, "Large"],
        ])}
        <div className="wm-setting-row" id={settingId("text size everywhere")} tabIndex={-1}>
          <TextSizeChoice />
        </div>
      </>
    ),
    reading: (
      <>
        {toggle("markRead", "Mark as read on open", "Turn this off to mark mail yourself.")}
        {toggle("grouping", "Group conversations", "Keep replies together in the list.")}
        {select("sort", "Default order", "Which messages come first.", [
          ["newest", "Newest first"],
          ["oldest", "Oldest first"],
        ])}
        {select("afterAction", "After moving a conversation", "What you see next.", [
          ["next", "The next conversation"],
          ["list", "The list"],
        ])}
      </>
    ),
    compose: (
      <>
        {select(
          "defaultIdentity",
          "Send new mail from",
          "The address a new message starts with.",
          data.resources.identities.map((i) => [i.id, i.email]),
          "default sending identity",
        )}
        {toggle(
          "plainText",
          "Write without formatting",
          "You can change this in any message.",
          "start in plain text",
        )}
        {select(
          "undoSeconds",
          "Time to take a message back",
          "A message waits this long before it leaves.",
          [
            [0, "No wait"],
            [5, "5 seconds"],
            [10, "10 seconds"],
            [20, "20 seconds"],
            [30, "30 seconds"],
          ],
          "undo send window",
        )}
        <SettingRow
          title="Time zone"
          anchor="time zone"
          description="Used for dates and for mail you send later."
        >
          <div className="wm-zone">
            <VaelSelect
              aria-label="Time zone"
              value={timezone}
              onChange={(e) => saveTimezone(e.target.value)}
              disabled={timeStatus === "saving"}
            >
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replace(/_/g, " ")}
                </option>
              ))}
            </VaelSelect>
            <Button
              disabled={timeStatus === "saving"}
              onClick={() => saveTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone)}
            >
              Use this device&apos;s time zone
            </Button>
            {timeStatus === "failed" ? (
              <p role="alert">{timeError}</p>
            ) : (
              <p role="status">{timeStatus === "saving" ? "Saving" : localTime(timezone)}</p>
            )}
          </div>
        </SettingRow>
        <div id={settingId("sending identities")} tabIndex={-1}>
          <ResourcesPanel collection="identities" embedded />
        </div>
      </>
    ),
    notifications: (
      <>
        {toggle(
          "inAppNotifications",
          "Alerts inside VaelMail",
          "When a waiting message leaves or a snoozed one comes back.",
          "mail activity in the app",
        )}
        <div id={settingId("desktop notifications")} tabIndex={-1}>
          <NotificationsSection />
        </div>
        <p className="wm-settings-note">
          Mail you send later still leaves while you are away. Snoozed mail still comes back.
        </p>
      </>
    ),
    plugins: <PluginsPanel />,
    computer: <ComputerSettings />,
    privacy: (
      <>
        {toggle(
          "localRecovery",
          "Unsaved drafts on this device",
          "Off to start. When on, this computer keeps a copy of what you are writing. Signing out or locking deletes it. It is never kept while your mailbox is encrypted.",
          "local draft recovery",
          <Button
            onClick={() => {
              void recovery.drafts
                .where("mailboxId")
                .equals(data.mailbox.id)
                .delete()
                .then(() => toast.success("Copies on this device deleted"));
            }}
          >
            Delete the copies on this device
          </Button>,
        )}
        {toggle(
          "favicons",
          "Sender logos",
          "VaelMail fetches the little logo of a sender for you.",
          "website icons",
        )}
        {select(
          "images",
          "Pictures in messages",
          "Pictures you allow load through VaelMail. The sender may still learn that you opened the mail.",
          [
            ["block", "Never load"],
            ["ask", "Ask first"],
          ],
          "message images",
        )}
        <div className="wm-setting-always">
          <h2>Always on for you</h2>
          <p id={settingId("message isolation")} tabIndex={-1}>
            Messages cannot run code. Scripts and forms inside mail are blocked.
          </p>
          <p id={settingId("tracking protection")} tabIndex={-1}>
            No picture loads before you allow it. Senders do not get your cookies or IP address.
          </p>
        </div>
        <EncryptionNote />
      </>
    ),
    organization: (
      <>
        <div id={settingId("folders")} tabIndex={-1}>
          <ResourcesPanel collection="folders" embedded />
        </div>
        <div id={settingId("labels")} tabIndex={-1}>
          <ResourcesPanel collection="labels" embedded />
        </div>
        <div id={settingId("saved searches")} tabIndex={-1}>
          <ResourcesPanel collection="saved-searches" embedded />
        </div>
      </>
    ),
    rules: (
      <div id={settingId("rules")} tabIndex={-1}>
        <ResourcesPanel collection="rules" embedded />
      </div>
    ),
    shortcuts: (
      <>
        {toggle(
          "shortcuts",
          "Keyboard shortcuts",
          "One-key shortcuts pause while you type.",
          "keyboard shortcuts",
        )}
        <ShortcutHelp />
      </>
    ),
  };
  const found = searchSettings(query);
  return (
    <div className="wm-settings" ref={root} data-settings-page={current[0]}>
      <div className="wm-settings-frame">
        <aside className="wm-settings-nav" aria-label="Settings navigation">
          <div>
            <GearSixIcon size={22} aria-hidden />
            <h1>Settings</h1>
          </div>
          <label className="wm-settings-search">
            <MagnifyingGlassIcon size={16} aria-hidden />
            <input
              aria-label="Search settings"
              placeholder="Find a setting"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <nav
            ref={navRef}
            aria-label="Settings categories"
            className={query.trim() ? "searching" : undefined}
          >
            {query.trim() && !found.length && (
              <p role="status" className="wm-muted">
                Nothing found. Try &quot;dark&quot;, &quot;signature&quot; or &quot;pictures&quot;.
              </p>
            )}
            {query.trim()
              ? found.map((control) => {
                  const ControlLink = control.destination?.startsWith("/dashboard")
                    ? WorkspaceLink
                    : Link;
                  return (
                    <ControlLink
                      key={control.title}
                      href={
                        (control.destination || "/webmail/settings/" + control.section) +
                        "?control=" +
                        settingId(control.anchor)
                      }
                      onClick={() => setQuery("")}
                    >
                      <strong>{control.title}</strong>
                      <small>{control.description}</small>
                    </ControlLink>
                  );
                })
              : sectionGroups.map(([group, ids]) => {
                  const shown = ids;
                  return (
                    <div className="wm-settings-group" role="group" aria-label={group} key={group}>
                      <span aria-hidden="true">{group}</span>
                      {shown.map((id) => (
                        <Link
                          key={id}
                          href={"/webmail/settings/" + id}
                          className={current[0] === id ? "active" : ""}
                          aria-current={current[0] === id ? "page" : undefined}
                        >
                          {sectionLabels[id]}
                        </Link>
                      ))}
                    </div>
                  );
                })}
            {!query.trim() && (
              <div
                className="wm-settings-group wm-settings-elsewhere"
                role="group"
                aria-label="Your account"
              >
                <span aria-hidden="true">Your account</span>
                <WorkspaceLink href="/dashboard/security" className="wm-settings-account-link">
                  Password and sign-in
                </WorkspaceLink>
                <WorkspaceLink href="/dashboard/addresses" className="wm-settings-account-link">
                  Addresses
                </WorkspaceLink>
                <WorkspaceLink href="/dashboard/storage" className="wm-settings-account-link">
                  Storage and plan
                </WorkspaceLink>
              </div>
            )}
          </nav>
        </aside>
        <section className="wm-settings-content">
          <div className="wm-page-heading">
            <div>
              <h1>{sectionLabels[current[0]]}</h1>
              <p className="wm-muted">{descriptions[current[0]]}</p>
            </div>
            <span className="wm-autosaved" role="status">
              {settingsSave.status === "saved" && <CheckIcon size={13} aria-hidden />}
              {saveLabels[settingsSave.status]}
            </span>
          </div>
          {settingsSave.status === "failed" && (
            <div className="wm-settings-save-error" role="alert">
              <p>{settingsSave.error || "We could not save your changes."}</p>
              <Button onClick={() => void retrySettings()}>Try saving again</Button>
            </div>
          )}
          <div className="wm-settings-body">{blocks[current[0]]}</div>
        </section>
      </div>
    </div>
  );
}
function SettingRow({
  title,
  description,
  anchor,
  children,
}: {
  title: string;
  description: string;
  anchor?: string;
  children: ReactNode;
}) {
  return (
    <div className="wm-setting-row" id={settingId(anchor || title)} tabIndex={-1}>
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <div className="wm-setting-control">{children}</div>
    </div>
  );
}

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => unknown;
}) {
  return (
    <label className="wm-switch-field">
      <input
        className="wm-switch"
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={checked}
        onChange={(e) => void onChange(e.target.checked)}
      />
      <span aria-hidden="true">{checked ? "On" : "Off"}</span>
    </label>
  );
}

const themes = [
  ["dark", "Dark", MoonIcon],
  ["light", "Light", SunIcon],
  ["system", "Same as my device", DesktopIcon],
] as const;

function localTime(zone: string) {
  try {
    const time = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: zone,
    }).format(new Date());
    return "It is " + time + " there now.";
  } catch {
    return "";
  }
}

function EncryptionNote() {
  const status = useQuery({
    queryKey: encryptionQueryKey,
    queryFn: ({ signal }) => encryptionStatus(signal),
    retry: false,
    staleTime: 60000,
  });
  const s = status.data;
  if (s && s.state === "disabling")
    return (
      <p className="wm-settings-note">
        Encryption is being turned off. Your mail is being stored so our servers can read it again,
        like most email. Ordinary email from outside is not end-to-end encrypted.
      </p>
    );
  if (s && s.state !== "off")
    return (
      <p className="wm-settings-note">
        Your stored mail and backups are locked with a key only you hold
        {s.state === "migrating" ? " (older mail is still being locked)" : ""}. Our server still
        sees mail as it arrives, and opens it to show it to you while you are unlocked. OpenPGP
        messages in this webmail are end-to-end. Other email from outside is not end-to-end
        encrypted.
      </p>
    );
  return (
    <>
      <p className="wm-settings-note">
        Mail and backups are encrypted on disk. Our running servers and the people who run them can
        read mail. Ordinary email from outside is not end-to-end encrypted.
      </p>
      {s && (
        <div className="wm-setting-row">
          <div>
            <h2>Encrypted mailbox</h2>
            <p>
              Locks your stored mail so we can’t open it. The price: you get a second key, and if
              you lose it, that mail is gone for good.
            </p>
          </div>
          <WorkspaceLink
            className="wm-button"
            href="/dashboard/security?control=setting-mailbox-encryption"
          >
            Lock my mailbox
          </WorkspaceLink>
        </div>
      )}
    </>
  );
}
