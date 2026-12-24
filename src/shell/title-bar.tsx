import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { VerificationStatus } from "@/features/verification/verification-dialog";
import { BrandMark } from "./brand";
import { ConnectionIndicator } from "./connection";
import { modifierLabel, platform } from "./platform";
import { WindowControls } from "./window-controls";

export function TitleBar({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <header className="vx-titlebar" data-platform={platform} data-tauri-drag-region>
      <div className="vx-titlebar-brand" data-tauri-drag-region>
        <BrandMark />
        <span className="vx-titlebar-name" data-tauri-drag-region>
          VaelMail
        </span>
      </div>
      {signedIn && (
        <button
          type="button"
          className="vx-omnibar"
          onClick={() => window.dispatchEvent(new Event("vael:launcher"))}
        >
          <MagnifyingGlassIcon size={15} aria-hidden />
          <span>Search mail, people and settings</span>
          <kbd>{modifierLabel} K</kbd>
        </button>
      )}
      <div className="vx-titlebar-end" data-tauri-drag-region>
        <VerificationStatus />
        {signedIn && <ConnectionIndicator />}
        <WindowControls />
      </div>
    </header>
  );
}
