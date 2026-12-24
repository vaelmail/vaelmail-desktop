import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CopyIcon, PlusIcon } from "@phosphor-icons/react";
import { copyText } from "@/lib/copy-text";
import { api, remainingTime } from "@/lib/mail/client";
import { mailDate } from "@/lib/mail/date";
import type {
  ActionResult,
  Alias,
  Service,
  ServicesWorkspace,
  ServiceSuggestion,
} from "@/lib/mail/types";
import { aliasSummary, sendersOf } from "@/lib/mail/alias-senders";
import { useAliasSenders } from "./alias-watch";
import { useMail } from "@/features/mailbox/context";
import {
  Button,
  Confirm,
  Empty,
  Failure,
  IconButton,
  MailLink,
  Modal,
  Skeleton,
} from "@/ui/controls";
import { SenderIcon } from "./sender-icon";

export const cleanDomains = (text: string) => [
  ...new Set(
    text
      .toLowerCase()
      .split(/[\s,;]+/)
      .map((part) => part.replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0] ?? "")
      .map((part) => part.slice(part.lastIndexOf("@") + 1).replace(/^www\.|[.>)]+$/g, ""))
      .filter(Boolean),
  ),
];
const plural = (count: number, word: string) => count + " " + word + (count === 1 ? "" : "s");
type Editing = Partial<Service> & { domains: string };

