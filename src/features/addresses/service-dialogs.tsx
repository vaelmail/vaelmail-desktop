import { useState } from "react";
import { toast } from "sonner";
import { useMail } from "@/features/mailbox/context";
import { count } from "@/features/mail/mail-text";
import { remainingTime } from "@/lib/mail/client";
import type { ActionResult, Service } from "@/lib/mail/types";
import { Button, Modal } from "@/ui/controls";
import { cleanDomains } from "./domains";

export type EditingService = Partial<Service> & { domains: string };

export function ServiceForm({
  value,
  onClose,
  onSaved,
}: {
  value: EditingService | null;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  return (
    <Modal
      open={!!value}
      onClose={onClose}
      title={value?.id ? "Edit sender" : "Add a sender"}
      description="A shop, bank or website that writes to you."
    >
      {value && (
        <ServiceFields key={value.id ?? "new"} value={value} onClose={onClose} onSaved={onSaved} />
      )}
    </Modal>
  );
}

function ServiceFields({
  value,
  onClose,
  onSaved,
}: {
  value: EditingService;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const { data, request } = useMail();
  const [edit, setEdit] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const { domains, ...service } = edit;
      await request("services" + (edit.id ? "/" + edit.id : ""), edit.id ? "PATCH" : "POST", {
        ...service,
        senderDomains: cleanDomains(domains),
      });
      await onSaved();
      onClose();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="wm-form"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label>
        Name
        <input
          required
          maxLength={80}
          value={edit.name || ""}
          onChange={(event) => setEdit({ ...edit, name: event.target.value })}
        />
      </label>
      <label>
        Their mail ends in
        <textarea
          required
          autoCapitalize="none"
          spellCheck={false}
          placeholder="netflix.com"
          value={edit.domains}
          onChange={(event) => setEdit({ ...edit, domains: event.target.value })}
        />
      </label>
      <p className="wm-help">Only the part after the @. Put each one on its own line.</p>
      {data.resources.aliases.length > 0 && (
        <fieldset>
          <legend>Addresses you gave them</legend>
          <div className="wm-check-list">
            {data.resources.aliases.map((alias) => (
              <label key={alias.id} className="wm-check-label">
                <input
                  type="checkbox"
                  checked={edit.aliasIds?.includes(alias.id) || false}
                  onChange={(event) =>
                    setEdit({
                      ...edit,
                      aliasIds: event.target.checked
                        ? [...(edit.aliasIds || []), alias.id]
                        : (edit.aliasIds || []).filter((id) => id !== alias.id),
                    })
                  }
                />
                {alias.address}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {error && (
        <p role="alert" className="wm-field-error">
          {error}
        </p>
      )}
      <div className="wm-modal-actions">
        <Button disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button primary busy={busy} type="submit">
          {edit.id ? "Save" : "Add sender"}
        </Button>
      </div>
    </form>
  );
}

export type Cleanup = {
  id: string;
  type: "archive" | "trash";
  count: number;
  domains: string[];
};

export function useCleanup(onError: (message: string) => void) {
  const { request } = useMail();
  const [cleanup, setCleanup] = useState<Cleanup | null>(null);
  const [error, setError] = useState("");
  const preview = async (id: string, type: Cleanup["type"]) => {
    setError("");
    try {
      const found = await request<{ count: number; domains: string[] }>(
        "services/" + id + "/cleanup?type=" + type,
      );
      setCleanup({ id, type, ...found });
    } catch (failure) {
      const message = (failure as Error).message;
      if (cleanup) setError(message);
      else onError(message);
    }
  };
  return { cleanup, setCleanup, preview, error, setError };
}

export function CleanupDialog({
  state: { cleanup, setCleanup, preview, error, setError },
  onDone,
}: {
  state: ReturnType<typeof useCleanup>;
  onDone: () => Promise<unknown>;
}) {
  const { request, refresh } = useMail();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!cleanup) return;
    setBusy(true);
    setError("");
    try {
      const { id, type, count: total, domains } = cleanup;
      const result = await request<ActionResult>("services/" + id + "/cleanup", "POST", {
        type,
        count: total,
        domains,
      });
      setCleanup(null);
      await onDone();
      toast.success(
        count(result.count, "message") + " moved",
        result.undoId
          ? {
              duration: remainingTime(result.expiresAt!),
              action: {
                label: "Undo",
                onClick: () =>
                  void request("undo/" + result.undoId, "POST", {})
                    .then(refresh)
                    .catch((failure: Error) => toast.error(failure.message)),
              },
            }
          : {},
      );
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const trash = cleanup?.type === "trash";
  return (
    <Modal
      open={!!cleanup}
      onClose={() => {
        if (!busy) setCleanup(null);
      }}
      title={`Move ${count(cleanup?.count ?? 0, "message")} to ${trash ? "Trash" : "Archive"}?`}
      description={
        cleanup
          ? `Mail ending in ${cleanup.domains.join(", ")}. Mail in Spam and Trash is not counted.` +
            (trash
              ? " Mail in Archive is counted too."
              : " Mail already in Archive is not counted.")
          : undefined
      }
    >
      {error && (
        <div className="wm-notice" data-tone="bad" role="alert">
          <p>{error}</p>
          <Button onClick={() => cleanup && void preview(cleanup.id, cleanup.type)}>
            Count again
          </Button>
        </div>
      )}
      <div className="wm-modal-actions">
        <Button disabled={busy} onClick={() => setCleanup(null)}>
          Cancel
        </Button>
        <Button
          primary={!trash}
          danger={trash}
          busy={busy}
          disabled={!cleanup?.count}
          onClick={() => void run()}
        >
          Move {count(cleanup?.count ?? 0, "message")}
        </Button>
      </div>
    </Modal>
  );
}
