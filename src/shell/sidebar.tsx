import { useEffect, useState, type DragEvent } from "react";
import { Menu } from "@base-ui/react/menu";
import {
  ArchiveIcon,
  CaretDownIcon,
  ClockCountdownIcon,
  CopyIcon,
  DesktopIcon,
  EnvelopeSimpleIcon,
  FolderSimpleIcon,
  GearSixIcon,
  InfoIcon,
  LockSimpleIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PaperPlaneTiltIcon,
  PencilSimpleIcon,
  PencilSimpleLineIcon,
  PlusIcon,
  ShieldWarningIcon,
  SidebarSimpleIcon,
  SignOutIcon,
  StackIcon,
  StarIcon,
  SunIcon,
  TimerIcon,
  TrashIcon,
  UserCircleIcon,
  type Icon,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { copyText } from "@/lib/copy-text";
import { useOptionalMail, type MailState } from "@/features/mailbox/context";
import { encryptionQueryKey } from "@/lib/encryption/api";
import { sizeText } from "@/features/mail/mail-text";
import { encryptionStatus, lockMailbox } from "@/lib/encryption/api";
import { useMailboxLock, openUnlockPrompt } from "@/lib/encryption/lock-state";
import { applications, type AppId } from "@/lib/desktop/registry";
import type { ThemeChoice } from "@/lib/theme";
import { AppIcon } from "./icons";
import { dropMail, threadType } from "./mail-drop";
import { modifierLabel } from "./platform";
import { openHref, useDesktop } from "./store";

const mainFolders: [string, string, Icon][] = [
  ["inbox", "Inbox", EnvelopeSimpleIcon],
  ["starred", "Starred", StarIcon],
  ["sent", "Sent", PaperPlaneTiltIcon],
  ["drafts", "Drafts", PencilSimpleLineIcon],
  ["scheduled", "Scheduled", ClockCountdownIcon],
];

const moreFolders: [string, string, Icon][] = [
  ["snoozed", "Snoozed", TimerIcon],
  ["archive", "Archive", ArchiveIcon],
  ["spam", "Spam", ShieldWarningIcon],
  ["trash", "Trash", TrashIcon],
  ["all", "All mail", StackIcon],
];

const people: AppId[] = ["contacts", "aliases", "services"];
const dropActions: Record<string, "archive" | "trash" | "spam" | "restore" | "star"> = {
  inbox: "restore",
  starred: "star",
  archive: "archive",
  spam: "spam",
  trash: "trash",
};

const storageKey = "vael:sidebar";
const moreKey = "vael:sidebar-more";

export function useSidebarCollapsed(): [boolean, (next: boolean) => void] {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(storageKey) === "rail");
  const update = (next: boolean) => {
    localStorage.setItem(storageKey, next ? "rail" : "expanded");
    setCollapsed(next);
  };
  return [collapsed, update];
}

function useMailView(): { view: string; query: string } {
  const href = useDesktop((state) => state.windows.find((window) => window.id === "mail")?.href);
  const url = new URL(href ?? "/webmail/inbox", "https://desktop.invalid");
  return {
    view: url.pathname.replace(/^\/webmail\/?/, "") || "inbox",
    query: url.searchParams.get("q") ?? "",
  };
}

type DropTarget = { type: Parameters<typeof dropMail>[1]; value?: string };

function NavLink({
  label,
  href,
  icon,
  active,
  count,
  drop,
  hint,
}: {
  label: string;
  href: string;
  icon: React.ReactNode;
  active: boolean;
  count?: number;
  drop?: DropTarget;
  hint?: string;
}) {
  const [over, setOver] = useState(false);
  const accepts = (event: DragEvent) => !!drop && event.dataTransfer.types.includes(threadType);
  return (
    <button
      type="button"
      className="vx-nav-item"
      aria-current={active ? "page" : undefined}
      aria-label={count ? `${label}, ${count}` : label}
      data-drop={over || undefined}
      title={hint ? `${label} (${hint})` : label}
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
      <span className="vx-nav-icon">{icon}</span>
      <span className="vx-nav-label">{label}</span>
      {!!count && <span className="vx-nav-count">{count > 999 ? "999+" : count}</span>}
    </button>
  );
}

