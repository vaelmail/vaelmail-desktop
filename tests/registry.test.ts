import { describe, expect, it } from "vitest";
import { resolveApplication, windowIdFor } from "@/lib/desktop/registry";

describe("resolveApplication", () => {
  it.each([
    ["/webmail/inbox", "mail"],
    ["/webmail/inbox?thread=abc", "mail"],
    ["/webmail/folders/xyz", "mail"],
    ["/webmail/aliases/abc", "mail"],
    ["/webmail/contacts", "contacts"],
    ["/webmail/aliases", "aliases"],
    ["/webmail/services", "aliases"],
    ["/webmail/settings/privacy", "settings"],
    ["/dashboard", "settings"],
    ["/dashboard/addresses", "aliases"],
    ["/desktop/settings", "settings"],
    ["/desktop/appearance", "settings"],
    ["/desktop/about", "about"],
  ])("maps %s to %s", (href, appId) => {
    expect(resolveApplication(href)?.appId).toBe(appId);
  });

  it.each([
    ["/webmail/settings/appearance", "general"],
    ["/webmail/settings/notifications", "general"],
    ["/webmail/settings/shortcuts", "general"],
    ["/webmail/settings/reading", "mail"],
    ["/webmail/settings/compose", "mail"],
    ["/webmail/settings/organization", "mail"],
    ["/webmail/settings/rules", "mail"],
    ["/webmail/settings/plugins", "privacy"],
    ["/webmail/settings/session", "sign-in"],
    ["/dashboard/overview", "general"],
    ["/dashboard/addresses/domains", "addresses"],
    ["/dashboard/security", "sign-in"],
    ["/dashboard/checkup", "sign-in"],
    ["/dashboard/billing", "storage"],
    ["/dashboard/storage", "storage"],
    ["/dashboard/data", "data"],
    ["/desktop/settings", "computer"],
  ])("moves the old page %s to %s", (href, page) => {
    expect(resolveApplication(href)?.href).toBe("/webmail/settings/" + page);
  });

  it("keeps the setting and the order an old link points at", () => {
    expect(resolveApplication("/dashboard/security?control=setting-passkeys")?.href).toBe(
      "/webmail/settings/sign-in?control=setting-passkeys",
    );
    expect(resolveApplication("/dashboard/security?control=setting-mailbox-encryption")?.href).toBe(
      "/webmail/settings/privacy?control=setting-mailbox-encryption",
    );
    expect(resolveApplication("/dashboard/billing?order=o1&months=12")?.href).toBe(
      "/webmail/settings/storage?order=o1&months=12",
    );
  });

  it("rejects external and unknown locations", () => {
    expect(resolveApplication("//evil.example")).toBeNull();
    expect(resolveApplication("https://evil.example")).toBeNull();
    expect(resolveApplication("/blog")).toBeNull();
    expect(resolveApplication("/dashboard/unknown")).toBeNull();
    expect(resolveApplication("/webmail/settings/unknown")).toBeNull();
  });

  it("keys compose windows by draft", () => {
    expect(windowIdFor({ appId: "compose", href: "/", instanceId: "d1" })).toBe("compose:d1");
    expect(windowIdFor({ appId: "mail", href: "/" })).toBe("mail");
  });
});
