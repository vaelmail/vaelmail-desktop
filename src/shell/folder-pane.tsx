import { useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import {
  AddressBookIcon,
  ArchiveIcon,
  CalendarCheckIcon,
  CaretDownIcon,
  ClockIcon,
  FileIcon,
  FolderSimpleIcon,
  GearSixIcon,
  MagnifyingGlassIcon,
  PaperPlaneTiltIcon,
  PlusIcon,
  ProhibitIcon,
  StackIcon,
  StarIcon,
  TrashIcon,
  TrayIcon,
  type Icon,
} from "@phosphor-icons/react";
import type { MailState } from "@/features/mailbox/context";
import type { AppId } from "@/lib/desktop/registry";
import type { Alias } from "@/lib/mail/types";
import { useSmallStore } from "@/lib/use-small-store";
import { copyAddress } from "./commands";
import { dropMail, threadType } from "./mail-drop";
import { openHref, useDesktop } from "./store";

const folders: [string, string, Icon][] = [
  ["inbox", "Inbox", TrayIcon],
  ["snoozed", "Later", ClockIcon],
  ["drafts", "Drafts", FileIcon],
  ["sent", "Sent", PaperPlaneTiltIcon],
  ["scheduled", "Scheduled", CalendarCheckIcon],
  ["starred", "Starred", StarIcon],
  ["archive", "Archive", ArchiveIcon],
  ["spam", "Spam", ProhibitIcon],
  ["trash", "Trash", TrashIcon],
  ["all", "All mail", StackIcon],
];

const counted = new Set(["inbox", "snoozed", "drafts", "scheduled"]);
const dropActions: Record<string, "archive" | "trash" | "spam" | "restore" | "star"> = {
  inbox: "restore",
  starred: "star",
  archive: "archive",
  spam: "spam",
  trash: "trash",
};
const shownAddresses = 8;

type DropTarget = { type: Parameters<typeof dropMail>[1]; value?: string };

export function useMailView(): { view: string; query: string } {
  const href = useDesktop((state) => state.windows.find((window) => window.id === "mail")?.href);
  const url = new URL(href ?? "/webmail/inbox", "https://desktop.invalid");
  return {
    view: url.pathname.replace(/^\/webmail\/?/, "") || "inbox",
    query: url.searchParams.get("q") ?? "",
  };
}

function FolderRow({
  label,
  href,
  icon,
  active,
  count,
  note,
  quiet,
  drop,
  title,
}: {
  label: string;
  href: string;
  icon?: ReactNode;
  active: boolean;
  count?: number;
  note?: string;
  quiet?: boolean;
  drop?: DropTarget;
  title?: string;
}) {
  const [over, setOver] = useState(false);
  const accepts = (event: DragEvent) => !!drop && event.dataTransfer.types.includes(threadType);
  return (
    <button
      type="button"
      className="vx-folder"
      aria-current={active ? "page" : undefined}
      aria-label={[title ?? label, count, note].filter(Boolean).join(", ")}
      title={title}
      data-drop={over || undefined}
      data-quiet={quiet || undefined}
      data-counted={!!count || undefined}
      onClick={() => void openHref(href)}
      onDragOver={(event) => {
        if (!accepts(event)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        setOver(false);
        if (!drop || !accepts(event)) return;
        event.preventDefault();
        dropMail(event.dataTransfer, drop.type, drop.value);
      }}
    >
      <span className="vx-folder-icon">{icon}</span>
      <span className="vx-folder-name">{label}</span>
      {note && <span className="vx-folder-note">{note}</span>}
      {!!count && <span className="vx-folder-count">{count}</span>}
    </button>
  );
}

function Group({
  id,
  label,
  action,
  children,
}: {
  id: string;
  label: string;
  action?: { label: string; href: string };
  children: ReactNode;
}) {
  const [closed, setClosed] = useSmallStore("vael:pane-" + id, "");
  return (
    <section className="vx-folder-group" aria-label={label}>
      <header>
        <button
          type="button"
          aria-expanded={!closed}
          onClick={() => setClosed(closed ? "" : "closed")}
        >
          <CaretDownIcon size={16} aria-hidden />
          {label}
        </button>
        {action && (
          <button
            type="button"
            className="wm-icon"
            aria-label={action.label}
            title={action.label}
            onClick={() => void openHref(action.href)}
          >
            <PlusIcon size={16} />
          </button>
        )}
      </header>
      {!closed && children}
    </section>
  );
}

const shortAddress = (address: string, main: string) => {
  const [name = "", domain] = address.split("@");
  return domain === main.split("@")[1] ? name : address;
};

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>(".vx-folder")];
  const at = rows.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  const next =
    event.key === "ArrowDown"
      ? rows[at + 1]
      : event.key === "ArrowUp"
        ? rows[at - 1]
        : event.key === "Home"
          ? rows[0]
          : event.key === "End"
            ? rows.at(-1)
            : /^[\p{L}\p{N}]$/u.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey
              ? [...rows.slice(at + 1), ...rows.slice(0, at)].find((row) =>
                  row.textContent?.toLowerCase().startsWith(event.key.toLowerCase()),
                )
              : undefined;
  if (!next) return;
  event.preventDefault();
  event.stopPropagation();
  next.focus();
}

