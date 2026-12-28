import { describe, expect, it } from "vitest";
import { resolveApplication } from "@/lib/desktop/registry";
import { rowDate } from "@/lib/mail/date";
import { searchSettings } from "@/lib/mail/settings-registry";
import { createShortcutMatcher } from "@/lib/mail/shortcuts";

describe("searchSettings", () => {
  it.each([
    ["dark", "general"],
    ["signature", "mail"],
    ["2fa", "sign-in"],
    ["proxy", "computer"],
    ["delete account", "data"],
    ["pgp", "privacy"],
  ])("finds %s", (query, page) => {
    expect(searchSettings(query)[0]?.href).toBe("/webmail/settings/" + page);
  });
  it("only points at pages that exist", () => {
    for (const control of searchSettings("")) {
      expect(resolveApplication(control.href)?.href).toBe(control.href);
    }
  });
});

describe("rowDate", () => {
  const now = new Date("2026-12-28T12:00:00Z");
  it.each([
    ["2026-12-28T09:05:00Z", "09:05"],
    ["2026-12-26T09:05:00Z", "Sat 09:05"],
    ["2026-12-01T09:05:00Z", "1 Dec"],
    ["2025-12-01T09:05:00Z", "1 Dec 2025"],
    ["nonsense", ""],
  ])("writes %s as %s", (value, text) => {
    expect(rowDate(value, "UTC", now)).toBe(text);
  });
});

describe("shortcuts", () => {
  it("maps keys to commands and leaves shown-only entries alone", () => {
    const matcher = createShortcutMatcher();
    expect(matcher.press("ArrowDown")).toBe("next");
    expect(matcher.press("Delete")).toBe("trash");
    expect(matcher.press("v")).toBe("move");
    expect(matcher.press("n")).toBeNull();
    expect(matcher.press("F10")).toBeNull();
  });
});
