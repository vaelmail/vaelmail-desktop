import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";
import type { Bootstrap, Conversation, MailAction, MailFilter, MailItem, MailList } from "./types";

type Pages = InfiniteData<MailList, string | undefined>;
type Change = { type: MailAction["type"]; ids: string[]; value?: string | undefined };

const leaving: Partial<Record<MailAction["type"], (view: string) => boolean>> = {
  archive: (view) => !["archive", "all", "search"].includes(view),
  trash: (view) => view !== "trash",
  spam: (view) => view !== "spam",
  delete: () => true,
  snooze: (view) => view !== "snoozed",
  move: (view) => !["all", "search", "starred"].includes(view) && !view.startsWith("labels/"),
  restore: (view) => ["archive", "trash", "spam", "snoozed"].includes(view),
  unsnooze: (view) => view === "snoozed",
};

function changed(item: MailItem, { type, value }: Change): MailItem {
  switch (type) {
    case "read":
      return { ...item, unread: false };
    case "unread":
      return { ...item, unread: true };
    case "star":
      return { ...item, starred: true };
    case "unstar":
      return { ...item, starred: false };
    case "label":
      return value && !item.labelIds.includes(value)
        ? { ...item, labelIds: [...item.labelIds, value] }
        : item;
    case "unlabel":
      return { ...item, labelIds: item.labelIds.filter((id) => id !== value) };
    default:
      return item;
  }
}

export function applyToPages(pages: Pages, filter: MailFilter, change: Change): Pages {
  const targets = new Set(change.ids);
  const hit = (item: MailItem) => !!item.threadId && targets.has(item.threadId);
  const leaves = leaving[change.type]?.(filter.view) ?? false;
  let removed = 0;
  const next = pages.pages.map((page) => ({
    ...page,
    items: page.items.flatMap((item) => {
      if (!hit(item)) return [item];
      if (!leaves) return [changed(item, change)];
      removed += 1;
      return [];
    }),
  }));
  return {
    ...pages,
    pages: next.map((page) => ({ ...page, total: Math.max(0, page.total - removed) })),
  };
}

function inboxUnread(client: QueryClient, scope: readonly unknown[], ids: string[]): number {
  const targets = new Set(ids);
  for (const [key, pages] of client.getQueriesData<Pages>({ queryKey: ["mail", ...scope] })) {
    const filter = key[3] as MailFilter | undefined;
    if (filter?.view !== "inbox" || !pages) continue;
    return pages.pages
      .flatMap((page) => page.items)
      .filter((item) => item.unread && !!item.threadId && targets.has(item.threadId)).length;
  }
  return 0;
}

export function applyOptimistic(
  client: QueryClient,
  scope: readonly [string, number],
  change: Change,
): () => void {
  const before: [QueryKey, unknown][] = [];
  const remember = (key: QueryKey) => before.push([key, client.getQueryData(key)]);

  const fewer = ["read", "archive", "trash", "spam", "move", "snooze", "delete"];
  const drop = fewer.includes(change.type) ? inboxUnread(client, scope, change.ids) : 0;
  if (drop) {
    remember(["bootstrap"]);
    client.setQueryData<Bootstrap>(["bootstrap"], (old) =>
      old
        ? {
            ...old,
            counts: { ...old.counts, inbox: Math.max(0, (old.counts.inbox ?? 0) - drop) },
          }
        : old,
    );
  }
  for (const [key, pages] of client.getQueriesData<Pages>({ queryKey: ["mail", ...scope] })) {
    if (!pages) continue;
    remember(key);
    client.setQueryData(key, applyToPages(pages, key[3] as MailFilter, change));
  }
  if (change.type === "star" || change.type === "unstar") {
    for (const id of change.ids) {
      const key = ["thread", ...scope, id];
      if (!client.getQueryData(key)) continue;
      remember(key);
      client.setQueryData<Conversation>(key, (old) =>
        old ? { ...old, starred: change.type === "star" } : old,
      );
    }
  }
  return () => {
    for (const [key, value] of before) client.setQueryData(key, value);
  };
}
