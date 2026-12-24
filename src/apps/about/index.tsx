import { useState } from "react";
import { useAppInfo } from "@/features/computer/use-app-info";
import { bridge } from "@/lib/bridge";
import { BrandMark } from "@/shell/brand";
import { Button } from "@/ui/controls";
import notices from "../../../THIRD_PARTY_NOTICES.md?raw";

const links = [
  ["What's new", "https://github.com/vaelmail/vaelmail-desktop/releases"],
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

  return (
    <div className="vx-about">
      <div className="vx-about-card">
        <BrandMark size={52} />
        <h1>VaelMail</h1>
        <p className="vx-about-version">{info ? `Version ${info.version}` : "…"}</p>
        <p>
          The same mailbox as vaelmail.com, made for your computer. New mail arrives by itself, the
          last messages are here without internet, and messages can never run code.
        </p>
        {info && (
          <dl>
            <dt>System</dt>
            <dd>
              {info.os}, {info.arch}
            </dd>
            <dt>Web view</dt>
            <dd>{info.webview || "Unknown"}</dd>
            <dt>Your sign-in is kept</dt>
            <dd>{storage}</dd>
            {info.dataFolder && (
              <>
                <dt>Data folder</dt>
                <dd>{info.dataFolder}</dd>
              </>
            )}
          </dl>
        )}
        <div className="vx-about-links">
          {links.map(([label, url]) => (
            <Button key={url} onClick={() => void bridge.files.openExternal(url)}>
              {label}
            </Button>
          ))}
          <Button aria-expanded={showNotices} onClick={() => setShowNotices(!showNotices)}>
            Licenses
          </Button>
        </div>
        {showNotices && <pre>{notices}</pre>}
      </div>
    </div>
  );
}