export function FolderPane({ mail, current }: { mail: MailState; current: AppId | null }) {
  const { view, query } = useMailView();
  const { counts, resources, mailbox } = mail.data;
  const inside = (name: string) => current === "mail" && view === name;
  const aliases = [...resources.aliases].sort(
    (a, b) => Number(b.enabled) - Number(a.enabled) || b.order - a.order,
  );
  const picked = aliases.slice(0, shownAddresses);
  const active = aliases.find((alias) => inside("aliases/" + alias.id));
  if (active && !picked.includes(active)) picked.push(active);
  const alias = (entry: Alias) => (
    <FolderRow
      key={entry.id}
      label={shortAddress(entry.address, mailbox.address)}
      title={entry.description ? `${entry.address} (${entry.description})` : entry.address}
      href={"/webmail/aliases/" + entry.id}
      active={inside("aliases/" + entry.id)}
      quiet={!entry.enabled}
      {...(entry.enabled ? {} : { note: "paused" })}
    />
  );

  return (
    <nav className="vx-folders" aria-label="Folders" onKeyDown={moveFocus}>
      <div className="vx-folders-scroll">
        {folders
          .filter(([id]) => id !== "scheduled" || !!counts.scheduled || inside(id))
          .map(([id, label, Glyph]) => (
            <FolderRow
              key={id}
              label={label}
              href={"/webmail/" + id}
              icon={<Glyph size={16} aria-hidden />}
              active={inside(id)}
              {...(counted.has(id) && counts[id] ? { count: counts[id] } : {})}
              {...(dropActions[id] ? { drop: { type: dropActions[id] } } : {})}
            />
          ))}
        <Group
          id="addresses"
          label="Addresses"
          action={{ label: "New address", href: "/webmail/aliases?new=1" }}
        >
          <div className="vx-folder-main">
            <button
              type="button"
              className="vx-folder"
              title={`Copy ${mailbox.address}`}
              aria-label={`Your main address, ${mailbox.address}. Copy it.`}
              onClick={() => copyAddress(mailbox.address)}
            >
              <span className="vx-folder-icon" />
              <span className="vx-folder-name" translate="no">
                {mailbox.address}
              </span>
              <span className="vx-folder-note">Copy</span>
            </button>
          </div>
          {picked.map(alias)}
          <FolderRow
            label={
              aliases.length > picked.length
                ? `All ${aliases.length + 1} addresses`
                : "All addresses"
            }
            href="/webmail/aliases"
            active={current === "aliases"}
          />
        </Group>
        <Group
          id="folders"
          label="Folders"
          action={{
            label: "New folder or label",
            href: "/webmail/settings/mail?control=setting-folders",
          }}
        >
          {resources.folders.map((entry) => (
            <FolderRow
              key={entry.id}
              label={entry.name}
              href={"/webmail/folders/" + entry.id}
              icon={<FolderSimpleIcon size={16} aria-hidden />}
              active={inside("folders/" + entry.id)}
              drop={{ type: "move", value: entry.id }}
            />
          ))}
          {resources.labels.map((entry) => (
            <FolderRow
              key={entry.id}
              label={entry.name}
              href={"/webmail/labels/" + entry.id}
              icon={<span className={"wm-dot " + entry.color} />}
              active={inside("labels/" + entry.id)}
              drop={{ type: "label", value: entry.id }}
            />
          ))}
          {resources["saved-searches"].map((entry) => (
            <FolderRow
              key={entry.id}
              label={entry.name}
              href={"/webmail/search?q=" + encodeURIComponent(entry.query)}
              icon={<MagnifyingGlassIcon size={16} aria-hidden />}
              active={inside("search") && query === entry.query}
            />
          ))}
        </Group>
      </div>
      <div className="vx-folders-end">
        <FolderRow
          label="Contacts"
          href="/webmail/contacts"
          icon={<AddressBookIcon size={16} aria-hidden />}
          active={current === "contacts"}
        />
        <FolderRow
          label="Settings"
          href="/webmail/settings/general"
          icon={<GearSixIcon size={16} aria-hidden />}
          active={current === "settings"}
        />
      </div>
    </nav>
  );
}
