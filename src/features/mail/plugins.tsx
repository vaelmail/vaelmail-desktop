import {
  EyeIcon,
  FileLockIcon,
  LinkBreakIcon,
  PaperclipIcon,
  ShieldCheckIcon,
  WarningDiamondIcon,
} from "@phosphor-icons/react";
import { useMail } from "@/features/mailbox/context";
import { settingId } from "@/lib/mail/settings-registry";
import type { Settings } from "@/lib/mail/types";

const plugins = [
  {
    key: "stripTrackingLinks",
    title: "Strip tracking links",
    group: "reading",
    icon: LinkBreakIcon,
    description: "Takes the known tracking tags out of links while you read.",
    details:
      "The mail itself stays as it is. Signed links are left alone so they keep working. A link that goes through a tracking page first still does.",
  },
  {
    key: "blockTrackingPixels",
    title: "Block tracking pixels",
    group: "reading",
    icon: ShieldCheckIcon,
    description: "Keeps tracking pictures blocked, even when you load the other pictures.",
    details:
      "Looks for tiny or hidden pictures and known tracking addresses. Some trackers look like normal pictures, so all pictures still wait for your permission.",
  },
  {
    key: "warnSuspiciousLinks",
    title: "Warn about suspicious links",
    group: "reading",
    icon: WarningDiamondIcon,
    description: "Tells you when a link goes somewhere else than it says.",
    details:
      "Compares the address you see with the real one, and spots letters that only look alike. It happens on this computer. It cannot promise that a website is safe.",
  },
  {
    key: "stripMetadata",
    title: "Strip metadata",
    group: "sending",
    icon: FileLockIcon,
    description: "Removes hidden details from photos, PDFs and documents before you send them.",
    details:
      "Supports JPEG, PNG, WebP, GIF, TIFF, AVIF, PDF, DOCX, XLSX, PPTX, ODT, ODS and ODP. Documents may lose comments and editing notes. For signed, encrypted or other files you decide each time. What people can see in the file, and its name, stay.",
  },
  {
    key: "attachmentReminder",
    title: "Missing attachment reminder",
    group: "sending",
    icon: PaperclipIcon,
    description: "Reminds you when you write about a file but did not add one.",
    details:
      "Looks for English words about files in what you wrote, not in quotes or signatures. You can always send anyway.",
  },
  {
    key: "addTrackingPixel",
    title: "Add tracking pixel",
    group: "sending",
    icon: EyeIcon,
    description: "Shows in Sent when a message was probably opened.",
    details:
      "Off to start, and you choose again in each message. It works for 90 days and only keeps the time of the first opening. Mail apps and scanners can set it off by mistake, and blocked pictures hide an opening. We keep no IP address, place or device. It does not work in plain text.",
  },
] as const;

export function PluginsPanel() {
  const { data, setSettings } = useMail();
  return (
    <div className="wm-plugins">
      <p className="wm-plugin-intro">
        Extra checks for your mail. Your choices count on all your devices.
      </p>
      {(["reading", "sending"] as const).map((group) => (
        <section className="wm-plugin-group" key={group} aria-labelledby={`plugins-${group}`}>
          <h2 id={`plugins-${group}`}>
            {group === "reading" ? "While you read" : "Before you send"}
          </h2>
          {plugins
            .filter((p) => p.group === group)
            .map(({ key, title, description, details, icon: Icon }) => (
              <div className="wm-plugin-row" key={key} id={settingId(title)} tabIndex={-1}>
                <span className="wm-plugin-icon">
                  <Icon size={21} />
                </span>
                <div className="wm-plugin-copy">
                  <label htmlFor={`plugin-${key}`}>{title}</label>
                  <p id={`plugin-${key}-description`}>{description}</p>
                  <details>
                    <summary>Details</summary>
                    <p>{details}</p>
                  </details>
                </div>
                <input
                  id={`plugin-${key}`}
                  className="wm-switch"
                  type="checkbox"
                  role="switch"
                  aria-label={title}
                  aria-describedby={`plugin-${key}-description`}
                  checked={data.mailbox.settings[key]}
                  onChange={(e) =>
                    void setSettings({
                      [key]: e.target.checked,
                    } as Partial<Settings>)
                  }
                />
              </div>
            ))}
        </section>
      ))}
      <p className="wm-settings-note">
        Messages can never run code. That is always on, and no choice here changes it.
      </p>
    </div>
  );
}
