import { call, native } from "@/lib/bridge/invoke";

export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch (refused) {
    if (!native || !(await call<boolean>("clipboard_write", { text }))) throw refused;
  }
}
