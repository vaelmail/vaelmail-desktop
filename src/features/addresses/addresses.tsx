import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CaretDownIcon, CaretUpIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMail } from "@/features/mailbox/context";
import { ResourceForm } from "@/features/mail/alias-shared";
import { useAliasSenders } from "@/features/mail/alias-watch";
import { loadError } from "@/features/mail/mail-text";
import { PauseAddress, useAddressSwitch } from "@/features/mail/pause-address";
import { api } from "@/lib/mail/client";
import { rowDate } from "@/lib/mail/date";
import type { Alias, ServicesWorkspace, ServiceSuggestion } from "@/lib/mail/types";
import { copyAddress } from "@/shell/commands";
import { useWindowLocation } from "@/shell/window-context";
import { Button, Confirm, Failure, Loading, MailLink, Modal } from "@/ui/controls";
import { AddressDetail } from "./address-detail";
import {
  addressRows,
  filterRows,
  sortRows,
  type ServiceRow,
  type Sorting,
  type SortKey,
} from "./rows";
import { CleanupDialog, ServiceForm, useCleanup, type EditingService } from "./service-dialogs";

const columns: [SortKey, string][] = [
  ["address", "Address"],
  ["who", "Who writes here"],
  ["messages", "Messages"],
  ["last", "Last mail"],
  ["state", "State"],
];

const states = [
  ["all", "All"],
  ["On", "On"],
  ["Paused", "Paused"],
  ["Muted", "Muted"],
] as const;

