import { toast } from "sonner";
import { bridge } from "@/lib/bridge";

const external = /^(https?:|mailto:)/i;
const names: Record<string, string> = {
  "/api/account/export": "vaelmail-account.json",
  "/api/account/mail-export": "vaelmail-mail.mbox",
};

export async function saveFrom(path: string, name = ""): Promise<boolean> {
  try {
    const { saved } = await bridge.files.download(path, name || names[path] || "download");
    if (saved) toast.success("Saved");
    return saved;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "We could not save this file. Try again.");
    return false;
  }
}

export function interceptLinks(): () => void {
  const handler = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button > 1) return;
    const anchor = (event.target as Element | null)?.closest?.("a[href]");
    if (!anchor) return;
    const href = anchor.getAttribute("href") ?? "";
    if (external.test(href)) {
      event.preventDefault();
      void bridge.files.openExternal(href);
    } else if (href.startsWith("/api/")) {
      event.preventDefault();
      void saveFrom(href, anchor.getAttribute("download") ?? "");
    }
  };
  document.addEventListener("click", handler);
  document.addEventListener("auxclick", handler);
  return () => {
    document.removeEventListener("click", handler);
    document.removeEventListener("auxclick", handler);
  };
}
