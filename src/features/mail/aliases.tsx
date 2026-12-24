import { useRef, useState } from "react";
import {
  CopyIcon,
  DotsThreeIcon,
  EnvelopeIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  TagIcon,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { copyText } from "@/lib/copy-text";
import { WorkspaceLink } from "@/shell/app-link";
import type { Alias } from "@/lib/mail/types";
import { aliasSendingSentence } from "@/lib/domain-copy";
import { useMail } from "@/features/mailbox/context";
import { aliasSummary, sendersOf } from "@/lib/mail/alias-senders";
import { useAliasSenders } from "./alias-watch";
import { closingText } from "./closing-time";
import { ResourceForm } from "./alias-shared";
import { Button, Dropdown, Empty, IconButton, MailLink, Modal } from "@/ui/controls";

export function AliasesPanel({ embedded = false }: { embedded?: boolean }) {
  const { data, request, refresh } = useMail();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [edit, setEdit] = useState<Alias | "new" | null>(null);
  const [pause, setPause] = useState<Alias | null>(null);
  const [remove, setRemove] = useState<Alias | null>(null);
  const [removeError, setRemoveError] = useState("");
  const [discard, setDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [before, setBefore] = useState<ReadonlySet<string> | null>(null);
  const dirty = useRef(false);
  const aliases = data.resources.aliases;
  const senders = useAliasSenders();
  const fresh = before ? aliases.find((a) => !before.has(a.id)) : undefined;
  const rows = aliases
    .filter(
      (a) =>
        `${a.address} ${a.description}`.toLowerCase().includes(query.toLowerCase()) &&
        (status === "all" || a.enabled === (status === "active")),
    )
    .sort((a, b) => b.order - a.order);
  const paused = aliases.filter((a) => !a.enabled).length;
  const chosen = aliases.filter((a) => !a.generated).length;
  const made = aliases.length - chosen;
  const servicesUsing = (id: string) =>
    data.resources.services
      .filter((s) => s.aliasIds.includes(id))
      .map((s) => s.name)
      .join(", ");
  const create = () => {
    setBefore(new Set(aliases.map((a) => a.id)));
    setQuery("");
    setStatus("all");
    setEdit("new");
  };
  const copy = async (value: string) => {
    try {
      await copyText(value);
      toast.success("Address copied");
    } catch {
      toast.error("We could not copy it. Select the address and copy it yourself.");
    }
  };
  const close = () => {
    if (dirty.current) setDiscard(true);
    else setEdit(null);
  };
  const update = async (alias: Alias) => {
    setBusy(true);
    try {
      await request(`aliases/${alias.id}`, "PATCH", {
        ...alias,
        enabled: !alias.enabled,
        closesAt: null,
      });
      await refresh();
      setPause(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const erase = async (alias: Alias) => {
    setBusy(true);
    setRemoveError("");
    try {
      await request(`aliases/${alias.id}`, "DELETE");
      await refresh();
      setRemove(null);
    } catch (e) {
      setRemoveError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const Heading = embedded ? "h2" : "h1";
  return (
    <section className={`wm-aliases ${embedded ? "wm-resource-embedded" : "wm-resource-page"}`}>
      <div className="wm-page-heading">
        <div>
          <Heading>Aliases</Heading>
          <p className="wm-muted">Extra addresses. Everything arrives in one inbox.</p>
        </div>
        <Button primary onClick={create}>
          <PlusIcon size={16} />
          New address
        </Button>
      </div>
      {!embedded && (
        <div className="wm-alias-primary">
          <span className="wm-muted">Main address</span>
          <code translate="no">{data.mailbox.address}</code>
          <IconButton label="Copy main address" onClick={() => void copy(data.mailbox.address)}>
            <CopyIcon size={17} />
          </IconButton>
        </div>
      )}
      <div className="wm-alias-allowance">
        <span>
          Names you chose{" "}
          <strong>
            {chosen} of {data.capabilities.customAliases}
          </strong>
        </span>
        <span>
          Made for you{" "}
          <strong>
            {made}
            {data.mailbox.plan === "free" && ` of ${data.capabilities.generatedAliases}`}
          </strong>
        </span>
        <small>{aliasSendingSentence}</small>
        {data.mailbox.plan === "free" && (
          <WorkspaceLink href="/dashboard/billing" className="wm-alias-plus">
            Get Plus for more addresses
          </WorkspaceLink>
        )}
      </div>
      {aliases.length > 0 && (
        <div className="wm-alias-filters">
          <label>
            <MagnifyingGlassIcon size={17} />
            <input
              aria-label="Search aliases"
              placeholder="Find an address or note"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div role="group" aria-label="Show">
            {[
              ["all", "All"],
              ["active", "Active"],
              ["paused", paused ? `Paused (${paused})` : "Paused"],
            ].map(([value = "", label]) => (
              <button
                type="button"
                key={value}
                aria-pressed={status === value}
                onClick={() => setStatus(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {!rows.length ? (
        <Empty
          title={aliases.length ? "No matching addresses" : "No extra addresses yet"}
          description={
            aliases.length
              ? "Try another word, or show all addresses."
              : "Give each shop or website its own address. You can turn it off later."
          }
        >
          {aliases.length ? (
            <Button
              onClick={() => {
                setQuery("");
                setStatus("all");
              }}
            >
              Show all
            </Button>
          ) : (
            <Button primary onClick={create}>
              Make my first address
            </Button>
          )}
        </Empty>
      ) : (
        <div className="wm-alias-list">
          {rows.map((alias) => (
            <div
              className="wm-alias-row"
              key={alias.id}
              data-paused={!alias.enabled}
              data-fresh={fresh?.id === alias.id}
            >
              <span className="wm-alias-mark">
                <TagIcon size={20} />
              </span>
              <div className="wm-alias-details">
                <code translate="no">{alias.address}</code>
                <p>
                  {alias.description || (alias.generated ? "Made for you" : "A name you chose")}
                </p>
                {senders && (
                  <p className="wm-alias-who">{aliasSummary(sendersOf(senders, alias.address))}</p>
                )}
                {alias.closesAt && <p className="wm-alias-closes">{closingText(alias)}</p>}
              </div>
              <span className={`wm-badge ${alias.enabled ? "enabled" : "paused"}`}>
                {alias.enabled ? "Active" : "Paused, mail is refused"}
              </span>
              <div className="wm-alias-actions">
                <Button
                  aria-label={`Copy ${alias.address}`}
                  onClick={() => void copy(alias.address)}
                >
                  <CopyIcon size={16} aria-hidden />
                  Copy
                </Button>
                <MailLink
                  className="wm-button"
                  href={`/webmail/aliases/${alias.id}`}
                  aria-label={`Mail for ${alias.address}`}
                >
                  <EnvelopeIcon size={16} aria-hidden />
                  Mail
                </MailLink>
                <Dropdown
                  label={`More for ${alias.address}`}
                  items={[
                    {
                      label: "Edit note and time",
                      action: () => {
                        setBefore(null);
                        setEdit(alias);
                      },
                    },
                    {
                      label: alias.enabled ? "Stop mail for now" : "Receive mail again",
                      action: () => {
                        if (alias.enabled) setPause(alias);
                        else void update(alias);
                      },
                    },
                    {
                      label: "Remove address",
                      danger: true,
                      action: () => {
                        setRemoveError("");
                        setRemove(alias);
                      },
                    },
                  ]}
                >
                  <DotsThreeIcon size={21} />
                </Dropdown>
              </div>
              {fresh?.id === alias.id && (
                <p className="wm-alias-new" role="status">
                  Your new address is ready. Press Copy to use it.
                </p>
              )}
            </div>
          ))}
        </div>
      )}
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
      <Modal
        open={!!pause}
        onClose={() => {
          if (!busy) setPause(null);
        }}
        title={`Stop mail to ${pause?.address ?? "this address"}?`}
        description="New mail will be sent back to the sender. Old mail stays."
      >
        {pause && (
          <>
            {servicesUsing(pause.id) && (
              <p className="wm-muted">These services use it: {servicesUsing(pause.id)}.</p>
            )}
            <div className="wm-modal-actions">
              <Button disabled={busy} onClick={() => setPause(null)}>
                Cancel
              </Button>
              <Button primary busy={busy} onClick={() => void update(pause)}>
                Stop mail
              </Button>
            </div>
          </>
        )}
      </Modal>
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
        {remove && (
          <>
            {removeError && (
              <p className="wm-field-error" role="alert">
                {removeError}
              </p>
            )}
            <div className="wm-modal-actions">
              <Button disabled={busy} onClick={() => setRemove(null)}>
                Cancel
              </Button>
              <Button danger busy={busy} onClick={() => void erase(remove)}>
                Remove address
              </Button>
            </div>
          </>
        )}
      </Modal>
    </section>
  );
}
