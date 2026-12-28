import { useEffect, useRef } from "react";
import type { CommandId, Commands } from "./commands";
import { platform } from "./platform";

const symbols: Record<string, string> =
  platform === "mac" ? { mod: "⌘", Shift: "⇧", Del: "⌫" } : { mod: "Ctrl", Shift: "Shift" };

export function keyText(keys: string): string {
  const parts = keys.split("+").map((part) => symbols[part] ?? part);
  return platform === "mac" ? parts.join("") : parts.join("+");
}

function matches(keys: string, event: KeyboardEvent): boolean {
  const parts = keys.split("+");
  const key = parts.at(-1) ?? "";
  const mod = parts.includes("mod");
  if (mod !== (event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return false;
  return event.key.toLowerCase() === key.toLowerCase();
}

const everywhere: CommandId[] = [
  "compose",
  "refresh",
  "print",
  "settings",
  "search",
  "folderPane",
  "mail",
  "addresses",
  "contacts",
];

export function useCommandKeys(commands: Commands): void {
  const latest = useRef(commands);
  useEffect(() => {
    latest.current = commands;
  });
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (document.querySelector(".wm-dialog[aria-modal=true], .wm-backdrop")) return;
      if (event.key === "F10" && !event.shiftKey) {
        const first = document.querySelector<HTMLElement>(".vx-menubar [role=menuitem]");
        if (!first) return;
        event.preventDefault();
        first.focus();
        return;
      }
      for (const id of everywhere) {
        const command = latest.current[id];
        if (!("keys" in command) || !matches(command.keys, event)) continue;
        event.preventDefault();
        if (!("enabled" in command) || command.enabled) command.run();
        return;
      }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
}
