import { useRef, useState } from "react";
import { DotsThreeIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useMail } from "@/features/mailbox/context";
import type { Resource, Rule } from "@/lib/mail/types";
import { Button, Confirm, Dropdown, Modal } from "@/ui/controls";
import { ResourceForm } from "./alias-shared";
import { count } from "./mail-text";

export type ListCollection = "folders" | "labels" | "rules" | "saved-searches" | "identities";

const words: Record<ListCollection, { title: string; one: string; none: string }> = {
  folders: { title: "Folders", one: "folder", none: "No folders yet." },
  labels: { title: "Labels", one: "label", none: "No labels yet." },
  rules: { title: "Rules", one: "rule", none: "No rules yet. A rule sorts new mail for you." },
  "saved-searches": { title: "Saved searches", one: "search", none: "No saved searches yet." },
  identities: { title: "Name and signature", one: "identity", none: "" },
};

const removal: Record<ListCollection, string> = {
  folders: "Mail in it goes back to the inbox. Rules that use it are turned off.",
  labels: "Your messages stay. Rules that use it are turned off.",
  rules: "Your mail stays where it is.",
  "saved-searches": "Your mail stays.",
  identities: "Your mail stays.",
};

function subtitle(row: Resource): string {
  if ("email" in row) return row.email;
  if ("query" in row) return row.query;
  if ("conditions" in row) {
    return `${count(row.conditions.length, "condition")}, ${count(row.actions.length, "action")}`;
  }
  return "";
}

export function ResourceList({ collection }: { collection: ListCollection }) {
  const { data, request, refresh } = useMail();
  const [edit, setEdit] = useState<Resource | "new" | null>(null),
    [discard, setDiscard] = useState(false),
    [removing, setRemoving] = useState<{ id: string; name: string } | null>(null),
    [trial, setTrial] = useState<{ id: string; count: number; subjects: string[] } | null>(null);
  const dirty = useRef(false);
  const { title, one, none } = words[collection];
  const rows = [...data.resources[collection]].sort((a, b) => a.order - b.order);
  const fixed = collection === "identities";
  const say = (failure: Error) => toast.error(failure.message);

  const close = () => {
    if (dirty.current) setDiscard(true);
    else setEdit(null);
  };
  const reorder = (id: string, to: number) => {
    const ids = rows.map((row) => row.id).filter((row) => row !== id);
    ids.splice(to, 0, id);
    void request(collection + "/order", "POST", { ids })
      .then(refresh)
      .catch(say);
  };
  const toggle = (rule: Rule) =>
    void request("rules/" + rule.id, "PATCH", { ...rule, enabled: !rule.enabled })
      .then(refresh)
      .catch(say);

  return (
    <section className="wm-set" id={"setting-" + collection} tabIndex={-1}>
      <header>
        <h2>{title}</h2>
        {!fixed && <Button onClick={() => setEdit("new")}>New {one}…</Button>}
      </header>
      {collection === "rules" && (
        <p className="wm-help">
          Rules run from top to bottom on new mail. Moving, archiving or marking as spam ends the
          list.
        </p>
      )}
      {collection === "rules" && data.filtering?.pending && (
        <div className="wm-notice" role="status">
          <p>
            {data.filtering.error
              ? "Your new rules could not be saved to the mail server. The old ones still work."
              : "Your rules are being updated. The old ones work until then."}
          </p>
          {data.filtering.error && (
            <Button
              onClick={() => void request("rules/retry", "POST", {}).then(refresh).catch(say)}
            >
              Try again
            </Button>
          )}
        </div>
      )}
      {rows.length ? (
        <ul className="wm-lines">
          {rows.map((row, index) => {
            const name = "name" in row ? row.name : "";
            const rule = "conditions" in row ? row : null;
            return (
              <li key={row.id}>
                <button type="button" className="wm-line-name" onClick={() => setEdit(row)}>
                  {"color" in row && <span className={"wm-dot " + row.color} aria-hidden />}
                  <span>{name || "No name"}</span>
                  <span className="wm-muted">{subtitle(row)}</span>
                </button>
                {rule && (
                  <input
                    type="checkbox"
                    aria-label={`Use the rule ${name}`}
                    checked={rule.enabled}
                    onChange={() => toggle(rule)}
                  />
                )}
                {fixed ? (
                  <Button onClick={() => setEdit(row)}>Edit…</Button>
                ) : (
                  <Dropdown
                    label={"More for " + name}
                    items={[
                      { label: "Edit…", action: () => setEdit(row) },
                      {
                        label: "Move up",
                        disabled: index === 0,
                        action: () => reorder(row.id, index - 1),
                      },
                      {
                        label: "Move down",
                        disabled: index === rows.length - 1,
                        action: () => reorder(row.id, index + 1),
                      },
                      ...(rule
                        ? [
                            {
                              label: "Run on old mail…",
                              action: () =>
                                void request<{ count: number; subjects: string[] }>(
                                  "rules/" + row.id + "/apply",
                                  "POST",
                                  { apply: false },
                                )
                                  .then((result) => setTrial({ ...result, id: row.id }))
                                  .catch(say),
                            },
                          ]
                        : []),
                      {
                        label: "Remove…",
                        danger: true,
                        action: () => setRemoving({ id: row.id, name }),
                      },
                    ]}
                  >
                    <DotsThreeIcon size={16} />
                  </Dropdown>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        none && <p className="wm-muted">{none}</p>
      )}
      <Modal
        open={!!edit}
        onClose={close}
        title={(edit === "new" ? "New " : "Edit ") + (fixed ? "name and signature" : one)}
        wide={collection === "rules"}
      >
        {edit && (
          <ResourceForm
            key={edit === "new" ? "new" : edit.id}
            collection={collection}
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
      <Confirm
        title="Leave without saving?"
        description="What you typed will be lost."
        confirm="Leave"
        open={discard}
        onClose={() => setDiscard(false)}
        action={() => {
          dirty.current = false;
          setEdit(null);
          return Promise.resolve();
        }}
      />
      <Confirm
        danger
        title={`Remove ${removing?.name ?? ""}?`}
        description={removal[collection]}
        confirm={"Remove " + one}
        open={!!removing}
        onClose={() => setRemoving(null)}
        action={async () => {
          await request(collection + "/" + removing!.id, "DELETE");
          await refresh();
        }}
      />
      <Modal
        open={!!trial}
        onClose={() => setTrial(null)}
        title="Run this rule on old mail?"
        description={
          trial?.count === 1
            ? "1 message matches. The rule will change it."
            : `${trial?.count ?? 0} messages match. The rule will change each one.`
        }
      >
        {!!trial?.subjects.length && (
          <ul className="wm-plain-list">
            {trial.subjects.map((subject, index) => (
              <li key={index}>{subject}</li>
            ))}
          </ul>
        )}
        <div className="wm-modal-actions">
          <Button onClick={() => setTrial(null)}>Cancel</Button>
          <Button
            primary
            disabled={!trial?.count}
            onClick={() => {
              if (!trial) return;
              void request("rules/" + trial.id + "/apply", "POST", {
                apply: true,
                count: trial.count,
              })
                .then(refresh)
                .then(() => {
                  setTrial(null);
                  toast.success("Rule done");
                })
                .catch(say);
            }}
          >
            Run rule
          </Button>
        </div>
      </Modal>
    </section>
  );
}
