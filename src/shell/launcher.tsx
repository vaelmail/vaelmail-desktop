import { useDeferredValue, useEffect, useRef, useState, type RefObject } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Command } from "cmdk";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useOptionalMail, type MailState } from "@/features/mailbox/context";
import { applications } from "@/lib/desktop/registry";
import { settingId, searchSettings } from "@/lib/mail/settings-registry";
import type { MailItem, MailList } from "@/lib/mail/types";
import { menus, type Command as AppCommand, type CommandId, type Commands } from "./commands";
import { keyText } from "./keys";
import { openHref, useDesktop } from "./store";

const usual: CommandId[] = [
  "compose",
  "newAddress",
  "copyMain",
  "refresh",
  "addresses",
  "contacts",
];
const everything: CommandId[] = menus
  .flatMap(({ items }) => items.flatMap((item) => (typeof item === "string" ? [item] : item.items)))
  .filter((item) => item !== "-" && item !== "palette") as CommandId[];

const folders = [
  ["Inbox", "inbox"],
  ["Starred", "starred"],
  ["Sent", "sent"],
  ["Drafts", "drafts"],
  ["Scheduled", "scheduled"],
  ["Later", "snoozed"],
  ["Archive", "archive"],
  ["Spam", "spam"],
  ["Trash", "trash"],
  ["All mail", "all"],
] as const;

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
  commands,
  close,
  input,
}: {
  mail: MailState;
  commands: Commands;
  close: () => void;
  input: RefObject<HTMLInputElement | null>;
}) {
  const [text, setText] = useState("");
  const query = useDeferredValue(text.trim());
  const windows = useDesktop((state) => state.windows);
  const dispatch = useDesktop((state) => state.dispatch);
  const known = useKnownMail(query);
  const { resources } = mail.data;
  const drafts = windows.filter((window) => window.appId === "compose");

  const run = (action: () => void) => {
    close();
    requestAnimationFrame(action);
  };
  const go = (href: string) => run(() => void openHref(href));
  const usable = (id: CommandId) => {
    const command: AppCommand = commands[id];
    return !command.hidden && command.enabled !== false;
  };

  const shownCommands = (query ? everything : usual).filter(
    (id) => usable(id) && (!query || matches(query, commands[id].label)),
  );
  const shownFolders = folders.filter(([label]) => !query || matches(query, label));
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
    <Command label="Find" loop shouldFilter={false}>
      <div className="vx-launcher-input">
        <Command.Input
          ref={input}
          value={text}
          onValueChange={setText}
          placeholder="Type a command, a name, an address or words from a mail"
          aria-label="Find a command, a person, an address or a mail"
        />
      </div>
      <Command.List>
        <Command.Empty>Nothing matches.</Command.Empty>
        {shownCommands.length > 0 && (
          <Command.Group heading="Commands">
            {shownCommands.map((id) => {
              const command: AppCommand = commands[id];
              return (
                <Command.Item
                  key={id}
                  value={"command " + id}
                  onSelect={() => run(() => commands[id].run())}
                >
                  <span>{command.label.replace("…", "")}</span>
                  {command.keys && <kbd>{keyText(command.keys)}</kbd>}
                </Command.Item>
              );
            })}
          </Command.Group>
        )}
        {query && (
          <Command.Group heading="Mail">
            <Command.Item
              value={"search " + query}
              onSelect={() => go("/webmail/search?q=" + encodeURIComponent(query))}
            >
              <span>
                Search all mail for <b>{query}</b>
              </span>
            </Command.Item>
            {known.map((item) => (
              <Command.Item
                key={item.threadId}
                value={"mail " + item.threadId}
                onSelect={() => go("/webmail/all?thread=" + item.threadId)}
              >
                <span>{item.subject || "(No subject)"}</span>
                <small>{item.sender.name || item.sender.email}</small>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {people.length > 0 && (
          <Command.Group heading="Contacts">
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
                <span>{person.name || person.emails[0]}</span>
                <small>Write to {person.emails[0]}</small>
              </Command.Item>
            ))}
          </Command.Group>
        )}
        {aliases.length > 0 && (
          <Command.Group heading="Addresses">
            {aliases.map((alias) => (
              <Command.Item
                key={alias.id}
                value={"alias " + alias.id}
                onSelect={() => go("/webmail/aliases/" + alias.id)}
              >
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
                <span>{label}</span>
              </Command.Item>
            ))}
            {spaces.map((entry) => (
              <Command.Item
                key={entry.id}
                value={"space " + entry.id}
                onSelect={() => go(`/webmail/${entry.kind}/${entry.id}`)}
              >
                <span>{entry.name}</span>
                <small>{entry.kind === "labels" ? "Label" : "Folder"}</small>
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
                onSelect={() => go(control.href + "?control=" + settingId(control.anchor))}
              >
                <span>{control.title}</span>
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
                <span>{window.title ?? applications.compose.title}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
      </Command.List>
    </Command>
  );
}

export function Launcher({ commands }: { commands: Commands }) {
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
        <Dialog.Popup className="vx-launcher" initialFocus={input}>
          <Dialog.Title className="sr-only">Find a command</Dialog.Title>
          <Dialog.Description className="sr-only">
            Use the arrow keys to move and Enter to choose.
          </Dialog.Description>
          <LauncherPanel
            mail={mail}
            commands={commands}
            close={() => setOpen(false)}
            input={input}
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
