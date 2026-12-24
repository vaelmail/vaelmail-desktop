import { useSyncExternalStore } from "react";

export const textSizes = ["normal", "large", "xl"] as const;
export type TextSize = (typeof textSizes)[number];
export const textSizeKey = "vael:text-size";

const listeners = new Set<() => void>();
const known = (value: string | null | undefined): TextSize =>
  (textSizes as readonly string[]).includes(value ?? "") ? (value as TextSize) : "normal";
const read = () => known(document.documentElement.dataset.vaelText);
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useTextSize = () => useSyncExternalStore(subscribe, read, () => "normal" as TextSize);

export function setTextSize(size: TextSize) {
  if (size === "normal") delete document.documentElement.dataset.vaelText;
  else document.documentElement.dataset.vaelText = size;
  try {
    localStorage.setItem(textSizeKey, size);
  } catch {}
  listeners.forEach((listener) => listener());
  window.dispatchEvent(new Event("resize"));
}