function Folders({ mail, mailActive }: { mail: MailState; mailActive: boolean }) {
  const { view, query } = useMailView();
  const { counts, resources } = mail.data;
  const [more, setMore] = useState(() => localStorage.getItem(moreKey) === "open");
  const inside = (name: string) => mailActive && view === name;
  const showMore = more || moreFolders.some(([id]) => inside(id));
  const folder = ([id, label, Glyph]: [string, string, Icon]) => (
    <NavLink
      key={id}
      label={label}
      href={"/webmail/" + id}
      icon={<Glyph size={18} weight={inside(id) ? "fill" : "regular"} />}
      active={inside(id)}
      {...(["inbox", "drafts", "scheduled"].includes(id) && counts[id]
        ? { count: counts[id] }
        : {})}
      {...(dropActions[id] ? { drop: { type: dropActions[id] } } : {})}
    />
  );
  const searches = resources["saved-searches"];
  return (
    <>
      <div className="vx-nav-group">
        {mainFolders.map(folder)}
        {showMore && moreFolders.map(folder)}
        <button
          type="button"
          className="vx-nav-item vx-nav-more"
          aria-expanded={showMore}
          title={showMore ? "Show fewer folders" : "Show more folders"}
          onClick={() => {
            localStorage.setItem(moreKey, showMore ? "closed" : "open");
            setMore(!showMore);
          }}
        >
          <span className="vx-nav-icon">
            <CaretDownIcon size={14} />
          </span>
          <span className="vx-nav-label">{showMore ? "Fewer" : "More"}</span>
        </button>
      </div>
      <div className="vx-nav-group">
        <div className="vx-nav-heading">
          <span>Folders and labels</span>
          <button
            type="button"
            aria-label="Manage folders and labels"
            title="Manage folders and labels"
            onClick={() => void openHref("/webmail/settings/organization")}
          >
            <PlusIcon size={13} weight="bold" />
          </button>
        </div>
        {resources.folders.map((entry) => (
          <NavLink
            key={entry.id}
            label={entry.name}
            href={"/webmail/folders/" + entry.id}
            icon={<FolderSimpleIcon size={18} />}
            active={inside("folders/" + entry.id)}
            drop={{ type: "move", value: entry.id }}
          />
        ))}
        {resources.labels.map((entry) => (
          <NavLink
            key={entry.id}
            label={entry.name}
            href={"/webmail/labels/" + entry.id}
            icon={<span className={"wm-dot " + entry.color} />}
            active={inside("labels/" + entry.id)}
            drop={{ type: "label", value: entry.id }}
          />
        ))}
        {searches.map((entry) => (
          <NavLink
            key={entry.id}
            label={entry.name}
            href={"/webmail/search?q=" + encodeURIComponent(entry.query)}
            icon={<MagnifyingGlassIcon size={17} />}
            active={inside("search") && query === entry.query}
          />
        ))}
      </div>
    </>
  );
}

const themes: [ThemeChoice, string, Icon][] = [
  ["dark", "Dark", MoonIcon],
  ["light", "Light", SunIcon],
  ["system", "Same as my device", DesktopIcon],
];

function LockItem() {
  const status = useQuery({
    queryKey: encryptionQueryKey,
    queryFn: ({ signal }) => encryptionStatus(signal),
    staleTime: 60_000,
    retry: false,
  });
  const locked = useMailboxLock((state) => state.locked);
  if (!status.data || status.data.state !== "enabled") return null;
  return (
    <Menu.Item
      className="wm-menu-item"
      onClick={() => {
        if (locked) openUnlockPrompt();
        else void lockMailbox().catch((error: Error) => toast.error(error.message));
      }}
    >
      <LockSimpleIcon size={17} />
      {locked ? "Unlock the mailbox" : "Lock the mailbox"}
    </Menu.Item>
  );
}

