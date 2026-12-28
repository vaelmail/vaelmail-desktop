import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { CaretDownIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useMail } from "@/features/mailbox/context";
import { reportMailboxLocked } from "@/lib/encryption/lock-state";
import { remainingTime } from "@/lib/mail/client";
import { applyOptimistic } from "@/lib/mail/optimistic";
import { mailOptions, mailScope, threadOptions } from "@/lib/mail/queries";
import { splitAdvancedSearch } from "@/lib/mail/search";
import {
  adjacentThread,
  applySelection,
  pruneSelection,
  selectionState,
  threadIds,
} from "@/lib/mail/selection";
import { createShortcutMatcher, goDestinations, type ShortcutCommand } from "@/lib/mail/shortcuts";
import type {
  ActionResult,
  Job,
  MailAction,
  MailCategory,
  MailFilter,
  MailItem,
} from "@/lib/mail/types";
import { openShortcuts } from "@/shell/commands";
import { limits, useLayout } from "@/shell/layout";
import {
  focusSearch,
  idleControls,
  useMailControls,
  type MailCommand,
  type MailControls,
} from "@/shell/mail-controls";
import { onMailDrop } from "@/shell/mail-drop";
import { openPalette } from "@/shell/palette";
import { navigateWindow, openHref, useDesktop } from "@/shell/store";
import { Button, Confirm, Dropdown, Empty, Failure, Loading } from "@/ui/controls";
import { Splitter } from "@/ui/splitter";
import { FirstInbox, isFirstInbox } from "./first-inbox";
import { mailActions } from "./mail-actions";
import {
  ActionModal,
  AdvancedSearchModal,
  JobModal,
  type ActionModalKind,
  type JobModalState,
} from "./mail-dialogs";
import { MailRow } from "./mail-row";
import { count, folderName, loadError } from "./mail-text";
import { Reader, type ReaderCommands } from "./reader";
import { ScrollMail } from "./scroll-mail";
import {
  useElementWide,
  useMailKeyboard,
  useOnline,
  useRememberPreviousView,
} from "./use-mail-shell";
import { setDraftsAside, useWorkspace } from "./workspace";

