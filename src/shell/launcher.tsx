import { useDeferredValue, useEffect, useRef, useState, type RefObject } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Command } from "cmdk";
import { toast } from "sonner";
import {
  ArrowClockwiseIcon,
  CopyIcon,
  DesktopIcon,
  FolderSimpleIcon,
  GearSixIcon,
  KeyboardIcon,
  LightningIcon,
  LockSimpleIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PencilSimpleIcon,
  SunIcon,
  TagSimpleIcon,
} from "@phosphor-icons/react";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { copyText } from "@/lib/copy-text";
import { useOptionalMail, type MailState } from "@/features/mailbox/context";
import { SenderIcon } from "@/features/mail/sender-icon";
import { bridge } from "@/lib/bridge";
import { applications, type AppId } from "@/lib/desktop/registry";
import { lockMailbox, type EncryptionStatus } from "@/lib/encryption/api";
import { encryptionQueryKey } from "@/lib/encryption/api";
import { settingId, searchSettings } from "@/lib/mail/settings-registry";
import type { MailItem, MailList } from "@/lib/mail/types";
import { useTheme, type ThemeChoice } from "@/lib/theme";
import { AppIcon } from "./icons";
import { usePalette } from "./palette";
import { openHref, useDesktop } from "./store";

const pages = (Object.keys(applications) as AppId[]).filter((id) => id !== "compose");

const folders = [
  ["Inbox", "inbox"],
  ["Starred", "starred"],
  ["Sent", "sent"],
  ["Drafts", "drafts"],
  ["Scheduled", "scheduled"],
  ["Snoozed", "snoozed"],
  ["Archive", "archive"],
  ["Spam", "spam"],
  ["Trash", "trash"],
  ["All mail", "all"],
] as const;

const themes: [ThemeChoice, string, typeof MoonIcon][] = [
  ["dark", "Dark colors", MoonIcon],
  ["light", "Light colors", SunIcon],
  ["system", "Colors of my device", DesktopIcon],
];

function useKnownMail(query: string): MailItem[] {
  const client = useQueryClient();
  if (query.length < 2) return [];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = new Map<string, MailItem>();
  for (const [, data] of client.getQueriesData<InfiniteData<MailList>>({ queryKey: ["mail"] })) {
    for (const item of data?.pages.flatMap((page) => page.items) ?? []) {
      if (!item.threadId || item.locked || found.has(item.threadId)) continue;
      const text =
        `${item.subject} ${item.sender.name ?? ""} ${item.sender.email} ${item.preview}`.toLowerCase();
      if (words.every((word) => text.includes(word))) found.set(item.threadId, item);
      if (found.size >= 5) return [...found.values()];
    }
  }
  return [...found.values()];
}