function AccountMenu({ mail, onSignOut }: { mail: MailState; onSignOut: () => void }) {
  const { address, plan, settings } = mail.data.mailbox;
  const { used, limit } = mail.data.storage;
  const name = mail.data.resources.identities.find(
    (identity) => identity.id === settings.defaultIdentity || identity.email === address,
  )?.name;
  const share = limit ? Math.min(100, Math.max(1, (used / limit) * 100)) : 0;
  const copy = () =>
    void copyText(address)
      .then(() => toast.success("Address copied"))
      .catch(() => toast.error("We could not copy it. Select the address and copy it yourself."));
  return (
    <Menu.Root>
      <Menu.Trigger className="vx-identity" aria-label={`Account menu for ${address}`}>
        <span className="vx-avatar" aria-hidden>
          {(name ?? address).slice(0, 1).toUpperCase()}
        </span>
        <span className="vx-identity-text">
          <span className="vx-identity-address" translate="no">
            {address}
          </span>
          <span className="vx-identity-storage" aria-label="Space used">
            <span style={{ width: `${share}%` }} />
          </span>
        </span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="top" align="start" sideOffset={8} className="wm-menu-positioner">
          <Menu.Popup className="wm-menu vx-account-menu">
            <div className="vx-menu-head">
              <strong translate="no">{address}</strong>
              <span>
                {plan === "plus" ? "Plus" : "Free"} · {sizeText(used)} of {sizeText(limit)} used
              </span>
            </div>
            <Menu.Item className="wm-menu-item" onClick={copy}>
              <CopyIcon size={17} />
              Copy address
            </Menu.Item>
            <Menu.Item
              className="wm-menu-item"
              onClick={() => void openHref(applications.account.href)}
            >
              <UserCircleIcon size={17} />
              My account
            </Menu.Item>
            <LockItem />
            <Menu.Separator className="vx-menu-separator" />
            <Menu.RadioGroup
              value={settings.theme}
              onValueChange={(theme) => void mail.setSettings({ theme: theme as ThemeChoice })}
            >
              {themes.map(([value, label, Glyph]) => (
                <Menu.RadioItem key={value} value={value} className="wm-menu-item">
                  <Glyph size={17} />
                  {label}
                  <Menu.RadioItemIndicator className="vx-menu-check">✓</Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
            <Menu.Separator className="vx-menu-separator" />
            <Menu.Item
              className="wm-menu-item"
              onClick={() => void openHref(applications.about.href)}
            >
              <InfoIcon size={17} />
              About VaelMail
            </Menu.Item>
            <Menu.Item className="wm-menu-item danger" onClick={onSignOut}>
              <SignOutIcon size={17} />
              Sign out
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function Sidebar({
  current,
  collapsed,
  onCollapse,
  onSignOut,
}: {
  current: AppId | null;
  collapsed: boolean;
  onCollapse: (next: boolean) => void;
  onSignOut: () => void;
}) {
  const mail = useOptionalMail();

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key === "\\") {
        event.preventDefault();
        onCollapse(!collapsed);
      }
    };
    window.addEventListener("keydown", toggle);
    return () => window.removeEventListener("keydown", toggle);
  }, [collapsed, onCollapse]);

  if (!mail) return null;
  return (
    <nav className="vx-sidebar" data-collapsed={collapsed || undefined} aria-label="VaelMail">
      <button
        type="button"
        className="vx-compose"
        onClick={() => void mail.compose()}
        title="New message (C)"
      >
        <PencilSimpleIcon size={18} weight="bold" />
        <span className="vx-nav-label">New message</span>
      </button>
      <div className="vx-nav-scroll">
        <Folders mail={mail} mailActive={current === "mail"} />
        <div className="vx-nav-group">
          <div className="vx-nav-heading">
            <span>People and addresses</span>
          </div>
          {people.map((id, index) => (
            <NavLink
              key={id}
              label={applications[id].title}
              href={applications[id].href}
              icon={<AppIcon icon={applications[id].icon} size={18} />}
              active={current === id}
              hint={`${modifierLabel}+${index + 2}`}
            />
          ))}
        </div>
      </div>
      <div className="vx-nav-foot">
        <AccountMenu mail={mail} onSignOut={onSignOut} />
        <button
          type="button"
          className="vx-icon-button"
          aria-label="Settings"
          title={`Settings (${modifierLabel}+6)`}
          aria-current={current === "settings" ? "page" : undefined}
          onClick={() => void openHref(applications.settings.href)}
        >
          <GearSixIcon size={18} weight={current === "settings" ? "fill" : "regular"} />
        </button>
        <button
          type="button"
          className="vx-icon-button"
          aria-label={collapsed ? "Show names in the sidebar" : "Use the narrow sidebar"}
          title={`${collapsed ? "Wide" : "Narrow"} sidebar (${modifierLabel}+\\)`}
          onClick={() => onCollapse(!collapsed)}
        >
          <SidebarSimpleIcon size={18} />
        </button>
      </div>
    </nav>
  );
}
