import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { applyOptimistic, applyToPages } from "@/lib/mail/optimistic";
import { defaultFilter, mailOptions, mailScope } from "@/lib/mail/queries";
import type { Bootstrap, MailItem } from "@/lib/mail/types";
import { bootstrap } from "@/lib/bridge/mock/data";

const scope = mailScope("mock-mailbox", 1);
const row = (id: string, change: Partial<MailItem> = {}) =>
  ({ id, threadId: id, unread: true, starred: false, labelIds: [], ...change }) as MailItem;
const pages = (...items: MailItem[]) => ({
  pages: [{ items, total: items.length, nextCursor: null }],
  pageParams: [undefined],
});

function client() {
  const instance = new QueryClient();
  instance.setQueryData(["bootstrap"], { ...bootstrap, counts: { inbox: 2 } });
  for (const view of ["inbox", "all"]) {
    instance.setQueryData(
      mailOptions(scope, defaultFilter(view, "newest")).queryKey,
      pages(row("a"), row("b")),
    );
  }
  return instance;
}

const shown = (instance: QueryClient, view: string) =>
  instance
    .getQueryData(mailOptions(scope, defaultFilter(view, "newest")).queryKey)!
    .pages.flatMap((page) => page.items);

describe("optimistic mail changes", () => {
  it("takes archived mail out of the inbox but keeps it under all mail", () => {
    const queries = client();
    applyOptimistic(queries, scope, { type: "archive", ids: ["a"] });
    expect(shown(queries, "inbox").map((item) => item.id)).toEqual(["b"]);
    expect(shown(queries, "all")).toHaveLength(2);
    expect(queries.getQueryData<Bootstrap>(["bootstrap"])?.counts.inbox).toBe(1);
  });

  it("puts everything back when the server says no", () => {
    const queries = client();
    const undo = applyOptimistic(queries, scope, { type: "trash", ids: ["a", "b"] });
    expect(shown(queries, "inbox")).toHaveLength(0);
    undo();
    expect(shown(queries, "inbox")).toHaveLength(2);
    expect(queries.getQueryData<Bootstrap>(["bootstrap"])?.counts.inbox).toBe(2);
  });

  it("changes flags in place and only counts unread mail once", () => {
    const queries = client();
    applyOptimistic(queries, scope, { type: "read", ids: ["a"] });
    applyOptimistic(queries, scope, { type: "read", ids: ["a"] });
    expect(shown(queries, "inbox")[0]?.unread).toBe(false);
    expect(queries.getQueryData<Bootstrap>(["bootstrap"])?.counts.inbox).toBe(1);
  });

  it("adds a label once and removes it again", () => {
    const filter = defaultFilter("inbox", "newest");
    const labelled = applyToPages(pages(row("a", { labelIds: ["l1"] })), filter, {
      type: "label",
      ids: ["a"],
      value: "l1",
    });
    expect(labelled.pages[0]?.items[0]?.labelIds).toEqual(["l1"]);
    const bare = applyToPages(labelled, filter, { type: "unlabel", ids: ["a"], value: "l1" });
    expect(bare.pages[0]?.items[0]?.labelIds).toEqual([]);
  });
});
