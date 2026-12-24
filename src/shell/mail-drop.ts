import type { MailAction } from "@/lib/mail/types";

export const threadType = "application/x-vael-thread";

export type MailDrop = { type: MailAction["type"]; id: string; value?: string };

const eventName = "vael:mail-drop";

export function dropMail(transfer: DataTransfer, type: MailAction["type"], value?: string): void {
  const id = transfer.getData(threadType);
  if (!/^[-a-zA-Z0-9_]{1,80}$/.test(id)) return;
  const detail: MailDrop = { type, id, ...(value ? { value } : {}) };
  window.dispatchEvent(new CustomEvent<MailDrop>(eventName, { detail }));
}

export function onMailDrop(handler: (drop: MailDrop) => void): () => void {
  const listen = (event: Event) => handler((event as CustomEvent<MailDrop>).detail);
  window.addEventListener(eventName, listen);
  return () => window.removeEventListener(eventName, listen);
}
