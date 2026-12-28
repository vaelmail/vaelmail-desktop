import { useState } from "react";
import { DotsThreeIcon, XIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useMail } from "@/features/mailbox/context";
import { closingText } from "@/features/mail/closing-time";
import { count } from "@/features/mail/mail-text";
import { sendersOf } from "@/lib/mail/alias-senders";
import { mailDate } from "@/lib/mail/date";
import type { Alias, AliasSenders } from "@/lib/mail/types";
import { MailLink as Link } from "@/ui/controls";
import { Button, Dropdown, IconButton } from "@/ui/controls";
import { copyAddress } from "@/shell/commands";
import type { AddressRow, ServiceRow } from "./rows";
import type { useCleanup } from "./service-dialogs";

export type DetailActions = {
  edit: (alias: Alias) => void;
  pause: (alias: Alias) => void;
  resume: (alias: Alias) => void;
  remove: (alias: Alias) => void;
  editService: (service: ServiceRow) => void;
  removeService: (service: ServiceRow) => void;
  cleanup: ReturnType<typeof useCleanup>["preview"];
  reload: () => Promise<unknown>;
};

function Sender({ service, actions }: { service: ServiceRow; actions: DetailActions }) {
  const { data, request } = useMail();
  const mute = () =>
    void request("services/" + service.id, "PATCH", { muted: !service.muted })
      .then(actions.reload)
      .catch((error: Error) => toast.error(error.message));
  return (
    <li className="wm-sender-line">
      <div>
        <strong>{service.name}</strong>
        <p className="wm-muted">
          {service.senderDomains.join(", ")}. {count(service.messageCount, "message")}
          {service.latestActivity &&
            `, the last one on ${mailDate(service.latestActivity, "d MMMM", data.mailbox.timezone)}`}
          .{service.muted && " Muted: new mail goes to Archive, already read, with no alert."}
        </p>
      </div>
      <Link className="wm-button" href={"/webmail/all?service=" + service.id}>
        See mail
      </Link>
      <Dropdown
        label={"More for " + service.name}
        items={[
          { label: service.muted ? "Unmute" : "Mute", action: mute },
          { label: "Edit…", action: () => actions.editService(service) },
          "-",
          {
            label: "Archive their old mail…",
            action: () => void actions.cleanup(service.id, "archive"),
          },
          {
            label: "Trash their old mail…",
            action: () => void actions.cleanup(service.id, "trash"),
          },
          "-",
          {
            label: "Remove from this list…",
            action: () => actions.removeService(service),
          },
        ]}
      >
        <DotsThreeIcon size={16} />
      </Dropdown>
    </li>
  );
}

function OwnAddress({ service, actions }: { service: ServiceRow; actions: DetailActions }) {
  const { request } = useMail();
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="wm-form"
      onSubmit={(event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        void request<Alias>("services/" + service.id + "/addresses", "POST", {
          handle: handle.trim().toLowerCase().replace(/@.*$/, ""),
        })
          .then(async () => {
            setHandle("");
            await actions.reload();
            toast.success(`${service.name} has its own address`);
          })
          .catch((failure: Error) => setError(failure.message))
          .finally(() => setBusy(false));
      }}
    >
      <label>
        Give {service.name} its own address
        <span className="wm-inline-field">
          <input
            value={handle}
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Leave empty and we pick one"
            onChange={(event) => setHandle(event.target.value)}
          />
          <Button busy={busy} type="submit">
            Make address
          </Button>
        </span>
      </label>
      {error && (
        <p className="wm-field-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function AddressDetail({
  row,
  senders,
  actions,
  onClose,
}: {
  row: AddressRow;
  senders: AliasSenders[] | undefined;
  actions: DetailActions;
  onClose: () => void;
}) {
  const { data } = useMail();
  const { alias } = row;
  const known = alias ? (sendersOf(senders, alias.address)?.senders ?? []) : [];
  const service = row.services[0];

  return (
    <aside className="wm-detail" aria-label={row.kind === "service" ? row.who : row.address}>
      <header>
        <h2 translate="no">{row.kind === "service" ? row.who : row.address}</h2>
        <IconButton label="Close" onClick={onClose}>
          <XIcon size={16} />
        </IconButton>
      </header>
      {row.kind === "main" && (
        <>
          <p className="wm-muted">
            Your main address. It cannot be paused, so give websites one of the others.
          </p>
          <div className="wm-row">
            <Button onClick={() => copyAddress(row.address)}>Copy</Button>
            <Link
              className="wm-button"
              href="/webmail/settings/mail?control=setting-sending-identities"
            >
              Name and signature
            </Link>
          </div>
        </>
      )}
      {row.kind === "domain" && (
        <>
          <p className="wm-muted">
            {row.state === "On"
              ? "An address at your own domain. Mail to it arrives in your inbox. You cannot send from it."
              : "Mail is stopped until the records of your domain are right."}
          </p>
          <div className="wm-row">
            <Button onClick={() => copyAddress(row.address)}>Copy</Button>
            <Link className="wm-button" href="/webmail/settings/addresses">
              Domain settings
            </Link>
          </div>
        </>
      )}
      {alias && (
        <>
          <p className="wm-muted">
            {[
              row.note,
              alias.enabled
                ? alias.closesAt
                  ? closingText(alias)
                  : "Mail to it arrives in your inbox."
                : "Paused. Mail to it goes back to the sender.",
            ]
              .filter((line) => !!line)
              .map((line) => (line ?? "").replace(/\.$/, "") + ".")
              .join(" ")}
          </p>
          <div className="wm-row">
            <Button onClick={() => copyAddress(alias.address)}>Copy</Button>
            <Link className="wm-button" href={`/webmail/aliases/${alias.id}`}>
              See mail
            </Link>
            {alias.enabled ? (
              <Button onClick={() => actions.pause(alias)}>Pause…</Button>
            ) : (
              <Button onClick={() => actions.resume(alias)}>Turn on again</Button>
            )}
            <Dropdown
              label={"More for " + alias.address}
              items={[
                { label: "Edit note and time…", action: () => actions.edit(alias) },
                { label: "Remove address…", danger: true, action: () => actions.remove(alias) },
              ]}
            >
              <DotsThreeIcon size={16} />
            </Dropdown>
          </div>
          <section>
            <h3>Who writes here</h3>
            {known.length > 1 && (
              <p className="wm-notice">
                {known[0]?.domain} was first. If you gave this address only to them, somebody passed
                it on.
              </p>
            )}
            {known.length > 0 ? (
              <ul className="wm-plain-list">
                {known.map((sender) => (
                  <li key={sender.domain}>
                    <span>{sender.domain}</span>
                    <span className="wm-muted">
                      since {mailDate(sender.since, "d MMM yyyy", data.mailbox.timezone)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="wm-muted">
                {row.who === "People"
                  ? "Only personal mail so far, from services like Gmail."
                  : row.services.length
                    ? "No mail from anybody else."
                    : "Nobody has written here yet."}
              </p>
            )}
          </section>
        </>
      )}
      {row.services.length > 0 && (
        <section>
          {alias && <h3>Senders you named</h3>}
          <ul>
            {row.services.map((entry) => (
              <Sender key={entry.id} service={entry} actions={actions} />
            ))}
          </ul>
        </section>
      )}
      {row.kind === "service" && service && (
        <section>
          <p className="wm-muted">They write to your main address, {row.address}.</p>
          <OwnAddress service={service} actions={actions} />
        </section>
      )}
    </aside>
  );
}
