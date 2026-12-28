import { useState } from "react";
import { copyText } from "@/lib/copy-text";
import { openHref } from "@/shell/store";
import { toast } from "sonner";
import type { Domain } from "@/lib/mail/types";
import { useMail } from "@/features/mailbox/context";
import { Button, Confirm, Modal } from "@/ui/controls";
import { Set } from "@/ui/setting-row";
import { useWindowCloseGuard } from "@/shell/close-guard";
import { saveOpenDrafts } from "@/lib/workspace-navigation";

export function ProductionDomains() {
  const { data, request, refresh } = useMail();
  const [adding, setAdding] = useState(false),
    [name, setName] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const allowed = data.capabilities.domains > 0;
  return (
    <Set
      title="Your own domains"
      id="setting-custom-domains"
      help="Mail for a domain you own can arrive here, at up to 25 addresses each. You cannot send from it."
      action={
        <Button
          disabled={!allowed || data.resources.domains.length >= 3}
          onClick={() => {
            setName("");
            setError("");
            setAdding(true);
          }}
        >
          Add a domain…
        </Button>
      }
    >
      {!allowed && (
        <div className="wm-notice" data-tone="plain">
          <p>Your own domains need Plus, €5 a month.</p>
          <Button
            onClick={() => {
              void saveOpenDrafts()
                .then(() => openHref("/webmail/settings/storage"))
                .catch((error) =>
                  toast.error(
                    error instanceof Error ? error.message : "Save your draft before you continue.",
                  ),
                );
            }}
          >
            See Plus
          </Button>
        </div>
      )}
      {data.resources.domains.length === 0 && <p className="wm-muted">No domains yet.</p>}
      {data.resources.domains.map((domain) => (
        <DomainDetails key={domain.id} domain={domain} allowed={allowed} />
      ))}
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
    </Set>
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
    <article className="wm-domain" aria-label={domain.name}>
      <div className="wm-line">
        <div>
          <h3>{domain.name}</h3>
          <p role="status">{status}</p>
        </div>
        <Button disabled={!allowed} busy={busy} onClick={() => void check()}>
          Check records
        </Button>
      </div>
      <details className="wm-more" open={!domain.verified}>
        <summary>Records for the company where you bought it</summary>
        <p className="wm-help">
          Copy these and leave them there. Changes can take a few hours, and we check again every
          day. If one goes missing, mail stops until you put it back.
        </p>
        <dl className="wm-records">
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
      </details>
      <h4>Addresses ({recipients.length} of 25)</h4>
      {recipients.length === 0 && (
        <p className="wm-muted">
          No addresses yet. First press Check records, then add the addresses you want. Mail to
          other names is sent back.
        </p>
      )}
      <ul className="wm-plain-list">
        {recipients.map((recipient) => (
          <li key={recipient.id}>
            <span>{recipient.address}</span>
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
        className="wm-inline-field"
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
        <input
          aria-label={"Name before @" + domain.name}
          required
          maxLength={64}
          pattern="[a-z0-9]+([._\-][a-z0-9]+)*"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={"hello@" + domain.name}
          value={local}
          disabled={busy || !allowed || !domain.verified || domain.verificationState !== "verified"}
          onChange={(event) => setLocal(event.target.value.split("@")[0] ?? "")}
        />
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
      <div>
        <Confirm
          title={"Remove " + domain.name + "?"}
          confirm="Remove domain"
          danger
          description="All its addresses stop receiving mail. Old mail stays."
          trigger={(open) => <Button onClick={open}>Remove domain…</Button>}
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
