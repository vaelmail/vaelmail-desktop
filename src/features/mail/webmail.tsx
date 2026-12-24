import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Group, Panel, Separator, useDefaultLayout } from "react-resizable-panels";
import { ScrollMail } from "./scroll-mail";
import { mailActions } from "./mail-actions";
import { mailPeriod } from "@/lib/mail/date";
import { MailRow } from "./mail-row";
import { reportMailboxLocked } from "@/lib/encryption/lock-state";
import { toast } from "sonner";
import { FirstInbox, isFirstInbox } from "./first-inbox";
import {
  ArchiveIcon,
  ArrowClockwiseIcon,
  XIcon,
  DotsThreeIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { BrandMark } from "@/shell/brand";
import { onMailDrop } from "@/shell/mail-drop";
import { openPalette, usePalette } from "@/shell/palette";
import { accountDestinations } from "@/lib/workspace-navigation";
import { navigateWindow, openHref, useDesktop } from "@/shell/store";
import { remainingTime } from "@/lib/mail/client";
import { useWorkspace } from "@/features/mail/workspace";
import {
  type ActionResult,
  type MailAction,
  type MailFilter,
  type MailItem,
  type Job,
  type MailCategory,
} from "@/lib/mail/types";
import { useMail } from "@/features/mailbox/context";
import { applyOptimistic } from "@/lib/mail/optimistic";
import { mailOptions, mailScope, threadOptions } from "@/lib/mail/queries";
import { createShortcutMatcher, goDestinations, type ShortcutCommand } from "@/lib/mail/shortcuts";
import {
  adjacentThread,
  applySelection,
  pruneSelection,
  selectionState,
  threadIds,
} from "@/lib/mail/selection";
import { splitAdvancedSearch } from "@/lib/mail/search";
import { Button, Confirm, Dropdown, Empty, Failure, IconButton, Skeleton } from "@/ui/controls";
import { Reader, type ReaderCommands } from "./reader";
import { count, folderName, loadError } from "./mail-text";
import {
  useElementWide,
  useMailKeyboard,
  useOnline,
  useRememberPreviousView,
} from "./use-mail-shell";
import {
  ActionModal,
  AdvancedSearchModal,
  JobModal,
  ShortcutsModal,
  type JobModalState,
  type ActionModalKind,
} from "./mail-dialogs";
const doneText: Partial<Record<MailAction["type"], string>> = {
  archive: "archived",
  trash: "moved to trash",
  spam: "marked as spam",
  restore: "moved to the inbox",
  unsnooze: "moved to the inbox",
  move: "moved",
  label: "labeled",
  snooze: "set aside for later",
  delete: "deleted",
};
function actionText(type: MailAction["type"], total: number) {
  return count(total, "message") + " " + (doneText[type] ?? "updated");
}
const kinds = [
  ["codes", "Codes"],
  ["receipts", "Receipts"],
  ["newsletters", "Newsletters"],
  ["security", "Security"],
] as const;
const states = [
  ["unread", "Unread"],
  ["starred", "Starred"],
  ["attachment", "With files"],
] as const;
function emptyText(view: string, title: string, query: string, filtered: boolean) {
  if (filtered) return { title: "No mail matches these filters" };
  if (query)
    return {
      title: view === "search" ? "Nothing found" : "Nothing found in " + title,
      description: "Try fewer words.",
    };
  const lines: Record<string, string> = {
    inbox: "New mail shows up here.",
    starred: "Mail you star will wait here.",
    sent: "Mail you send is kept here.",
    drafts: "Messages you have not sent yet wait here.",
    scheduled: "Mail you set to send later waits here.",
    snoozed: "Mail you put off will wait here.",
    archive: "Mail you archive is kept here.",
    spam: "Junk mail lands here.",
    trash: "Mail you throw away waits here.",
  };
  return view === "inbox"
    ? { title: "No new mail", description: "You are all caught up." }
    : {
        title: "Nothing in " + title[0]!.toUpperCase() + title.slice(1),
        description: lines[view] || "Mail you put here shows up in this list.",
      };
}
export function MailApplication({ location }: { location: string }) {
  const { data, compose, request, refresh, refreshing, setSettings } = useMail();
  const localURL = useMemo(() => new URL(location, "https://desktop.invalid"), [location]);
  const pathname = localURL.pathname,
    search = localURL.searchParams;
  const applicationActive = useDesktop((state) => state.active === "mail");
  const currentLocation = () =>
    useDesktop.getState().windows.find((window) => window.id === "mail")?.href ?? location;
  const view = pathname.replace(/^\/webmail\/?/, "") || "inbox",
    threadId = search.get("thread");
  const root = useRef<HTMLDivElement>(null);
  const wide = useElementWide(root, true);
  const [query, setQuery] = useState(search.get("q") || ""),
    [advanced, setAdvanced] = useState(false);
  const online = useOnline();
  const flags = {
    unread: search.get("unread") === "true",
    starred: search.get("starred") === "true",
    attachment: search.get("attachment") === "true",
  };
  const category = ["codes", "receipts", "newsletters", "security"].includes(
    search.get("category") || "",
  )
    ? (search.get("category") as MailCategory)
    : undefined;
  const updateFilter = (key: string, value?: string) => {
    const url = new URL(location, "https://desktop.invalid");
    if (
      key === "q" &&
      (view.startsWith("settings") || ["contacts", "aliases", "services"].includes(view))
    ) {
      url.pathname = "/webmail/search";
      url.search = "";
    }
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    url.searchParams.delete("thread");
    void navigateWindow("mail", url.pathname + url.search);
    setSelection([]);
    setAllMatching(false);
  };
  const [selection, setSelection] = useState<string[]>([]),
    [allMatching, setAllMatching] = useState(false),
    [actionModal, setActionModal] = useState<ActionModalKind | null>(null),
    [actionTargets, setActionTargets] = useState<string[] | null>(null);
  const [readerCommands, setReaderCommands] = useState<ReaderCommands | null>(null);
  const [jobModal, setJobModal] = useState<JobModalState | null>(null);
  useEffect(() => {
    setSelection([]);
    setAllMatching(false);
    setQuery(new URL(location, "https://desktop.invalid").searchParams.get("q") || "");
  }, [location]);
  const [snoozeTime, setSnoozeTime] = useState(""),
    [busy, setBusy] = useState(false),
    [searchFields, setSearchFields] = useState(() => splitAdvancedSearch("").fields),
    [searchText, setSearchText] = useState(""),
    [help, setHelp] = useState(false),
    [shortcutMatcher] = useState(createShortcutMatcher),
    selectionAnchor = useRef<string | null>(null);
  const queryInput = useRef<HTMLInputElement>(null);
  useRememberPreviousView(data.mailbox.id, false, pathname, search);
  const paneLayout = useDefaultLayout({
    id: "vael-mail-layout:" + data.mailbox.id,
    panelIds: ["list", "reader"],
    onlySaveAfterUserInteractions: true,
  });
  const scope = mailScope(data.mailbox.id, data.mailbox.generation);
  const queryClient = useQueryClient();
  const filter: MailFilter = {
    view,
    query: search.get("q") || "",
    ...flags,
    sort:
      search.get("sort") === "oldest"
        ? "oldest"
        : search.get("sort") === "newest"
          ? "newest"
          : data.mailbox.settings.sort,
    category,
    service: search.get("service") || undefined,
  };
  const mail = useInfiniteQuery({
    ...mailOptions(scope, filter),
    enabled: applicationActive,
  });
  const items = useMemo(() => mail.data?.pages.flatMap((p) => p.items) || [], [mail.data]),
    total = mail.data?.pages[0]?.total || 0,
    firstInbox =
      view === "inbox" &&
      !!mail.data &&
      !filter.query &&
      !filter.category &&
      !filter.unread &&
      isFirstInbox(data.mailbox, total);
  const listedThreads = useMemo(() => threadIds(items), [items]),
    allState = selectionState(selection, listedThreads);
  const hasLockedRows = items.some((item) => item.locked);
  useEffect(() => {
    if (hasLockedRows) reportMailboxLocked();
  }, [hasLockedRows]);
  useEffect(() => {
    if (actionModal || jobModal || mail.isPending) return;
    setSelection((current) => pruneSelection(current, listedThreads));
  }, [listedThreads, actionModal, jobModal, mail.isPending]);
  const chooseThread = (id: string | null) => {
    if (id) void queryClient.prefetchQuery(threadOptions(scope, id));
    const url = new URL(location, "https://desktop.invalid");
    if (id) url.searchParams.set("thread", id);
    else url.searchParams.delete("thread");
    void navigateWindow("mail", url.pathname + url.search);
  };
  const clearSelection = () => {
    setSelection([]);
    setAllMatching(false);
  };
  const go = (destination: string) => {
    const account =
      accountDestinations[destination] ||
      (destination.startsWith("/dashboard") ? destination : undefined);
    if (account) {
      void openHref(account);
      return;
    }
    void openHref("/webmail/" + destination);
    setSelection([]);
    setAllMatching(false);
    setQuery("");
  };
  const title =
    data.resources.folders.find((f) => view === "folders/" + f.id)?.name ||
    data.resources.labels.find((f) => view === "labels/" + f.id)?.name ||
    data.resources.aliases.find((f) => view === "aliases/" + f.id)?.address ||
    (view === "all"
      ? "all mail"
      : view === "search"
        ? "Search results"
        : folderName(view.split("/")[0] ?? ""));
  const runAction = async (
    type: MailAction["type"],
    value?: string,
    ids = selection,
    everything = false,
  ) => {
    const actionLocation = currentLocation();
    const shown = items;
    const undoLocally = everything
      ? () => undefined
      : applyOptimistic(queryClient, scope, { type, ids, value });
    setBusy(true);
    try {
      const result = await request<ActionResult>("actions", "POST", {
        type,
        value,
        ids,
        ...(filter.service || filter.category ? { filter } : {}),
        ...(everything || (allMatching && ids === selection) ? { allMatching: true, filter } : {}),
      });
      void refresh().catch(() => undefined);
      setSelection([]);
      setAllMatching(false);
      setActionModal(null);
      setActionTargets(null);
      if (
        ["archive", "trash", "spam", "move", "snooze", "delete"].includes(type) &&
        threadId &&
        ids.includes(threadId) &&
        actionLocation === currentLocation()
      ) {
        const from = shown.findIndex((item) => item.threadId === threadId);
        const free = (item: MailItem) => !!item.threadId && !ids.includes(item.threadId);
        const next =
          shown.slice(from + 1).find(free) ?? shown.slice(0, Math.max(0, from)).findLast(free);
        chooseThread(data.mailbox.settings.afterAction === "next" ? next?.threadId || null : null);
      }
      if (!["read", "unread", "star", "unstar"].includes(type) || ids.length > 1)
        toast.success(
          actionText(type, result.count),
          result.undoId
            ? {
                duration: remainingTime(result.expiresAt!),
                action: {
                  label: "Undo",
                  onClick: () => {
                    void request("undo/" + result.undoId, "POST", {})
                      .then(refresh)
                      .catch((e) => toast.error(e.message));
                  },
                },
              }
            : {},
        );
    } catch (e) {
      undoLocally();
      toast.error((e as Error).message);
      if (everything) throw e;
    } finally {
      setBusy(false);
    }
  };
  const filtered = !!(
    flags.unread ||
    flags.starred ||
    flags.attachment ||
    category ||
    filter.service
  );
  const clearFilters = () => {
    const url = new URL(location, window.location.origin);
    url.search = filter.query ? "?q=" + encodeURIComponent(filter.query) : "";
    void navigateWindow("mail", url.pathname + url.search);
    clearSelection();
  };
  const searchAll = () => {
    void navigateWindow("mail", "/webmail/search?q=" + encodeURIComponent(filter.query));
    clearSelection();
  };
  const openItem = (item: MailItem) => {
    if (item.kind === "draft") useWorkspace.getState().openDraft(item.id);
    else if (item.kind === "job") {
      void request<Job[]>("jobs")
        .then((jobs) => {
          const job = jobs.find((j) => j.id === item.id);
          if (job) {
            setSelection([job.id]);
            setJobModal(job);
          }
        })
        .catch((e) => toast.error(e.message));
    } else chooseThread(item.threadId);
  };
  const runShortcut = (command: ShortcutCommand) => {
    const destination = goDestinations[command];
    if (destination) return go(destination);
    const targets = selection.length ? selection : threadId ? [threadId] : [];
    const targeted = items.filter((item) => !!item.threadId && targets.includes(item.threadId));
    switch (command) {
      case "compose":
        return void compose();
      case "search":
        return queryInput.current?.focus();
      case "help":
        return setHelp(true);
      case "palette":
        return openPalette();
      case "back":
        if (threadId) chooseThread(null);
        else {
          setSelection((current) => (current.length ? [] : current));
          setAllMatching(false);
        }
        return;
      case "next":
      case "previous": {
        const next = adjacentThread(listedThreads, threadId, command === "next" ? 1 : -1);
        const item = next && items.find((i) => i.threadId === next);
        if (item) openItem(item);
        return;
      }
      case "reply":
        return readerCommands?.reply();
      case "replyAll":
        return readerCommands?.replyAll();
      case "forward":
        return readerCommands?.forward();
      case "select": {
        if (!threadId || !listedThreads.includes(threadId)) return;
        const checked = !selection.includes(threadId);
        setSelection((current) =>
          applySelection(current, listedThreads, threadId, checked, null, false),
        );
        selectionAnchor.current = threadId;
        setAllMatching(false);
        return;
      }
      case "selectAll":
        setSelection(allState === "all" ? [] : listedThreads);
        setAllMatching(false);
        return;
    }
    if (!targets.length || busy) return;
    const ids = targets;
    if (command === "archive" && view !== "archive") void runAction("archive", undefined, ids);
    else if (command === "trash" && view !== "trash") void runAction("trash", undefined, ids);
    else if (command === "spam" && view !== "spam") void runAction("spam", undefined, ids);
    else if (command === "read" || command === "unread") void runAction(command, undefined, ids);
    else if (command === "star")
      void runAction(
        targeted.length && targeted.every((item) => item.starred) ? "unstar" : "star",
        undefined,
        ids,
      );
  };
  const dropped = useRef<(type: MailAction["type"], value: string | undefined, id: string) => void>(
    () => undefined,
  );
  useEffect(() => {
    dropped.current = (type, value, id) =>
      void runAction(type, value, selection.includes(id) ? selection : [id]);
  });
  useEffect(() => onMailDrop(({ type, id, value }) => dropped.current(type, value, id)), []);
  const contextIds = selection.length ? selection : threadId ? [threadId] : [];
  const contextKey = contextIds.join(",");
  const setPaletteContext = usePalette((state) => state.setContext);
  useEffect(() => {
    const ids = contextKey ? contextKey.split(",") : [];
    const what = ids.length > 1 ? "selected mail" : "this message";
    const act = (type: MailAction["type"]) => () => dropped.current(type, undefined, ids[0] ?? "");
    setPaletteContext(
      ids.length && applicationActive
        ? [
            { label: `Archive ${what}`, run: act("archive") },
            { label: `Move ${what} to trash`, run: act("trash") },
            { label: "Mark as unread", run: act("unread") },
          ]
        : [],
    );
    return () => setPaletteContext([]);
  }, [contextKey, applicationActive, setPaletteContext]);
  useMailKeyboard({
    active: applicationActive,
    shortcutsEnabled: data.mailbox.settings.shortcuts,
    matcher: shortcutMatcher,
    run: runShortcut,
  });
  const sortable = !["drafts", "scheduled"].includes(view);
  const changeSort = () => updateFilter("sort", filter.sort === "newest" ? "oldest" : "newest");
  const list = (
    <section
      className={"wm-mail-list " + (threadId ? "has-reader" : "")}
      data-mail-view={view.split("/")[0]}
      aria-label={title + " messages"}
    >
      <header className="wm-list-heading">
        <div className="wm-list-title">
          <h1>{title}</h1>
          <span>{mail.isPending ? "" : count(total, view === "drafts" ? "draft" : "message")}</span>
        </div>
        <div className="wm-row">
          <IconButton
            label={refreshing ? "Checking for mail" : "Check for mail"}
            disabled={refreshing}
            onClick={() =>
              void refresh().catch(() => toast.error("We could not check for mail. Try again."))
            }
          >
            <ArrowClockwiseIcon size={17} className={refreshing ? "wm-spin" : undefined} />
          </IconButton>
          <Dropdown
            label="List options"
            items={[
              ...(sortable
                ? [
                    {
                      label: "Select all shown",
                      action: () => {
                        setSelection(listedThreads);
                        selectionAnchor.current = null;
                      },
                    },
                  ]
                : []),
              {
                label: filter.sort === "newest" ? "Oldest first" : "Newest first",
                action: () => void changeSort(),
              },
              {
                label: data.mailbox.settings.previews ? "Hide previews" : "Show previews",
                action: () => void setSettings({ previews: !data.mailbox.settings.previews }),
              },
              {
                label: data.mailbox.settings.density === "compact" ? "More space" : "Less space",
                action: () =>
                  void setSettings({
                    density:
                      data.mailbox.settings.density === "compact" ? "comfortable" : "compact",
                  }),
              },
              { label: "Reading settings", action: () => go("settings/reading") },
            ]}
          >
            <DotsThreeIcon size={20} />
          </Dropdown>
        </div>
      </header>
      <form
        className="wm-search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          updateFilter("q", query || undefined);
        }}
      >
        <MagnifyingGlassIcon size={16} aria-hidden />
        <input
          ref={queryInput}
          aria-label="Search mail"
          placeholder={view === "search" ? "Search all mail" : "Search " + title}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            const applied = search.get("q") || "";
            if (query !== applied) setQuery(applied);
            else event.currentTarget.blur();
          }}
        />
        {(query || search.get("q")) && (
          <IconButton
            label="Clear search"
            onClick={() => {
              setQuery("");
              if (search.get("q")) updateFilter("q", undefined);
              queryInput.current?.focus();
            }}
          >
            <XIcon size={14} />
          </IconButton>
        )}
        <IconButton
          label="More search choices"
          onClick={() => {
            const split = splitAdvancedSearch(query);
            setSearchText(split.text);
            setSearchFields(split.fields);
            setAdvanced(true);
          }}
        >
          <FunnelIcon size={16} />
        </IconButton>
      </form>
      {sortable && (
        <div className="wm-chips" role="group" aria-label="Filter messages">
          {states.map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={flags[id]}
              onClick={() => updateFilter(id, flags[id] ? undefined : "true")}
            >
              {label}
            </button>
          ))}
          <i aria-hidden />
          {kinds.map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={category === id}
              onClick={() => updateFilter("category", category === id ? undefined : id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {firstInbox && (
        <FirstInbox address={data.mailbox.address} real={data.mode === "production"} />
      )}
      {(view === "trash" || view === "spam") &&
        !filter.query &&
        !filter.unread &&
        !filter.starred &&
        !filter.attachment &&
        !category &&
        !filter.service &&
        total > 0 && (
          <div className="wm-list-bar">
            <Confirm
              title={"Delete " + count(total, "message") + " in " + title + " forever?"}
              description={total === 1 ? "You can’t get it back." : "You can’t get them back."}
              confirm={"Delete " + count(total, "message")}
              danger
              trigger={(open) => (
                <Button onClick={open}>
                  {"Empty " + title.toLowerCase() + " (" + total + ")"}
                </Button>
              )}
              action={() => runAction("delete", undefined, listedThreads, true)}
            />
          </div>
        )}
      {filter.query && view !== "search" && (
        <div className="wm-list-bar">
          <span>Searched {title} only.</span>
          <Button onClick={searchAll}>Search all mail</Button>
        </div>
      )}
      <div className="wm-mail-content">
        {mail.isPending ? (
          <Skeleton />
        ) : mail.error ? (
          <Failure error={loadError(mail.error)} retry={() => void mail.refetch()} />
        ) : firstInbox && !items.length ? null : !items.length ? (
          <Empty {...emptyText(view, title, filter.query, filtered)}>
            {filtered ? (
              <Button onClick={clearFilters}>Show all mail here</Button>
            ) : filter.query ? (
              view === "search" ? (
                <Button onClick={() => go("inbox")}>Back to inbox</Button>
              ) : (
                <Button onClick={searchAll}>Search all mail</Button>
              )
            ) : view === "drafts" || view === "sent" || view === "inbox" ? (
              <Button onClick={() => void compose()}>New message</Button>
            ) : (
              <Button onClick={() => go("inbox")}>Back to inbox</Button>
            )}
          </Empty>
        ) : (
          <ScrollMail
            key={JSON.stringify(filter)}
            cacheKey={JSON.stringify([...scope, filter])}
            className="wm-virtual-list"
            data={items}
            endReached={() => {
              if (mail.hasNextPage && !mail.isFetchingNextPage) void mail.fetchNextPage();
            }}
            itemContent={(index, item) => (
              <>
                {(index === 0 ||
                  mailPeriod(
                    items[index - 1]?.dueAt || items[index - 1]?.createdAt || "",
                    data.mailbox.timezone,
                  ) !== mailPeriod(item.dueAt || item.createdAt, data.mailbox.timezone)) && (
                  <h3 className="wm-date-section">
                    {mailPeriod(item.dueAt || item.createdAt, data.mailbox.timezone)}
                  </h3>
                )}
                <MailRow
                  item={item}
                  targetCount={
                    item.threadId && selection.includes(item.threadId) ? selection.length : 1
                  }
                  actions={mailActions({
                    items:
                      item.threadId && selection.includes(item.threadId)
                        ? items.filter((row) => !!row.threadId && selection.includes(row.threadId))
                        : [item],
                    view,
                    busy,
                    run: (type) => {
                      const ids =
                        item.threadId && selection.includes(item.threadId)
                          ? selection
                          : [item.threadId!];
                      void runAction(type, undefined, ids);
                    },
                    organize: (type) => {
                      if (!item.threadId || !selection.includes(item.threadId)) {
                        setActionTargets([item.threadId!]);
                      } else setActionTargets(null);
                      setActionModal(type);
                    },
                  })}
                  active={!!threadId && threadId === item.threadId}
                  selected={!!item.threadId && selection.includes(item.threadId)}
                  timezone={data.mailbox.timezone}
                  showPreview={data.mailbox.settings.previews}
                  labels={data.resources.labels}
                  onQuick={(type) => void runAction(type, undefined, [item.threadId!])}
                  onSnooze={() => {
                    setActionTargets([item.threadId!]);
                    setActionModal("snooze");
                  }}
                  onOpen={() => openItem(item)}
                  onSelect={(checked, range) => {
                    const id = item.threadId!,
                      anchor = selectionAnchor.current;
                    setSelection((current) =>
                      applySelection(current, listedThreads, id, checked, anchor, range),
                    );
                    selectionAnchor.current = id;
                    setAllMatching(false);
                  }}
                  onStar={() =>
                    void runAction(item.starred ? "unstar" : "star", undefined, [item.threadId!])
                  }
                />
              </>
            )}
            components={{
              Footer: () =>
                mail.isFetchingNextPage ? <p className="wm-loading-more">Loading more…</p> : null,
            }}
          />
        )}
      </div>
      {selection.length > 0 && (
        <div className="wm-selection" role="toolbar" aria-label="Actions for selected mail">
          <IconButton label="Clear selection" onClick={clearSelection}>
            <XIcon size={15} />
          </IconButton>
          <span role="status">{(allMatching ? total : selection.length) + " selected"}</span>
          {total > items.length && allState === "all" && (
            <button
              type="button"
              className="wm-selection-all"
              onClick={() => setAllMatching(!allMatching)}
            >
              {allMatching ? "Only those shown" : "All " + total}
            </button>
          )}
          <IconButton
            label="Archive selected"
            disabled={busy}
            onClick={() => void runAction("archive")}
          >
            <ArchiveIcon size={17} />
          </IconButton>
          <IconButton
            label="Move selected to trash"
            disabled={busy}
            onClick={() => void runAction("trash")}
          >
            <TrashIcon size={17} />
          </IconButton>
          <Dropdown
            label="More actions for selected"
            items={mailActions({
              items: items.filter((item) => !!item.threadId && selection.includes(item.threadId)),
              view,
              busy,
              run: (type) => void runAction(type),
              organize: (type) => {
                setActionTargets(null);
                setActionModal(type);
              },
            })}
          >
            <DotsThreeIcon size={20} />
          </Dropdown>
        </div>
      )}
    </section>
  );
  const reader = (
    <div className="wm-reader-host">
      {threadId ? (
        <Reader
          key={threadId}
          id={threadId}
          active={applicationActive}
          onCommands={setReaderCommands}
          back={() => chooseThread(null)}
          action={runAction}
          organize={(type) => {
            setActionTargets([threadId]);
            setActionModal(type);
          }}
        />
      ) : (
        <div className="wm-reader-idle">
          <BrandMark size={44} />
          <p>{data.counts.inbox ? count(data.counts.inbox, "unread message") : "All read"}</p>
          <span>Pick a message on the left, or use the keyboard.</span>
          <dl>
            {[
              ["J K", "Next and previous"],
              ["C", "Write"],
              ["E", "Archive"],
              ["/", "Search"],
            ].map(([keys, label]) => (
              <div key={keys}>
                <dt>
                  {keys!.split(" ").map((key) => (
                    <kbd key={key}>{key}</kbd>
                  ))}
                </dt>
                <dd>{label}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
  const split = wide && data.mailbox.settings.reader === "split";
  return (
    <div ref={root} className="wm wm-mail" data-density={data.mailbox.settings.density}>
      {!online && (
        <p className="wm-offline" role="status">
          You are offline. This is your saved mail. What you send leaves when you are back.
        </p>
      )}
      <main id="wm-main" className="wm-main" data-layout={split ? "split" : "single"} tabIndex={-1}>
        {split ? (
          <Group
            disableCursor
            orientation="horizontal"
            id="vael-mail-panels"
            defaultLayout={paneLayout.defaultLayout}
            onLayoutChanged={paneLayout.onLayoutChanged}
          >
            <Panel id="list" defaultSize="38%" minSize="300px" maxSize="60%">
              {list}
            </Panel>
            <Separator className="wm-separator" aria-label="Resize the message list" />
            <Panel id="reader" minSize="380px">
              {reader}
            </Panel>
          </Group>
        ) : threadId ? (
          reader
        ) : (
          list
        )}
      </main>
      <AdvancedSearchModal
        open={advanced}
        onClose={() => setAdvanced(false)}
        text={searchText}
        setText={setSearchText}
        fields={searchFields}
        setFields={setSearchFields}
        onSearch={(q) => {
          setQuery(q);
          updateFilter("q", q || undefined);
          setAdvanced(false);
        }}
      />
      <ShortcutsModal open={help} onClose={() => setHelp(false)} go={go} />
      <ActionModal
        kind={actionModal}
        onClose={() => {
          setActionModal(null);
          setActionTargets(null);
        }}
        busy={busy}
        runAction={(type, value) => runAction(type, value, actionTargets ?? selection)}
        go={go}
        snoozeTime={snoozeTime}
        setSnoozeTime={setSnoozeTime}
      />
      <JobModal job={jobModal} onClose={() => setJobModal(null)} clearSelection={clearSelection} />
    </div>
  );
}