export function Addresses() {
  const { data, request, refresh } = useMail();
  const { searchParams, navigate } = useWindowLocation();
  const { mailbox, resources, capabilities } = data;
  const workspace = useQuery({
    queryKey: ["services", mailbox.id, mailbox.generation],
    queryFn: ({ signal }) =>
      api<ServicesWorkspace>("services/workspace", "GET", undefined, undefined, signal),
  });
  const senders = useAliasSenders();
  const change = useAddressSwitch();
  const [query, setQuery] = useState(""),
    [state, setState] = useState<string>("all"),
    [sorting, setSorting] = useState<Sorting | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [edit, setEdit] = useState<Alias | "new" | null>(null),
    [before, setBefore] = useState<ReadonlySet<string> | null>(null),
    [discard, setDiscard] = useState(false),
    [pause, setPause] = useState<Alias | null>(null),
    [remove, setRemove] = useState<Alias | null>(null),
    [removeError, setRemoveError] = useState(""),
    [busy, setBusy] = useState(false),
    [editService, setEditService] = useState<EditingService | null>(null),
    [removeService, setRemoveService] = useState<ServiceRow | null>(null);
  const dirty = useRef(false);
  const body = useRef<HTMLTableSectionElement>(null);
  const cleanup = useCleanup((message) => toast.error(message));
  const services = useMemo(() => workspace.data?.services ?? [], [workspace.data]);
  const aliases = resources.aliases;

  const rows = useMemo(
    () =>
      addressRows(
        mailbox.address,
        [...aliases].sort((a, b) => Number(b.enabled) - Number(a.enabled) || b.order - a.order),
        services,
        senders,
        resources.domains,
      ),
    [mailbox.address, aliases, services, senders, resources.domains],
  );
  const shown = useMemo(
    () => sortRows(filterRows(rows, query, state), sorting),
    [rows, query, state, sorting],
  );
  const current = rows.find((row) => row.id === selected);

  const create = () => {
    setBefore(new Set(aliases.map((alias) => alias.id)));
    setQuery("");
    setState("all");
    setEdit("new");
  };
  const wanted = searchParams.get("new") === "1";
  const createNow = useRef(create);
  useEffect(() => {
    createNow.current = create;
  });
  useEffect(() => {
    if (!wanted) return;
    void navigate("/webmail/aliases").then(() => createNow.current());
  }, [wanted, navigate]);

  useEffect(() => {
    if (!before) return;
    const fresh = aliases.find((alias) => !before.has(alias.id));
    if (!fresh) return;
    setBefore(null);
    setSelected(fresh.id);
    toast.success(fresh.address + " is ready", {
      action: { label: "Copy", onClick: () => copyAddress(fresh.address) },
    });
  }, [before, aliases]);

  const reload = async () => {
    await refresh();
    await workspace.refetch();
  };
  const close = () => {
    if (dirty.current) setDiscard(true);
    else setEdit(null);
  };
  const erase = async (alias: Alias) => {
    setBusy(true);
    setRemoveError("");
    try {
      await request(`aliases/${alias.id}`, "DELETE");
      await reload();
      setRemove(null);
      setSelected(null);
    } catch (failure) {
      setRemoveError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const add = (suggestion: ServiceSuggestion) =>
    void request("services", "POST", {
      name: suggestion.name,
      senderDomains: [suggestion.domain],
      aliasIds: suggestion.aliasIds,
      muted: false,
      order: services.length,
    })
      .then(reload)
      .then(() => toast.success(suggestion.name + " added"))
      .catch((failure: Error) => toast.error(failure.message));
  const dismiss = (suggestion: ServiceSuggestion) =>
    void request("services/dismiss", "POST", { domain: suggestion.domain })
      .then(reload)
      .catch((failure: Error) => toast.error(failure.message));

  const keys = (event: KeyboardEvent) => {
    const by = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    const at = shown.findIndex((row) => row.id === selected);
    const next = shown[at < 0 ? 0 : at + by];
    if (!next) return;
    event.preventDefault();
    setSelected(next.id);
    body.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(next.id)}"] button`)?.focus();
  };

  const chosen = aliases.filter((alias) => !alias.generated).length;
  const made = aliases.length - chosen;
  const suggestions = workspace.data?.suggestions ?? [];

  return (
    <section className="wm-page" aria-label="Addresses">
      <header className="wm-page-bar">
        <h1>Addresses</h1>
        <input
          type="search"
          aria-label="Find an address or a sender"
          placeholder="Find an address or a sender"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="wm-choices" role="group" aria-label="Show">
          {states.map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={state === value}
              onClick={() => setState(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="wm-page-space" />
        <Button
          onClick={() =>
            setEditService({
              name: "",
              domains: "",
              aliasIds: [],
              muted: false,
              order: services.length,
            })
          }
        >
          Add a sender…
        </Button>
        <Button onClick={create}>New address…</Button>
      </header>
      {data.filtering?.error ? (
        <div className="wm-notice" data-tone="bad" role="alert">
          <p>Your last change is not on the mail server yet. The old settings still work.</p>
          <Button
            onClick={() =>
              void request("rules/retry", "POST", {})
                .then(refresh)
                .catch((failure: Error) => toast.error(failure.message))
            }
          >
            Try again
          </Button>
        </div>
      ) : (
        data.filtering?.pending && (
          <p className="wm-notice" data-tone="plain" role="status">
            Updating how new mail is sorted…
          </p>
        )
      )}
      <div className="wm-split">
        <div className="wm-table-scroll">
          {workspace.isPending ? (
            <Loading what="Loading your addresses…" />
          ) : (
            <table className="wm-table wm-address-table">
              <thead>
                <tr>
                  {columns.map(([key, label]) => {
                    const on = sorting?.key === key;
                    return (
                      <th
                        key={key}
                        scope="col"
                        data-column={key}
                        aria-sort={on ? (sorting.down ? "descending" : "ascending") : undefined}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSorting(
                              !on
                                ? { key, down: key === "messages" || key === "last" }
                                : { key, down: !sorting.down },
                            )
                          }
                        >
                          {label}
                          {on &&
                            (sorting.down ? (
                              <CaretDownIcon size={14} />
                            ) : (
                              <CaretUpIcon size={14} />
                            ))}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody ref={body} onKeyDown={keys}>
                {shown.map((row) => (
                  <tr
                    key={row.kind + row.id}
                    data-row={row.id}
                    data-selected={row.id === selected || undefined}
                    data-quiet={row.state === "Paused" || undefined}
                    onClick={() => setSelected(row.id)}
                    onDoubleClick={() => copyAddress(row.address)}
                  >
                    <td data-column="address">
                      <button type="button" aria-pressed={row.id === selected}>
                        <span translate="no" data-second={row.kind === "service" || undefined}>
                          {row.address}
                        </span>
                        {row.note && <small>{row.note}</small>}
                      </button>
                    </td>
                    <td data-column="who" data-warn={row.stranger ? true : undefined}>
                      {row.who}
                    </td>
                    <td data-column="messages">{row.messages ?? ""}</td>
                    <td data-column="last">
                      {row.last
                        ? rowDate(row.last, mailbox.timezone).replace(/ \d\d:\d\d$/, "")
                        : ""}
                    </td>
                    <td data-column="state">{row.state}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!workspace.isPending && !shown.length && (
            <div className="wm-empty">
              <h2>Nothing matches</h2>
              <Button
                onClick={() => {
                  setQuery("");
                  setState("all");
                }}
              >
                Show all addresses
              </Button>
            </div>
          )}
          {workspace.error && (
            <Failure error={loadError(workspace.error)} retry={() => void workspace.refetch()} />
          )}
          {!aliases.length && !query && state === "all" && (
            <div className="wm-empty">
              <h2>Give each website its own address</h2>
              <p>
                If one of them sends junk or sells it, you pause that address and the junk stops.
                Everything else still arrives.
              </p>
              <Button primary onClick={create}>
                Make my first address
              </Button>
            </div>
          )}
          {suggestions.length > 0 && !query && state === "all" && (
            <section className="wm-suggestions">
              <h2>Also writing to you</h2>
              <ul>
                {suggestions.map((suggestion) => (
                  <li key={suggestion.domain}>
                    <span>
                      <strong>{suggestion.name}</strong>{" "}
                      <span className="wm-muted">
                        {suggestion.domain}, {suggestion.messageCount} messages
                      </span>
                    </span>
                    <Button aria-label={"Add " + suggestion.name} onClick={() => add(suggestion)}>
                      Add
                    </Button>
                    <Button onClick={() => dismiss(suggestion)}>Ignore</Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="wm-table-end">
            Names you chose: {chosen} of {capabilities.customAliases}. Made for you: {made}
            {mailbox.plan === "free" && ` of ${capabilities.generatedAliases}`}.{" "}
            {mailbox.plan === "free" && (
              <MailLink href="/webmail/settings/storage">More addresses with Plus</MailLink>
            )}
          </p>
        </div>
        {current && (
          <AddressDetail
            key={current.id}
            row={current}
            senders={senders}
            onClose={() => setSelected(null)}
            actions={{
              edit: (alias) => {
                setBefore(null);
                setEdit(alias);
              },
              pause: setPause,
              resume: (alias) =>
                void change(alias, true).catch((failure: Error) => toast.error(failure.message)),
              remove: (alias) => {
                setRemoveError("");
                setRemove(alias);
              },
              editService: (service) =>
                setEditService({
                  id: service.id,
                  name: service.name,
                  domains: service.senderDomains.join("\n"),
                  aliasIds: service.aliasIds,
                  muted: service.muted,
                  order: service.order,
                }),
              removeService: setRemoveService,
              cleanup: cleanup.preview,
              reload,
            }}
          />
        )}
      </div>
      <Modal open={!!edit} onClose={close} title={edit === "new" ? "New address" : "Edit address"}>
        {edit && (
          <ResourceForm
            key={edit === "new" ? "new" : edit.id}
            collection="aliases"
            value={edit === "new" ? undefined : edit}
            done={() => {
              dirty.current = false;
              setEdit(null);
            }}
            cancel={close}
            onDirty={(value) => {
              dirty.current = value;
            }}
          />
        )}
      </Modal>
      <Modal
        open={discard}
        onClose={() => setDiscard(false)}
        title="Leave without saving?"
        description="What you typed will be lost."
      >
        <div className="wm-modal-actions">
          <Button onClick={() => setDiscard(false)}>Keep editing</Button>
          <Button
            onClick={() => {
              dirty.current = false;
              setDiscard(false);
              setEdit(null);
            }}
          >
            Leave
          </Button>
        </div>
      </Modal>
      <PauseAddress alias={pause} onClose={() => setPause(null)} />
      <Modal
        open={!!remove}
        onClose={() => {
          if (!busy) setRemove(null);
        }}
        title={`Remove ${remove?.address ?? "this address"}?`}
        description={
          remove?.generated
            ? "Mail to it stops for good. Old mail stays."
            : "Mail to it stops. For 24 hours only you can take it back, then anyone can. Old mail stays."
        }
      >
        {removeError && (
          <p className="wm-field-error" role="alert">
            {removeError}
          </p>
        )}
        <div className="wm-modal-actions">
          <Button disabled={busy} onClick={() => setRemove(null)}>
            Cancel
          </Button>
          <Button danger busy={busy} onClick={() => remove && void erase(remove)}>
            Remove address
          </Button>
        </div>
      </Modal>
      <ServiceForm value={editService} onClose={() => setEditService(null)} onSaved={reload} />
      <Confirm
        title={"Remove " + (removeService?.name ?? "") + "?"}
        confirm="Remove"
        description="Its mail and addresses stay. We may suggest it again."
        open={!!removeService}
        onClose={() => setRemoveService(null)}
        action={async () => {
          await request("services/" + removeService!.id, "DELETE");
          setSelected(null);
          await reload();
        }}
      />
      <CleanupDialog state={cleanup} onDone={reload} />
    </section>
  );
}