function matches(query: string, ...texts: (string | undefined)[]): boolean {
  const text = texts.join(" ").toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

function LauncherPanel({
  mail,
  close,
  input,
}: {
  mail: MailState;
  close: () => void;
  input: RefObject<HTMLInputElement | null>;
}) {
  const [text, setText] = useState("");
  const query = useDeferredValue(text.trim());
  const windows = useDesktop((state) => state.windows);
  const dispatch = useDesktop((state) => state.dispatch);
  const context = usePalette((state) => state.context);
  const setChoice = useTheme((state) => state.setChoice);
  const known = useKnownMail(query);
  const encrypted =
    useQueryClient().getQueryData<EncryptionStatus | null>(encryptionQueryKey)?.state === "enabled";
  const { resources } = mail.data;
  const drafts = windows.filter((window) => window.appId === "compose");

  const run = (action: () => void) => {
    close();
    requestAnimationFrame(action);
  };
  const go = (href: string) => run(() => void openHref(href));

  const actions: [string, string, React.ReactNode, () => void][] = [
    [
      "New message",
      "compose write mail",
      <PencilSimpleIcon key="i" size={18} />,
      () => void mail.compose(),
    ],
    [
      "Check for new mail",
      "refresh sync reconnect",
      <ArrowClockwiseIcon key="i" size={18} />,
      () => {
        void bridge.realtime.reconnect();
        void mail.refresh().catch(() => undefined);
      },
    ],
    [
      "Copy my address",
      mail.data.mailbox.address,
      <CopyIcon key="i" size={18} />,
      () =>
        void copyText(mail.data.mailbox.address)
          .then(() => toast.success("Address copied"))
          .catch(() => toast.error("We could not copy it.")),
    ],
    ...themes.map(([value, label, Icon]): [string, string, React.ReactNode, () => void] => [
      label,
      "theme appearance night day",
      <Icon key="i" size={18} />,
      () => {
        setChoice(value);
        void mail.setSettings({ theme: value });
      },
    ]),
    [
      "Keyboard shortcuts",
      "keys help hotkeys",
      <KeyboardIcon key="i" size={18} />,
      () => void openHref("/webmail/settings/shortcuts"),
    ],
    ...(encrypted
      ? [
          [
            "Lock the mailbox",
            "encryption encrypted key",
            <LockSimpleIcon key="i" size={18} />,
            () => void lockMailbox().catch((error: Error) => toast.error(error.message)),
          ] as [string, string, React.ReactNode, () => void],
        ]
      : []),
  ];

  const shownActions = actions.filter(([label, words]) => !query || matches(query, label, words));
  const shownContext = context.filter(({ label }) => !query || matches(query, label));
  const shownFolders = folders.filter(([label]) => !query || matches(query, label));
  const shownPages = pages.filter((id) => !query || matches(query, applications[id].title, id));
  const people = query
    ? resources.contacts
        .filter((person) => matches(query, person.name, ...person.emails))
        .slice(0, 5)
    : [];
  const aliases = query
    ? resources.aliases
        .filter((alias) => matches(query, alias.address, alias.description))
        .slice(0, 5)
    : [];
  const spaces = query
    ? [
        ...resources.folders.map((entry) => ({ ...entry, kind: "folders" as const })),
        ...resources.labels.map((entry) => ({ ...entry, kind: "labels" as const })),
      ].filter((entry) => matches(query, entry.name))
    : [];
  const settings = query ? searchSettings(query).slice(0, 6) : [];

  return (
    <Command label="Search" loop shouldFilter={false}>
      <div className="vx-launcher-input">
        <MagnifyingGlassIcon size={18} aria-hidden />
        <Command.Input
          ref={input}
          value={text}
          onValueChange={setText}
          placeholder="Search mail, people and settings"
          aria-label="Search mail, people and settings"
        />
        <kbd>Esc</kbd>
      </div>
      <Command.List>
        <Command.Empty>Nothing matches.</Command.Empty>
        {query && (
          <Command.Group heading="Mail">
            <Command.Item
              value={"search " + query}
              onSelect={() => go("/webmail/search?q=" + encodeURIComponent(query))}
            >
              <MagnifyingGlassIcon size={18} aria-hidden />
              <span>
                Search all mail for <b>{query}</b>
              </span>
              <small>Enter</small>
            </Command.Item>
            {known.map((item) => (
              <Command.Item
                key={item.threadId}
                value={"mail " + item.threadId}
                onSelect={() => go("/webmail/all?thread=" + item.threadId)}
              >
                <SenderIcon sender={item.sender} messageId={item.messageId} />
                <span>{item.subject || "(No subject)"}</span>
                <small>{item.sender.name || item.sender.email}</small>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {shownContext.length > 0 && (
          <Command.Group heading="Here">
            {shownContext.map(({ label, run: act }) => (
              <Command.Item key={label} value={"here " + label} onSelect={() => run(act)}>
                <LightningIcon size={18} aria-hidden />
                <span>{label}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {people.length > 0 && (
          <Command.Group heading="People">
            {people.map((person) => (
              <Command.Item
                key={person.id}
                value={"person " + person.id}
                onSelect={() =>
                  run(
                    () =>
                      void mail.compose({
                        to: [{ email: person.emails[0] ?? "", name: person.name }],
                      }),
                  )
                }
              >
                <SenderIcon sender={{ name: person.name, email: person.emails[0] ?? "" }} />
                <span>{person.name || person.emails[0]}</span>
                <small>Write to {person.emails[0]}</small>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {shownActions.length > 0 && (
          <Command.Group heading="Do">
            {shownActions.map(([label, , icon, act]) => (
              <Command.Item key={label} value={"do " + label} onSelect={() => run(act)}>
                {icon}
                <span>{label}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {aliases.length > 0 && (
          <Command.Group heading="Your aliases">
            {aliases.map((alias) => (
              <Command.Item
                key={alias.id}
                value={"alias " + alias.id}
                onSelect={() => go("/webmail/aliases/" + alias.id)}
              >
                <AppIcon icon="aliases" size={18} />
                <span>{alias.address}</span>
                <small>{alias.description}</small>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {(shownFolders.length > 0 || spaces.length > 0) && (
          <Command.Group heading="Folders">
            {shownFolders.map(([label, id]) => (
              <Command.Item key={id} value={"folder " + id} onSelect={() => go("/webmail/" + id)}>
                <AppIcon icon="mail" size={18} />
                <span>{label}</span>
              </Command.Item>
            ))}
            {spaces.map((entry) => (
              <Command.Item
                key={entry.id}
                value={"space " + entry.id}
                onSelect={() => go(`/webmail/${entry.kind}/${entry.id}`)}
              >
                {entry.kind === "folders" ? (
                  <FolderSimpleIcon size={18} aria-hidden />
                ) : (
                  <TagSimpleIcon size={18} aria-hidden />
                )}
                <span>{entry.name}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {shownPages.length > 0 && (
          <Command.Group heading="Go to">
            {shownPages.map((id) => (
              <Command.Item
                key={id}
                value={"page " + id}
                onSelect={() => go(applications[id].href)}
              >
                <AppIcon icon={applications[id].icon} size={18} />
                <span>{applications[id].title}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {settings.length > 0 && (
          <Command.Group heading="Settings">
            {settings.map((control) => (
              <Command.Item
                key={control.title}
                value={"setting " + control.title}
                onSelect={() =>
                  go(
                    (control.destination || "/webmail/settings/" + control.section) +
                      "?control=" +
                      settingId(control.anchor),
                  )
                }
              >
                <GearSixIcon size={18} aria-hidden />
                <span>{control.title}</span>
                <small>{control.description}</small>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {drafts.length > 0 && !query && (
          <Command.Group heading="Open drafts">
            {drafts.map((window) => (
              <Command.Item
                key={window.id}
                value={"draft " + window.id}
                onSelect={() => run(() => dispatch({ type: "activate", id: window.id }))}
              >
                <AppIcon icon="compose" size={18} />
                <span>{window.title ?? applications.compose.title}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
      </Command.List>
    </Command>
  );
}

export function Launcher() {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mail = useOptionalMail();

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      const combo = event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey);
      if (!combo || event.altKey || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen((current) => !current);
    };
    const request = () => setOpen(true);
    window.addEventListener("keydown", toggle, true);
    window.addEventListener("vael:launcher", request);
    return () => {
      window.removeEventListener("keydown", toggle, true);
      window.removeEventListener("vael:launcher", request);
    };
  }, []);

  if (!mail) return null;
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="wm-backdrop" data-soft />
        <Dialog.Popup className="vx-launcher" initialFocus={input}>
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <Dialog.Description className="sr-only">
            Search mail, people, folders and settings. Use the arrow keys to move and Enter to open.
          </Dialog.Description>
          <LauncherPanel mail={mail} close={() => setOpen(false)} input={input} />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
