import { useEffect, useRef, useState, type RefObject } from "react";
import {
  mutatingCommands,
  type createShortcutMatcher,
  type ShortcutCommand,
} from "@/lib/mail/shortcuts";

export { useNetworkOnline as useOnline } from "@/features/mailbox/outbox";

export function useElementWide(element: RefObject<HTMLElement | null>, enabled: boolean) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (!enabled || !element.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setWide((entry?.contentRect.width ?? 0) >= 740),
    );
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element, enabled]);
  return wide;
}

export function useRememberPreviousView(
  mailboxId: string,
  settings: boolean,
  pathname: string,
  search: URLSearchParams,
) {
  useEffect(() => {
    if (settings) return;
    try {
      const kept = new URLSearchParams(search.toString());
      kept.delete("q");
      sessionStorage.setItem(
        "vael-previous-mail:" + mailboxId,
        pathname + (kept.size ? "?" + kept.toString() : ""),
      );
    } catch {}
  }, [settings, pathname, search, mailboxId]);
}

export function useMailKeyboard(options: {
  active: boolean;
  shortcutsEnabled: boolean;
  matcher: ReturnType<typeof createShortcutMatcher>;
  run: (command: ShortcutCommand, extend: boolean) => void;
}) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const { active, shortcutsEnabled, matcher, run } = latest.current;
      if (!active) return;
      const target = event.target instanceof Element ? event.target : null;
      const editable = target?.closest(
        "input:not([type=checkbox]):not([type=radio]),textarea,select,[role=combobox],[contenteditable=true]",
      );
      const elsewhere = target?.closest(
        ".wm-dialog,.vx-draft,.vx-launcher,.vx-popover,.vx-splitter,[role=menu],[role=menubar],[role=listbox]",
      );
      if ((event.metaKey || event.ctrlKey) && event.key === "a" && !editable && !elsewhere) {
        if (target?.closest(".wm-reader") || event.shiftKey || event.altKey) return;
        event.preventDefault();
        run("selectAll", false);
        return;
      }
      const plain = event.key.startsWith("Arrow") || event.key === "Delete";
      if (
        editable ||
        elsewhere ||
        (!shortcutsEnabled && !plain) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.isComposing
      ) {
        matcher.reset();
        return;
      }
      const command = matcher.press(event.key);
      if (!command) return;
      event.preventDefault();
      if (command === "pending") return;
      if (event.repeat && mutatingCommands.has(command)) return;
      run(command, event.shiftKey);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
}