export function ServicesPanel() {
  const { data, request, refresh } = useMail();
  const q = useQuery({
    queryKey: ["services", data.mailbox.id, data.mailbox.generation],
    queryFn: ({ signal }) =>
      api<ServicesWorkspace>("services/workspace", "GET", undefined, undefined, signal),
  });
  const [edit, setEdit] = useState<Editing | null>(null),
    [detail, setDetail] = useState<string | null>(null),
    [busy, setBusy] = useState<string | null>(null),
    [query, setQuery] = useState(""),
    [error, setError] = useState<string | null>(null);
  const [cleanup, setCleanup] = useState<{
    id: string;
    type: "archive" | "trash";
    count: number;
    domains: string[];
  } | null>(null);
  const [pause, setPause] = useState<Alias | null>(null),
    [address, setAddress] = useState("");
  const senders = useAliasSenders(!!detail);
  const services = q.data?.services || [],
    current = services.find((s) => s.id === detail);
  const run = async (name: string, work: () => Promise<unknown>) => {
    setBusy(name);
    setError(null);
    try {
      await work();
      await refresh();
      await q.refetch();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const copy = async (value: string) => {
    try {
      await copyText(value);
      toast.success("Address copied");
    } catch {
      toast.error("We could not copy it. Select the address and copy it yourself.");
    }
  };
  const blank = (): Editing => ({
    name: "",
    domains: "",
    aliasIds: [],
    muted: false,
    order: services.length,
  });
  const open = (value: Editing) => {
    setError(null);
    setEdit(value);
  };
  const announce = async (domain: string) => {
    const added = (await q.refetch()).data?.services.find((s) => s.senderDomains.includes(domain));
    if (!added) return;
    setQuery("");
    toast.success(added.name + " added", {
      action: {
        label: "Undo",
        onClick: () => void run("undo", () => request("services/" + added.id, "DELETE")),
      },
    });
    setTimeout(() => {
      const row = document.querySelector<HTMLElement>(`[data-service="${added.id}"]`);
      row?.scrollIntoView({ block: "nearest" });
      row?.focus();
    }, 50);
  };
  const add = (s: ServiceSuggestion) =>
    void run("add " + s.domain, async () => {
      await request("services", "POST", {
        name: s.name,
        senderDomains: [s.domain],
        aliasIds: s.aliasIds,
        muted: false,
        order: services.length,
      });
      await announce(s.domain);
    });
  const preview = (s: Service, type: "archive" | "trash") =>
    void run(type, async () => {
      const p = await request<{ count: number; domains: string[] }>(
        "services/" + s.id + "/cleanup?type=" + type,
      );
      setCleanup({ id: s.id, type, ...p });
    });
  const save = (value: Editing) =>
    void run("save", async () => {
      const { domains, ...service } = value;
      const senderDomains = cleanDomains(domains);
      await request("services" + (value.id ? "/" + value.id : ""), value.id ? "PATCH" : "POST", {
        ...service,
        senderDomains,
      });
      setEdit(null);
      if (!value.id) await announce(senderDomains[0] ?? "");
    });
  const dialogOpen = !!(edit || current || pause || cleanup);
  const shown = services.filter((s) =>
    (s.name + " " + s.senderDomains.join(" ")).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const alert = error && (
    <p role="alert" className="wm-error">
      {error}
    </p>
  );
  if (q.isPending) return <Skeleton />;
  if (q.error) return <Failure error={q.error} retry={() => void q.refetch()} />;
  return (
    <section className="wm-resource-page wm-services" aria-label="Services">
      <div className="wm-page-heading">
        <div>
          <h1>Services</h1>
          <p className="wm-muted">
            A service is a shop, bank or website that emails you. Keep its mail together, mute it,
            or give it its own address.
          </p>
        </div>
        <Button primary onClick={() => open(blank())}>
          <PlusIcon size={16} />
          Add service
        </Button>
      </div>
      {!dialogOpen && alert}
      {data.filtering?.error ? (
        <p role="alert" className="wm-error">
          Your last change could not be saved to the mail server. The old settings still work.{" "}
          <Button
            busy={busy === "retry"}
            onClick={() => void run("retry", () => request("rules/retry", "POST"))}
          >
            Try again
          </Button>
        </p>
      ) : data.filtering?.pending ? (
        <p role="status" className="wm-muted">
          Updating how new mail is sorted…
        </p>
      ) : null}
      {services.length > 8 && (
        <input
          className="app-service-filter"
          aria-label="Search services"
          placeholder="Find a service"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      {services.length ? (
        <div className="wm-service-list">
          {shown.map((s) => (
            <button
              type="button"
              className="wm-service-entry"
              key={s.id}
              data-service={s.id}
              onClick={() => {
                setDetail(s.id);
                setAddress("");
                setError(null);
              }}
            >
              <SenderIcon
                sender={{ name: s.name, email: "sender@" + s.senderDomains[0] }}
                serviceId={s.id}
              />
              <span>
                <strong>{s.name}</strong>
                <small>
                  {plural(s.messageCount, "message")}
                  {s.aliasIds.length > 0 &&
                    ", " +
                      s.aliasIds.length +
                      (s.aliasIds.length === 1 ? " address" : " addresses")}
                </small>
              </span>
              <span className="wm-service-activity">
                {s.muted && <small>Muted</small>}
                <time>
                  {s.latestActivity
                    ? mailDate(s.latestActivity, "MMM d, HH:mm", data.mailbox.timezone)
                    : "No mail yet"}
                </time>
              </span>
            </button>
          ))}
          {!shown.length && (
            <p className="wm-muted" role="status">
              No service is called that.
            </p>
          )}
        </div>
      ) : q.data.suggestions.length ? (
        <p className="wm-muted">No services yet. Pick one below to start.</p>
      ) : (
        <Empty title="No services yet" description="Add the shops and websites you care about.">
          <Button onClick={() => open(blank())}>Add my first service</Button>
        </Empty>
      )}
      {q.data.suggestions.length > 0 && (
        <div className="wm-service-suggestions">
          <h2>Found in your mail</h2>
          {q.data.suggestions.map((s) => (
            <div className="wm-service-entry" key={s.domain}>
              <SenderIcon sender={{ name: s.name, email: "sender@" + s.domain }} />
              <span>
                <strong>{s.name}</strong>
                <small>
                  {s.domain}, {plural(s.messageCount, "message")}
                </small>
              </span>
              <Button
                primary
                aria-label={"Add " + s.name}
                busy={busy === "add " + s.domain}
                disabled={!!busy}
                onClick={() => add(s)}
              >
                Add
              </Button>
              <Button
                disabled={!!busy}
                onClick={() =>
                  void run("dismiss " + s.domain, () =>
                    request("services/dismiss", "POST", { domain: s.domain }),
                  )
                }
              >
                Not a service
              </Button>
            </div>
          ))}
        </div>
      )}
      <Modal
        open={!!edit}
        onClose={() => {
          setEdit(null);
          setError(null);
        }}
        title={edit?.id ? "Edit service" : "Add a service"}
      >
        {edit && (
          <form
            className="wm-form app-service-form"
            onSubmit={(e) => {
              e.preventDefault();
              save(edit);
            }}
          >
            <label>
              Name
              <input
                required
                maxLength={80}
                value={edit.name || ""}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </label>
            <label>
              Their email ends in (for example netflix.com)
              <textarea
                required
                autoCapitalize="none"
                spellCheck={false}
                value={edit.domains}
                onChange={(e) => setEdit({ ...edit, domains: e.target.value })}
              />
            </label>
            <p className="wm-muted">
              Type only the part after the @. Only mail ending in exactly this is included.
            </p>
            <fieldset>
              <legend>Addresses you gave them</legend>
              {data.resources.aliases.length ? (
                data.resources.aliases.map((a) => (
                  <label key={a.id} className="wm-row">
                    <input
                      type="checkbox"
                      checked={edit.aliasIds?.includes(a.id) || false}
                      onChange={(e) =>
                        setEdit({
                          ...edit,
                          aliasIds: e.target.checked
                            ? [...(edit.aliasIds || []), a.id]
                            : edit.aliasIds?.filter((id) => id !== a.id),
                        })
                      }
                    />
                    {a.address}
                  </label>
                ))
              ) : (
                <p>You can make one after you add the service.</p>
              )}
            </fieldset>
            {alert}
            <div className="wm-modal-actions">
              <Button
                onClick={() => {
                  setEdit(null);
                  setError(null);
                }}
              >
                Cancel
              </Button>
              <Button primary busy={busy === "save"} type="submit">
                {edit.id ? "Save" : "Add service"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!current}
        onClose={() => {
          setDetail(null);
          setError(null);
        }}
        title={current?.name || "Service"}
        description={current ? "Mail ending in " + current.senderDomains.join(", ") : undefined}
      >
        {current && (
          <div className="wm-service-detail app-service-detail">
            {!pause && !cleanup && alert}
            <div className="wm-row">
              <MailLink
                className="wm-button primary"
                href={"/webmail/all?service=" + current.id}
                onClick={() => setDetail(null)}
              >
                See mail
              </MailLink>
              <Button
                busy={busy === "mute"}
                disabled={!!busy}
                onClick={() =>
                  void run("mute", () =>
                    request("services/" + current.id, "PATCH", {
                      muted: !current.muted,
                    }),
                  )
                }
              >
                {current.muted ? "Unmute" : "Mute"}
              </Button>
              <Button
                onClick={() => {
                  open({
                    id: current.id,
                    name: current.name,
                    domains: current.senderDomains.join("\n"),
                    aliasIds: current.aliasIds,
                    muted: current.muted,
                    order: current.order,
                  });
                  setDetail(null);
                }}
              >
                Edit
              </Button>
            </div>
            <p className="wm-muted">
              {current.muted
                ? "Muted. New mail from them goes straight to Archive, already read, with no alert."
                : "Mute sends new mail from them straight to Archive, already read, with no alert."}
            </p>
            <h3>Addresses you gave them</h3>
            {current.aliasIds.map((id) => {
              const a = data.resources.aliases.find((a) => a.id === id);
              return (
                a && (
                  <div className="wm-service-alias" key={id}>
                    <span>
                      <strong>{a.address}</strong>
                      <small>{a.enabled ? "Receiving" : "Stopped"}</small>
                      {senders && <small>{aliasSummary(sendersOf(senders, a.address))}</small>}
                    </span>
                    <IconButton label={"Copy " + a.address} onClick={() => void copy(a.address)}>
                      <CopyIcon size={17} />
                    </IconButton>
                    <Button
                      busy={busy === "resume " + id}
                      disabled={!!busy}
                      onClick={() =>
                        a.enabled
                          ? setPause(a)
                          : void run("resume " + id, () =>
                              request("aliases/" + a.id, "PATCH", {
                                enabled: true,
                              }),
                            )
                      }
                    >
                      {a.enabled ? "Stop mail" : "Receive again"}
                    </Button>
                    <Button
                      busy={busy === "unlink " + id}
                      disabled={!!busy}
                      onClick={() =>
                        void run("unlink " + id, () =>
                          request("services/" + current.id, "PATCH", {
                            aliasIds: current.aliasIds.filter((alias) => alias !== id),
                          }),
                        )
                      }
                    >
                      Unlink address
                    </Button>
                  </div>
                )
              );
            })}
            {!current.aliasIds.length && (
              <p className="wm-muted">
                None yet. Their mail can also arrive at {data.mailbox.address}.
              </p>
            )}
            <form
              className="wm-form app-service-form"
              onSubmit={(e) => {
                e.preventDefault();
                void run("address", async () => {
                  await request<Alias>("services/" + current.id + "/addresses", "POST", {
                    handle: address.trim().toLowerCase().replace(/@.*$/, ""),
                  });
                  setAddress("");
                  toast.success("Address made");
                });
              }}
            >
              <label>
                New address (optional)
                <input
                  value={address}
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Leave empty and we pick one"
                  onChange={(e) => setAddress(e.target.value)}
                />
              </label>
              <Button busy={busy === "address"} disabled={!!busy} type="submit">
                Make address
              </Button>
            </form>
            <details>
              <summary>More</summary>
              <div className="wm-row">
                <Button
                  busy={busy === "archive"}
                  disabled={!!busy}
                  onClick={() => preview(current, "archive")}
                >
                  Archive their old mail
                </Button>
                <Button
                  danger
                  busy={busy === "trash"}
                  disabled={!!busy}
                  onClick={() => preview(current, "trash")}
                >
                  Trash their old mail
                </Button>
                <Confirm
                  title={"Remove " + current.name + "?"}
                  confirm="Remove service"
                  description="Its mail and addresses stay. We may suggest it again."
                  trigger={(openConfirm) => <Button onClick={openConfirm}>Remove service</Button>}
                  action={async () => {
                    await request("services/" + current.id, "DELETE");
                    setDetail(null);
                    await refresh();
                    await q.refetch();
                  }}
                />
              </div>
            </details>
          </div>
        )}
      </Modal>
      <Modal
        open={!!pause}
        onClose={() => {
          setPause(null);
          setError(null);
        }}
        title={"Stop mail to " + (pause?.address ?? "this address") + "?"}
        description={
          pause
            ? "New mail will be sent back to the sender. Old mail stays. These services use it: " +
              (services
                .filter((s) => s.aliasIds.includes(pause.id))
                .map((s) => s.name)
                .join(", ") || "none") +
              "."
            : undefined
        }
      >
        {pause && alert}
        <div className="wm-modal-actions">
          <Button
            onClick={() => {
              setPause(null);
              setError(null);
            }}
          >
            Cancel
          </Button>
          <Button
            busy={busy === "pause"}
            primary
            onClick={() =>
              void run("pause", async () => {
                await request("aliases/" + pause!.id, "PATCH", {
                  enabled: false,
                });
                setPause(null);
              })
            }
          >
            Stop mail
          </Button>
        </div>
      </Modal>
      <Modal
        open={!!cleanup}
        onClose={() => {
          setCleanup(null);
          setError(null);
        }}
        title={
          "Move " +
          plural(cleanup?.count ?? 0, "message") +
          " to " +
          (cleanup?.type === "trash" ? "Trash" : "Archive") +
          "?"
        }
        description={
          cleanup
            ? "Mail ending in " +
              cleanup.domains.join(", ") +
              ". Mail in Spam and Trash is not counted." +
              (cleanup.type === "archive"
                ? " Mail already in Archive is not counted."
                : " Mail in Archive is counted too.")
            : undefined
        }
      >
        {cleanup && error && (
          <>
            {alert}
            <Button
              onClick={() =>
                preview(
                  services.find((s) => s.id === cleanup.id)!,
                  cleanup.type,
                )
              }
            >
              Count again
            </Button>
          </>
        )}
        <div className="wm-modal-actions">
          <Button
            onClick={() => {
              setCleanup(null);
              setError(null);
            }}
          >
            Cancel
          </Button>
          <Button
            primary={cleanup?.type !== "trash"}
            danger={cleanup?.type === "trash"}
            busy={busy === "cleanup"}
            disabled={!cleanup?.count}
            onClick={() =>
              void run("cleanup", async () => {
                const result = await request<ActionResult>(
                  "services/" + cleanup!.id + "/cleanup",
                  "POST",
                  {
                    type: cleanup!.type,
                    count: cleanup!.count,
                    domains: cleanup!.domains,
                  },
                );
                setCleanup(null);
                toast.success(
                  plural(result.count, "message") + " moved",
                  result.undoId
                    ? {
                        duration: remainingTime(result.expiresAt!),
                        action: {
                          label: "Undo",
                          onClick: () =>
                            void run("undo", () => request("undo/" + result.undoId, "POST", {})),
                        },
                      }
                    : {},
                );
              })
            }
          >
            Move {plural(cleanup?.count ?? 0, "message")}
          </Button>
        </div>
      </Modal>
    </section>
  );
}
