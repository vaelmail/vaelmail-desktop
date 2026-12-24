import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bridge } from "@/lib/bridge";
import { interceptLinks } from "@/app/external-links";

function click(html: string) {
  document.body.innerHTML = html;
  const event = new MouseEvent("click", { bubbles: true, cancelable: true });
  document.querySelector("a")!.dispatchEvent(event);
  return event;
}

describe("links", () => {
  let stop: () => void;
  beforeEach(() => {
    vi.spyOn(bridge.files, "openExternal").mockResolvedValue(undefined);
    vi.spyOn(bridge.files, "download").mockResolvedValue({ saved: true });
    stop = interceptLinks();
  });
  afterEach(() => {
    stop();
    vi.restoreAllMocks();
  });

  it("opens websites in the browser", () => {
    expect(click('<a href="https://example.org/a">x</a>').defaultPrevented).toBe(true);
    expect(bridge.files.openExternal).toHaveBeenCalledWith("https://example.org/a");
  });

  it("saves API files through the native dialog instead of leaving the app", () => {
    const event = click('<a href="/api/webmail/attachments/1" download="route.pdf">x</a>');
    expect(event.defaultPrevented).toBe(true);
    expect(bridge.files.download).toHaveBeenCalledWith("/api/webmail/attachments/1", "route.pdf");
  });
});
