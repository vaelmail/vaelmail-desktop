import { useState } from "react";
import { copyText } from "@/lib/copy-text";
import { openHref } from "@/shell/store";
import { toast } from "sonner";
import type { Domain } from "@/lib/mail/types";
import { useMail } from "@/features/mailbox/context";
import { Button, Confirm, Empty, Modal } from "@/ui/controls";
import { useWindowCloseGuard } from "@/shell/close-guard";
import { saveOpenDrafts } from "@/lib/workspace-navigation";

export function ProductionDomains({ embedded = false }: { embedded?: boolean }) {
  const { data, request, refresh } = useMail();
  const [adding, setAdding] = useState(false),
    [name, setName] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const Heading = embedded ? "h2" : "h1";
  const allowed = data.capabilities.domains > 0;
  return (
    <section className={embedded ? "wm-resource-embedded" : "wm-resource-page"}>
      <div className="wm-page-heading">
        <div>
          <Heading>Your domains</Heading>
          <p className="wm-muted">
            Receive mail at your own domain in this inbox. Plus includes 3 domains with 25 addresses
            each.
          </p>
        </div>
        <Button
          primary
          disabled={!allowed || data.resources.domains.length >= 3}
          onClick={() => {
            setName("");
            setError("");
            setAdding(true);
          }}
        >
          Add domain
        </Button>
      </div>
      {!allowed && (
        <div className="app-domain-plus">
          <span>
            <strong>Your own domain needs Plus.</strong> Receive mail at your own domain. You cannot
            send from it.
          </span>
          <Button
            primary
            onClick={() => {
              void saveOpenDrafts()
                .then(() => openHref("/dashboard/billing"))
                .catch((error) =>
                  toast.error(
                    error instanceof Error ? error.message : "Save your draft before you continue.",
                  ),
                );
            }}
          >
            Get Plus, €5 a month
          </Button>
        </div>
      )}
      <ol className="da-domain-steps app-domain-steps" aria-label="How to set up a domain">
        <li>Add your domain</li>
        <li>Copy the records to your domain company</li>
        <li>Press Check records</li>
        <li>Add addresses</li>
      </ol>
      <p className="wm-muted">
        Changes can take a few hours. We check again every day. Mail for your domain arrives here.
        You cannot send from it. If a record goes missing, mail stops until you put it back. If the
        check itself fails, mail keeps arriving for up to 48 hours.
      </p>
      {data.resources.domains.length === 0 && (
        <Empty
          title="No domains yet"
          description="A domain you own can receive mail here, like hello@example.com."
        >
          {allowed && (
            <Button
              primary
              onClick={() => {
                setName("");
                setError("");
                setAdding(true);
              }}
            >
              Add my domain
            </Button>
          )}
        </Empty>
      )}
      <div className="wm-domain-list">
        {data.resources.domains.map((domain) => (
          <DomainDetails key={domain.id} domain={domain} allowed={allowed} />
        ))}
      </div>
      <Modal
        open={adding}
        onClose={() => {
          if (!busy) setAdding(false);
        }}
        title="Add your domain"
      >
        <form
          className="wm-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            try {
              await request("domains", "POST", {
                name: name.trim().toLowerCase(),
                order: data.resources.domains.length,
              });
              await refresh();
              setAdding(false);
              toast.success("Domain added. Now copy the records below.");
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Domain name
            <input
              autoFocus
              required
              maxLength={253}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="example.com"
              disabled={busy}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          {error && (
            <p className="wm-field-error" role="alert">
              {error}
            </p>
          )}
          <div className="wm-modal-actions">
            <Button disabled={busy} onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="submit" primary busy={busy}>
              Add domain
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

function DomainDetails({ domain, allowed }: { domain: Domain; allowed: boolean }) {
  const { request, refresh } = useMail();
  const [local, setLocal] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const recipients = domain.recipients ?? [];
  useWindowCloseGuard(() => {
    if (busy || local) throw new Error("Add the address or clear the box before closing Domains.");
  });
  const status =
    domain.verificationState === "warning"
      ? domain.verified
        ? "We could not check the records. Mail still arrives for now."
        : "We could not check the records. Mail is stopped."
      : domain.verified
        ? "Ready. Mail arrives."
        : domain.verificationState === "disabled"
          ? "The records are missing. Mail is stopped."
          : "Waiting for your records.";
  const check = async () => {
    setBusy(true);
    setError("");
    try {
      await request("domains/" + domain.id + "/verify", "POST", {});
      await refresh();
      toast.success("Your records are right.");
    } catch (e) {
      setError((e as Error).message);
      await refresh().catch(() => {});
    } finally {
      setBusy(false);
    }
  };
  return (
    <article className="wm-domain-detail" aria-label={domain.name}>
      <div className="wm-domain-heading">
        <div>
          <h3>{domain.name}</h3>
          <p className="wm-muted" role="status">
            {status}
          </p>
        </div>
        <Button disabled={!allowed} busy={busy} onClick={() => void check()}>
          Check records
        </Button>
      </div>
      <div className="wm-dns-record">
        <p>Copy these records to the company where you bought your domain. Leave them there.</p>
        <dl className="wm-domain-records">
          <dt>TXT name</dt>
          <dd>
            <code translate="no">_vael-verification.{domain.name}</code>
            <CopyRecord label="copy TXT name" value={"_vael-verification." + domain.name} />
          </dd>
          <dt>TXT value</dt>
          <dd>
            <code translate="no">vael-verification={domain.token}</code>
            <CopyRecord label="copy TXT value" value={"vael-verification=" + domain.token} />
          </dd>
          <dt>MX name</dt>
          <dd>
            <code translate="no">{domain.name}</code>
            <CopyRecord label="copy MX name" value={domain.name} />
          </dd>
          <dt>MX server</dt>
          <dd>
            <code translate="no">mail.vael.email</code> (priority 10)
            <CopyRecord label="copy MX server" value="mail.vael.email" />
          </dd>
        </dl>
      </div>
      <h4>Addresses ({recipients.length} of 25)</h4>
      {recipients.length === 0 && (
        <p className="wm-muted">
          No addresses yet. First press Check records, then add the addresses you want. Mail to
          other names is sent back.
        </p>
      )}
      <ul className="wm-domain-recipients">
        {recipients.map((recipient) => (
          <li key={recipient.id}>
            <code>{recipient.address}</code>
            <Confirm
              title={"Remove " + recipient.address + "?"}
              confirm="Remove address"
              danger
              description="New mail to it will be sent back. Old mail stays."
              trigger={(open) => (
                <Button aria-label={"Remove " + recipient.address} onClick={open}>
                  Remove
                </Button>
              )}
              action={async () => {
                await request("domains/" + domain.id + "/recipients/" + recipient.id, "DELETE");
                await refresh();
              }}
            />
          </li>
        ))}
      </ul>
      <form
        className="wm-form wm-domain-add-recipient"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          try {
            await request("domains/" + domain.id + "/recipients", "POST", {
              local: local.trim().toLowerCase(),
            });
            await refresh();
            setLocal("");
            toast.success("Address added");
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Name before @{domain.name}
          <input
            required
            maxLength={64}
            pattern="[a-z0-9]+([._\-][a-z0-9]+)*"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="hello"
            value={local}
            disabled={
              busy || !allowed || !domain.verified || domain.verificationState !== "verified"
            }
            onChange={(event) => setLocal(event.target.value)}
          />
        </label>
        <Button
          type="submit"
          busy={busy}
          disabled={
            !allowed ||
            !domain.verified ||
            domain.verificationState !== "verified" ||
            recipients.length >= 25
          }
        >
          Add address
        </Button>
      </form>
      {error && (
        <p className="wm-field-error" role="alert">
          {error}
        </p>
      )}
      <div className="wm-domain-footer">
        <Confirm
          title={"Remove " + domain.name + "?"}
          confirm="Remove domain"
          danger
          description="All its addresses stop receiving mail. Old mail stays."
          trigger={(open) => (
            <Button danger onClick={open}>
              Remove domain
            </Button>
          )}
          action={async () => {
            await request("domains/" + domain.id, "DELETE");
            await refresh();
          }}
        />
      </div>
    </article>
  );
}

function CopyRecord({ label, value }: { label: string; value: string }) {
  return (
    <Button
      aria-label={label}
      onClick={() =>
        void copyText(value)
          .then(() => toast.success("Copied"))
          .catch(() => toast.error("We could not copy it. Select the text and copy it yourself."))
      }
    >
      Copy
    </Button>
  );
}
