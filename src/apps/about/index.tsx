import { useState } from "react";
import { useAppInfo } from "@/features/computer/use-app-info";
import { bridge } from "@/lib/bridge";
import { BrandMark } from "@/shell/brand";
import { Button } from "@/ui/controls";
import notices from "../../../THIRD_PARTY_NOTICES.md?raw";

const links = [
  ["What is new", "https://github.com/vaelmail/vaelmail-desktop/releases"],
  ["Source code", "https://github.com/vaelmail/vaelmail-desktop"],
  ["Privacy", "https://vaelmail.com/privacy"],
  ["Help", "https://vaelmail.com/faq"],
] as const;

export default function AboutApp() {
  const info = useAppInfo();
  const [showNotices, setShowNotices] = useState(false);
  const storage = !info
    ? ""
    : info.dataFolder
      ? "In the data folder next to the app"
      : info.keychain
        ? "In your system's key storage"
        : "Only in memory, until you quit";

  const facts: [string, string][] = info
    ? [
        ["Version", info.version],
        ["System", `${info.os}, ${info.arch}`],
        ["Web view", info.webview || "Unknown"],
        ["Your sign-in is kept", storage],
        ...(info.dataFolder ? ([["Data folder", info.dataFolder]] as [string, string][]) : []),
      ]
    : [];

  return (
    <div className="wm wm-about">
      <h1>
        <BrandMark size={24} /> VaelMail
      </h1>
      <dl className="wm-facts">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="wm-row">
        {links.map(([label, url]) => (
          <Button key={url} onClick={() => void bridge.files.openExternal(url)}>
            {label}
          </Button>
        ))}
        <Button aria-expanded={showNotices} onClick={() => setShowNotices(!showNotices)}>
          Licences
        </Button>
      </div>
      {showNotices && <pre>{notices}</pre>}
    </div>
  );
}
