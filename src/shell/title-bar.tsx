import type { ReactNode } from "react";
import { BrandMark } from "./brand";
import { platform } from "./platform";
import { WindowControls } from "./window-controls";

export function TitleBar({ children }: { children?: ReactNode }) {
  return (
    <header className="vx-titlebar" data-platform={platform} data-tauri-drag-region>
      {platform !== "mac" && <BrandMark size={16} />}
      {children ?? (
        <span className="vx-titlebar-name" data-tauri-drag-region>
          VaelMail
        </span>
      )}
      <div className="vx-titlebar-space" data-tauri-drag-region />
      <WindowControls />
    </header>
  );
}