const doneText: Partial<Record<MailAction["type"], string>> = {
  archive: "archived",
  trash: "moved to trash",
  spam: "marked as spam",
  restore: "moved to the inbox",
  unsnooze: "moved to the inbox",
  move: "moved",
  label: "labeled",
  snooze: "put off for later",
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
    ? { title: "Your inbox is empty", description: "New mail shows up here by itself." }
    : {
        title: "Nothing in " + title,
        description: lines[view] || "Mail you put here shows up in this list.",
      };
}
export function MailApplication({ location }: { location: string }) {
  const { data, compose, request, refresh } = useMail();
  const localURL = useMemo(() => new URL(location, "https://desktop.invalid"), [location]);
  const pathname = localURL.pathname,
    search = localURL.searchParams;
  const applicationActive = useDesktop((state) => state.active === "mail");
  const applicationShown = useDesktop(
    (state) => state.windows.findLast((window) => window.appId !== "compose")?.id === "mail",
  );
  const currentLocation = () =>
    useDesktop.getState().windows.find((window) => window.id === "mail")?.href ?? location;
  const view = pathname.replace(/^\/webmail\/?/, "") || "inbox",
    threadId = search.get("thread");
  const root = useRef<HTMLDivElement>(null);
  const wide = useElementWide(root, true);
  const layout = useLayout();
  const [advanced, setAdvanced] = useState(false);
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
  }, [location]);
  const [snoozeTime, setSnoozeTime] = useState(""),
    [busy, setBusy] = useState(false),
    [searchFields, setSearchFields] = useState(() => splitAdvancedSearch("").fields),
    [searchText, setSearchText] = useState(""),
    [shortcutMatcher] = useState(createShortcutMatcher),
    selectionAnchor = useRef<string | null>(null),
    cursor = useRef<string | null>(null);
  useRememberPreviousView(data.mailbox.id, false, pathname, search);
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
    enabled: applicationShown,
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
    void openHref("/webmail/" + destination);
    setSelection([]);
    setAllMatching(false);
  };
  const title =
    data.resources.folders.find((f) => view === "folders/" + f.id)?.name ||
    data.resources.labels.find((f) => view === "labels/" + f.id)?.name ||
    data.resources.aliases.find((f) => view === "aliases/" + f.id)?.address ||
    (view === "all"
      ? "All mail"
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
  const sortable = !["drafts", "scheduled"].includes(view);
  const bin = view === "trash" || view === "spam";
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
    } else {
      setDraftsAside();
      chooseThread(item.threadId);
    }
  };
  const organize = (type: ActionModalKind, ids?: string[]) => {
    setActionTargets(ids ?? (selection.length ? null : threadId ? [threadId] : null));
    setActionModal(type);
  };
  const step = (by: 1 | -1, extend: boolean) => {
    const from = extend ? (cursor.current ?? threadId) : threadId;
    const next = adjacentThread(listedThreads, from, by);
    if (!next) return;
    if (extend) {
      const anchor = selectionAnchor.current ?? threadId;
      if (!anchor) return;
      setSelection(applySelection([anchor], listedThreads, next, true, anchor, true));
      selectionAnchor.current = anchor;
      cursor.current = next;
      setAllMatching(false);
      return;
    }
    const item = items.find((entry) => entry.threadId === next);
    if (item) openItem(item);
  };
  const runShortcut = (command: ShortcutCommand, extend = false) => {
    const destination = goDestinations[command];
    if (destination) return go(destination);
    const targets = selection.length ? selection : threadId ? [threadId] : [];
    const targeted = items.filter((item) => !!item.threadId && targets.includes(item.threadId));
    switch (command) {
      case "compose":
        return void compose();
      case "search":
        return focusSearch();
      case "help":
        return openShortcuts();
      case "palette":
        return openPalette();
      case "back":
        if (selection.length) clearSelection();
        else if (threadId) chooseThread(null);
        return;
      case "next":
        return step(1, extend);
      case "previous":
        return step(-1, extend);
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
    if (command === "move" || command === "label") organize(command);
    else if (command === "later") {
      if (!bin) organize("snooze");
    } else if (command === "trash" && bin) organize("delete");
    else if (command === "archive" && view !== "archive") void runAction("archive", undefined, ids);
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
  useMailKeyboard({
    active: applicationActive,
    shortcutsEnabled: data.mailbox.settings.shortcuts,
    matcher: shortcutMatcher,
    run: runShortcut,
  });

  const split = wide && data.mailbox.settings.reader === "split";
  const place = split ? layout.place : "single";
  const picked = selection.length ? selection : threadId ? [threadId] : [];
  const pickedItems = items.filter((item) => !!item.threadId && picked.includes(item.threadId));
  const controls: MailControls = {
    view: view.split("/")[0] ?? "",
    title,
    total: mail.data ? total : null,
    targets: allMatching ? total : picked.length,
    open: !!readerCommands && selection.length < 2,
    unread: pickedItems.length > 0 && pickedItems.some((item) => item.unread),
    starred: pickedItems.length
      ? pickedItems.every((item) => item.starred)
      : !!readerCommands?.starred,
    sortable,
    sort: filter.sort,
    unreadOnly: flags.unread,
    query: filter.query,
    address: readerCommands?.address ?? null,
    panes: place,
  };
  const runCommand = (command: MailCommand) => {
    const ids = picked;
    switch (command) {
      case "reply":
      case "replyAll":
      case "forward":
      case "block":
      case "details":
      case "saveFile":
      case "pause":
        return readerCommands?.[command]();
      case "archive":
      case "trash":
      case "spam":
      case "restore":
        return void runAction(command, undefined, ids);
      case "read":
        return void runAction(controls.unread ? "read" : "unread", undefined, ids);
      case "star":
        return void runAction(controls.starred ? "unstar" : "star", undefined, ids);
      case "move":
      case "label":
      case "delete":
        return organize(command);
      case "later":
        return organize("snooze");
      case "selectAll":
        selectionAnchor.current = null;
        return setSelection(listedThreads);
      case "clearSelection":
        if (selection.length) return clearSelection();
        return chooseThread(null);
      case "newest":
      case "oldest":
        return updateFilter("sort", command);
      case "unreadOnly":
        return updateFilter("unread", flags.unread ? undefined : "true");
      case "detailedSearch": {
        const split = splitAdvancedSearch(filter.query);
        setSearchText(split.text);
        setSearchFields(split.fields);
        return setAdvanced(true);
      }
    }
  };
  const latestRun = useRef(runCommand);
  useEffect(() => {
    latestRun.current = runCommand;
  });
  const signature = JSON.stringify(controls);
  useEffect(() => {
    useMailControls.setState({
      controls: { ...idleControls, ...(JSON.parse(signature) as MailControls) },
    });
  }, [signature]);
  useEffect(() => {
    useMailControls.setState({ run: (command) => latestRun.current(command) });
    return () => useMailControls.setState({ controls: idleControls, run: () => undefined });
  }, []);
  const compact = data.mailbox.settings.density === "compact";
  const activeIndex = threadId ? items.findIndex((item) => item.threadId === threadId) : -1;
  const main = data.mailbox.address.toLowerCase();
  const domain = main.split("@")[1];
  const showsAddress =
    !["sent", "drafts", "scheduled"].includes(view) && !view.startsWith("aliases/");
  const addressOf = (item: MailItem) => {
    const address = item.deliveredTo.toLowerCase();
    if (!address || address === main || item.locked || !showsAddress) return null;
    const [name = "", host] = address.split("@");
    return host === domain ? name : address;
  };
  const kindText = [
    flags.starred && "starred",
    flags.attachment && "with files",
    category && kinds.find(([id]) => id === category)?.[1].toLowerCase(),
    filter.service &&
      "from " + data.resources.services.find((service) => service.id === filter.service)?.name,
  ].filter(Boolean);

  const list = (
    <section
      className="wm-mail-list"
      data-mail-view={view.split("/")[0]}
      data-lines={compact ? "one" : "two"}
      aria-label={title + " messages"}
    >
      <header className="wm-list-heading">
        <h1>{filter.query && view === "search" ? `“${filter.query}”` : title}</h1>
        {sortable && (
          <>
            <button
              type="button"
              aria-pressed={flags.unread}
              onClick={() => updateFilter("unread", flags.unread ? undefined : "true")}
            >
              Unread
            </button>
            <Dropdown
              label="Filter and sort"
              className="wm-list-menu"
              items={[
                {
                  label: "Newest first",
                  checked: filter.sort === "newest",
                  action: () => updateFilter("sort", "newest"),
                },
                {
                  label: "Oldest first",
                  checked: filter.sort === "oldest",
                  action: () => updateFilter("sort", "oldest"),
                },
                "-",
                ...states.map(([id, label]) => ({
                  label,
                  checked: flags[id],
                  action: () => updateFilter(id, flags[id] ? undefined : "true"),
                })),
                "-",
                ...kinds.map(([id, label]) => ({
                  label,
                  checked: category === id,
                  action: () => updateFilter("category", category === id ? undefined : id),
                })),
              ]}
            >
              Show
              <CaretDownIcon size={14} aria-hidden />
            </Dropdown>
          </>
        )}
      </header>
      <div className="wm-columns" aria-hidden>
        <span>{["sent", "drafts", "scheduled"].includes(view) ? "To" : "From"}</span>
        <span>Subject</span>
        <span>Address</span>
        <button
          type="button"
          tabIndex={-1}
          disabled={!sortable}
          onClick={() => updateFilter("sort", filter.sort === "newest" ? "oldest" : "newest")}
        >
          {filter.sort === "newest" ? "Date, newest" : "Date, oldest"}
        </button>
      </div>
      {kindText.length > 0 && (
        <p className="wm-list-bar">
          <span>Only mail {kindText.join(", ")}.</span>
          <button type="button" className="wm-link" onClick={clearFilters}>
            Show all
          </button>
        </p>
      )}
      {firstInbox && (
        <FirstInbox address={data.mailbox.address} real={data.mode === "production"} />
      )}
      {bin && !filter.query && !filtered && total > 0 && (
        <p className="wm-list-bar">
          <span>{count(total, "message")}.</span>
          <Confirm
            title={"Delete " + count(total, "message") + " in " + title + " forever?"}
            description={total === 1 ? "You can’t get it back." : "You can’t get them back."}
            confirm={"Delete " + count(total, "message")}
            danger
            trigger={(open) => (
              <button type="button" className="wm-link" onClick={open}>
                Empty {title.toLowerCase()}
              </button>
            )}
            action={() => runAction("delete", undefined, listedThreads, true)}
          />
        </p>
      )}
      {filter.query && view !== "search" && (
        <p className="wm-list-bar">
          <span>Searched {title} only.</span>
          <button type="button" className="wm-link" onClick={searchAll}>
            Search all mail
          </button>
        </p>
      )}
      <div className="wm-mail-content">
        {mail.isPending ? (
          <Loading what={filter.query ? "Searching…" : "Loading mail…"} />
        ) : mail.error ? (
          <Failure error={loadError(mail.error)} retry={() => void mail.refetch()} />
        ) : firstInbox && !items.length ? null : !items.length ? (
          <Empty {...emptyText(view, title, filter.query, filtered)}>
            {filtered ? (
              <Button onClick={clearFilters}>Show all mail here</Button>
            ) : filter.query && view !== "search" ? (
              <Button onClick={searchAll}>Search all mail</Button>
            ) : null}
          </Empty>
        ) : (
          <ScrollMail
            key={JSON.stringify(filter)}
            cacheKey={JSON.stringify([...scope, filter])}
            activeIndex={activeIndex}
            className="wm-virtual-list"
            data={items}
            endReached={() => {
              if (mail.hasNextPage && !mail.isFetchingNextPage) void mail.fetchNextPage();
            }}
            itemContent={(_, item) => {
              const chosen = !!item.threadId && selection.includes(item.threadId);
              return (
                <MailRow
                  item={item}
                  address={addressOf(item)}
                  targetCount={chosen ? selection.length : 1}
                  actions={mailActions({
                    items: chosen ? pickedItems : [item],
                    view,
                    busy,
                    run: (type) =>
                      void runAction(type, undefined, chosen ? selection : [item.threadId!]),
                    organize: (type) => organize(type, chosen ? selection : [item.threadId!]),
                  })}
                  active={!!threadId && threadId === item.threadId}
                  selected={chosen}
                  timezone={data.mailbox.timezone}
                  showPreview={data.mailbox.settings.previews}
                  labels={data.resources.labels}
                  onOpen={() => {
                    if (selection.length) clearSelection();
                    selectionAnchor.current = item.threadId;
                    cursor.current = item.threadId;
                    openItem(item);
                  }}
                  onSelect={(range) => {
                    const id = item.threadId!;
                    const anchor = selectionAnchor.current ?? threadId;
                    setSelection((current) => {
                      const start =
                        !current.length && threadId && threadId !== id ? [threadId] : current;
                      return range
                        ? applySelection([], listedThreads, id, true, anchor, true)
                        : applySelection(start, listedThreads, id, !start.includes(id), id, false);
                    });
                    if (!range) selectionAnchor.current = id;
                    cursor.current = id;
                    setAllMatching(false);
                  }}
                />
              );
            }}
            components={{
              Footer: () => (mail.isFetchingNextPage ? <Loading what="Loading more…" /> : null),
            }}
          />
        )}
      </div>
    </section>
  );
  const many = selection.length > 1 || allMatching;
  const reader = (
    <div className="wm-reader-host">
      {many ? (
        <div className="wm-empty" role="status">
          <h2>{count(allMatching ? total : selection.length, "message")} selected</h2>
          <p>Use the toolbar to archive, delete, move or put them off.</p>
          <span className="wm-row">
            {total > items.length && allState === "all" && !allMatching && (
              <Button onClick={() => setAllMatching(true)}>
                Select all {total} in {title}
              </Button>
            )}
            <Button onClick={clearSelection}>Clear selection</Button>
          </span>
        </div>
      ) : threadId ? (
        <Reader
          key={threadId}
          id={threadId}
          active={applicationShown}
          onCommands={setReaderCommands}
          backLabel={title}
          {...(place === "single" ? { back: () => chooseThread(null) } : {})}
          action={runAction}
        />
      ) : (
        <div className="wm-empty">
          <p>{items.length ? "Select a message to read it." : ""}</p>
        </div>
      )}
    </div>
  );
  return (
    <div ref={root} className="wm wm-mail">
      {!online && (
        <p className="wm-notice" role="status">
          You are offline and see the mail saved on this computer. What you send leaves when you are
          back.
        </p>
      )}
      <div className="wm-panes" data-place={place}>
        {place !== "single" ? (
          <>
            {list}
            {place === "right" ? (
              <Splitter
                label="Width of the message list"
                value={layout.listWidth}
                {...limits.listWidth}
                onChange={(listWidth) => layout.set({ listWidth })}
                onReset={() => layout.set({ listWidth: 388 })}
              />
            ) : (
              <Splitter
                axis="y"
                label="Height of the message list"
                value={layout.listHeight}
                {...limits.listHeight}
                onChange={(listHeight) => layout.set({ listHeight })}
                onReset={() => layout.set({ listHeight: 320 })}
              />
            )}
            {reader}
          </>
        ) : threadId || many ? (
          reader
        ) : (
          list
        )}
      </div>
      <AdvancedSearchModal
        open={advanced}
        onClose={() => setAdvanced(false)}
        text={searchText}
        setText={setSearchText}
        fields={searchFields}
        setFields={setSearchFields}
        onSearch={(q) => {
          setAdvanced(false);
          if (q) void openHref("/webmail/search?q=" + encodeURIComponent(q));
        }}
      />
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
