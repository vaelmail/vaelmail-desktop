import { VaelSelect } from "@/ui/select";
import { useRef, useState, type ReactNode } from "react";
import { DragDropProvider } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import Papa from "papaparse";
import { toast } from "sonner";
import {
  DeviceMobileIcon,
  DotsSixVerticalIcon,
  DotsThreeIcon,
  EnvelopeIcon,
  PlusIcon,
  StarIcon,
} from "@phosphor-icons/react";
import { initials, type Collection, type Resource } from "@/lib/mail/types";
import { parseVCards, type VCardResult } from "@/lib/vcard";
import { useMail } from "@/features/mailbox/context";
import { Button, Dropdown, Empty, IconButton, Modal } from "@/ui/controls";
import { ProductionDomains } from "./production-domains";
import { AliasesPanel } from "./aliases";
import { ResourceForm } from "./alias-shared";
const titles: Record<Collection, string> = {
  services: "Services",
  contacts: "Contacts",
  aliases: "Aliases",
  domains: "Your domains",
  identities: "Sending identities",
  folders: "Folders",
  labels: "Labels",
  rules: "Rules",
  "saved-searches": "Saved searches",
};
const nouns: Record<Collection, string> = {
  services: "service",
  contacts: "contact",
  aliases: "alias",
  domains: "domain",
  identities: "identity",
  folders: "folder",
  labels: "label",
  rules: "rule",
  "saved-searches": "search",
};
const emptyText: Record<Collection, string> = {
  services: "Shops and websites that email you show up here.",
  contacts: "People you write to show up here.",
  aliases: "Your extra addresses show up here.",
  domains: "A domain you own can receive mail here.",
  identities: "The names and signatures you send with show up here.",
  folders: "Folders keep your mail sorted.",
  labels: "Labels mark mail so you find it again.",
  rules: "A rule sorts new mail for you.",
  "saved-searches": "Keep a search you use often here.",
};
const removeText = (collection: Collection) =>
  (
    ({
      contacts: "Their messages stay.",
      folders: "Mail in it goes back to the inbox. Rules that use it are turned off.",
      labels: "Your messages stay. Rules that use it are turned off.",
      domains: "Its addresses stop receiving mail. Old mail stays.",
    }) as Partial<Record<Collection, string>>
  )[collection] ?? "Your mail stays.";
const plural = (count: number, word: string) => count + " " + word + (count === 1 ? "" : "s");
const searchable = (row: Resource) =>
  ["name", "emails", "notes", "address", "description", "email", "query"]
    .map((key) => String((row as unknown as Record<string, unknown>)[key] ?? ""))
    .join(" ")
    .toLowerCase();
export function ResourcesPanel({
  collection,
  embedded = false,
}: {
  collection: Collection;
  embedded?: boolean;
}) {
  if (collection === "aliases") return <AliasesPanel embedded={embedded} />;
  return collection === "domains" ? (
    <ProductionDomains embedded={embedded} />
  ) : (
    <GenericResourcesPanel collection={collection} embedded={embedded} />
  );
}
function GenericResourcesPanel({
  collection,
  embedded = false,
}: {
  collection: Collection;
  embedded?: boolean;
}) {
  const { data, request, refresh, compose } = useMail();
  const Heading = embedded ? "h2" : "h1";
  const dirty = useRef(false),
    [discard, setDiscard] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null),
    [removeBusy, setRemoveBusy] = useState(false),
    [removeError, setRemoveError] = useState("");
  const closeEditor = () => {
    if (dirty.current) setDiscard(true);
    else setEdit(null);
  };
  const [edit, setEdit] = useState<Resource | "new" | null>(null),
    [query, setQuery] = useState(""),
    [favorites, setFavorites] = useState(false),
    [previewRule, setPreviewRule] = useState<{
      id: string;
      count: number;
      subjects: string[];
    } | null>(null);
  const rows = [...data.resources[collection]]
    .sort((a, b) => a.order - b.order)
    .filter(
      (r) =>
        searchable(r).includes(query.trim().toLowerCase()) &&
        (collection !== "contacts" || !favorites || ("favorite" in r && r.favorite)),
    );
  const update = async (row: Resource, patch: object) => {
    try {
      await request(collection + "/" + row.id, "PATCH", { ...row, ...patch });
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const reorder = async (id: string, index: number) => {
    const all = [...data.resources[collection]].sort((a, b) => a.order - b.order),
      old = all.findIndex((r) => r.id === id);
    const next = all.slice();
    const [moved] = next.splice(old, 1);
    if (moved) next.splice(index, 0, moved);
    try {
      await request(collection + "/order", "POST", {
        ids: next.map((r) => r.id),
      });
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const erase = async () => {
    if (!removing) return;
    setRemoveBusy(true);
    setRemoveError("");
    try {
      await request(collection + "/" + removing.id, "DELETE");
      await refresh();
      setRemoving(null);
    } catch (e) {
      setRemoveError((e as Error).message);
    } finally {
      setRemoveBusy(false);
    }
  };
  const filtering = !!query || favorites;
  const total = data.resources[collection].length;
  const fixedIdentity = collection === "identities" && data.mode === "production";
  return (
    <section
      className={
        (embedded ? "wm-resource-embedded" : "wm-resource-page") +
        (collection === "contacts" ? " app-contacts" : "")
      }
    >
      <div className="wm-page-heading">
        <div>
          <Heading>{titles[collection]}</Heading>
          <p className="wm-muted">
            {collection === "domains"
              ? "Mail for your domain arrives here. You cannot send from it."
              : collection === "rules"
                ? "Rules run in order on new mail. Moving, archiving or marking spam ends the list."
                : plural(rows.length, collection === "contacts" ? "contact" : "item")}
          </p>
          {data.filtering?.pending && ["rules", "services"].includes(collection) && (
            <p className="wm-muted" role="status">
              {data.filtering.error
                ? "Your new rules could not be saved to the mail server. The old ones still work."
                : "Your rules are being updated. The old ones work until then."}
              {data.filtering.error && (
                <Button
                  onClick={() => {
                    void request("rules/retry", "POST", {})
                      .then(refresh)
                      .catch((e) => toast.error(e.message));
                  }}
                >
                  Try again
                </Button>
              )}
            </p>
          )}
        </div>
        {fixedIdentity ? null : (
          <Button
            primary
            disabled={collection === "domains" && !data.capabilities.domains}
            onClick={() => setEdit("new")}
          >
            <PlusIcon size={16} />
            Add {nouns[collection]}
          </Button>
        )}
      </div>
      {!embedded && (total > 0 || collection === "contacts") && (
        <div className="wm-resource-filter">
          {total > 0 && (
            <input
              aria-label={"Search " + titles[collection].toLowerCase()}
              placeholder={"Find " + titles[collection].toLowerCase()}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
          {collection === "contacts" && total > 0 && (
            <Button aria-pressed={favorites} onClick={() => setFavorites(!favorites)}>
              <StarIcon size={16} />
              Favorites
            </Button>
          )}
          {collection === "contacts" && <PhoneContacts />}
          {collection === "contacts" && <ContactCSV />}
        </div>
      )}
      {!rows.length ? (
        <Empty
          title={
            query
              ? "Nothing called “" + query.trim() + "”"
              : favorites
                ? "No favorites yet"
                : "No " + titles[collection].toLowerCase().replace(/^your /, "") + " yet"
          }
          description={
            query
              ? "Try another word."
              : favorites
                ? "Press the star next to a name."
                : emptyText[collection]
          }
        >
          {query ? (
            <Button onClick={() => setQuery("")}>Clear search</Button>
          ) : favorites ? (
            <Button onClick={() => setFavorites(false)}>Show everyone</Button>
          ) : fixedIdentity ? null : (
            <Button
              primary
              disabled={collection === "domains" && !data.capabilities.domains}
              onClick={() => setEdit("new")}
            >
              Add {nouns[collection]}
            </Button>
          )}
        </Empty>
      ) : (
        <DragDropProvider
          onDragEnd={(event) => {
            if (event.canceled) return;
            const source = event.operation.source,
              target = event.operation.target;
            if (source && target && source.id !== target.id) {
              const i = data.resources[collection].findIndex((r) => r.id === String(target.id));
              if (i >= 0) void reorder(String(source.id), i);
            }
          }}
        >
          <div className="wm-resource-list">
            {rows.map((row, index) => {
              const name = "name" in row ? row.name : "address" in row ? row.address : "item";
              const subtitle =
                "emails" in row
                  ? row.emails.join(", ")
                  : "description" in row
                    ? row.description
                    : "email" in row
                      ? row.email
                      : "query" in row
                        ? row.query
                        : "conditions" in row
                          ? plural(row.conditions.length, "condition") +
                            ", " +
                            plural(row.actions.length, "action")
                          : "verified" in row
                            ? row.verified
                              ? "Ready in the demo"
                              : "Waiting in the demo"
                            : "";
              return (
                <SortableRow key={row.id} id={row.id} index={index} disabled={filtering}>
                  <span
                    className={
                      "wm-avatar " + (collection === "labels" && "color" in row ? row.color : "")
                    }
                  >
                    {collection === "contacts" ? (
                      initials(name)
                    ) : (
                      <span className={"wm-dot " + ("color" in row ? row.color : "")} />
                    )}
                  </span>
                  <button type="button" className="wm-resource-name" onClick={() => setEdit(row)}>
                    <strong>{name}</strong>
                    <span>{subtitle}</span>
                  </button>
                  {"enabled" in row && (
                    <span className={"wm-badge " + (row.enabled ? "enabled" : "")}>
                      {row.enabled ? "On" : "Off"}
                    </span>
                  )}
                  {"favorite" in row && (
                    <IconButton
                      label={(row.favorite ? "Remove favorite " : "Make favorite ") + name}
                      aria-pressed={row.favorite}
                      className={row.favorite ? "starred" : ""}
                      onClick={() => void update(row, { favorite: !row.favorite })}
                    >
                      <StarIcon size={18} weight={row.favorite ? "fill" : "regular"} />
                    </IconButton>
                  )}
                  {"emails" in row && (
                    <IconButton
                      label={"Write to " + name}
                      onClick={() =>
                        void compose({
                          to: [{ name: row.name, email: row.emails[0] ?? "" }],
                        })
                      }
                    >
                      <EnvelopeIcon size={18} />
                    </IconButton>
                  )}
                  {collection === "domains" && "verified" in row && !row.verified && (
                    <Button
                      disabled={!data.capabilities.domains}
                      onClick={() => {
                        void request("domains/" + row.id + "/verify", "POST", {})
                          .then(refresh)
                          .then(() => toast.success("Your records are right."))
                          .catch((e) => toast.error(e.message));
                      }}
                    >
                      Check records
                    </Button>
                  )}
                  <Dropdown
                    label={"More for " + name}
                    items={[
                      { label: "Edit", action: () => setEdit(row) },
                      ...("enabled" in row
                        ? [
                            {
                              label: row.enabled ? "Turn off" : "Turn on",
                              action: () => void update(row, { enabled: !row.enabled }),
                            },
                          ]
                        : []),
                      {
                        label: "Move up",
                        action: () => void reorder(row.id, Math.max(0, index - 1)),
                        disabled: filtering || index === 0,
                      },
                      {
                        label: "Move down",
                        action: () => void reorder(row.id, index + 1),
                        disabled: filtering || index === rows.length - 1,
                      },
                      ...(collection === "rules"
                        ? [
                            {
                              label: "Try on old mail",
                              action: () => {
                                void request<{
                                  count: number;
                                  subjects: string[];
                                }>("rules/" + row.id + "/apply", "POST", {
                                  apply: false,
                                })
                                  .then((result) => setPreviewRule({ ...result, id: row.id }))
                                  .catch((e) => toast.error(e.message));
                              },
                            },
                          ]
                        : []),
                      ...(fixedIdentity
                        ? []
                        : [
                            {
                              label: "Remove",
                              danger: true,
                              action: () => {
                                setRemoveError("");
                                setRemoving({ id: row.id, name });
                              },
                            },
                          ]),
                    ]}
                  >
                    <DotsThreeIcon size={21} />
                  </Dropdown>
                </SortableRow>
              );
            })}
          </div>
        </DragDropProvider>
      )}
      <Modal
        open={!!removing}
        onClose={() => {
          if (!removeBusy) setRemoving(null);
        }}
        title={"Remove " + (removing?.name ?? "") + "?"}
        description={removeText(collection)}
      >
        {removeError && (
          <p className="wm-field-error" role="alert">
            {removeError}
          </p>
        )}
        <div className="wm-modal-actions">
          <Button disabled={removeBusy} onClick={() => setRemoving(null)}>
            Cancel
          </Button>
          <Button danger busy={removeBusy} onClick={() => void erase()}>
            Remove {nouns[collection]}
          </Button>
        </div>
      </Modal>
      <Modal
        open={!!edit}
        onClose={closeEditor}
        title={(edit === "new" ? "Add " : "Edit ") + nouns[collection]}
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
            cancel={closeEditor}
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
        open={!!previewRule}
        onClose={() => setPreviewRule(null)}
        title="Run this rule on old mail?"
        description={
          previewRule?.count === 1
            ? "1 message matches. The rule will change it."
            : (previewRule?.count ?? 0) + " messages match. The rule will change each one."
        }
      >
        <div className="wm-form">
          {previewRule?.subjects.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
          <div className="wm-modal-actions">
            <Button onClick={() => setPreviewRule(null)}>Cancel</Button>
            <Button
              primary
              onClick={() => {
                if (previewRule)
                  void request("rules/" + previewRule.id + "/apply", "POST", {
                    apply: true,
                    count: previewRule.count,
                  })
                    .then(refresh)
                    .then(() => {
                      setPreviewRule(null);
                      toast.success("Rule done");
                    })
                    .catch((e) => toast.error(e.message));
              }}
            >
              Run rule
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
function SortableRow({
  id,
  index,
  disabled,
  children,
}: {
  id: string;
  index: number;
  disabled: boolean;
  children: ReactNode;
}) {
  const { ref, handleRef, isDragging } = useSortable({ id, index, disabled });
  return (
    <div ref={ref} className={"wm-resource-row " + (isDragging ? "dragging" : "")}>
      <button
        type="button"
        ref={handleRef}
        className="wm-drag-handle"
        aria-label="Drag to move"
        disabled={disabled}
      >
        <DotsSixVerticalIcon size={17} />
      </button>
      {children}
    </div>
  );
}
function ContactCSV() {
  const { data, request, refresh } = useMail(),
    input = useRef<HTMLInputElement>(null),
    [rows, setRows] = useState<Record<string, string>[]>([]),
    [mapping, setMapping] = useState({
      name: "name",
      email: "email",
      notes: "notes",
    }),
    [over, setOver] = useState(0),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false);
  const headers = Object.keys(rows[0] || {}),
    valid = rows.filter((r) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r[mapping.email] || ""));
  const exportCSV = () => {
    const csv = Papa.unparse(
      data.resources.contacts.flatMap((c) =>
        c.emails.map((email) => ({
          name: c.name,
          email,
          notes: c.notes,
          favorite: c.favorite,
        })),
      ),
      { escapeFormulae: true },
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "vael-contacts.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      <Dropdown
        label="Import or export"
        className="wm-button app-import-menu"
        items={[
          { label: "Import a CSV file", action: () => input.current?.click() },
          {
            label: "Export a CSV file",
            action: exportCSV,
            disabled: !data.resources.contacts.length,
          },
        ]}
      >
        Import or export
      </Dropdown>
      <input
        hidden
        type="file"
        accept=".csv,text/csv"
        ref={input}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 2e6) {
            toast.error("Pick a CSV file smaller than 2 MB.");
            return;
          }
          Papa.parse<Record<string, string>>(file, {
            header: true,
            skipEmptyLines: true,
            complete: (result) => {
              setRows(result.data.slice(0, 1000));
              setOver(Math.max(0, result.data.length - 1000));
              const keys = result.meta.fields || [];
              setMapping({
                name: keys.find((k) => /name/i.test(k)) || keys[0] || "",
                email: keys.find((k) => /email/i.test(k)) || keys[1] || keys[0] || "",
                notes: keys.find((k) => /notes/i.test(k)) || "",
              });
              setOpen(true);
            },
          });
        }}
      />
      <Modal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title="Import contacts"
        description="Check that the columns match. Rows without an email, and people you already have, are left out."
        wide
      >
        <div className="wm-form">
          <div className="wm-csv-mapping">
            {(["name", "email", "notes"] as const).map((field) => (
              <label key={field}>
                {{ name: "Name", email: "Email", notes: "Notes" }[field]}
                <VaelSelect
                  value={mapping[field]}
                  onChange={(e) => setMapping((s) => ({ ...s, [field]: e.target.value }))}
                >
                  <option value="">None</option>
                  {headers.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </VaelSelect>
              </label>
            ))}
          </div>
          <p className="wm-muted">
            {plural(rows.length, "row")}, {valid.length} with an email address.
            {over > 0 && " Only the first 1,000 rows are read."}
          </p>
          <div className="wm-csv-preview">
            {rows.slice(0, 5).map((r, i) => (
              <div key={i}>
                <span>{r[mapping.name]}</span>
                <span>{r[mapping.email]}</span>
              </div>
            ))}
          </div>
          <Button
            primary
            busy={busy}
            disabled={!valid.length}
            onClick={async () => {
              setBusy(true);
              try {
                const result = await request<{
                  imported: number;
                  skipped: number;
                }>("contacts/import", "POST", {
                  contacts: valid.map((r) => ({
                    name: r[mapping.name] || "",
                    emails: [r[mapping.email]],
                    notes: r[mapping.notes] || "",
                    favorite: false,
                    order: 0,
                  })),
                });
                await refresh();
                const left = result.skipped + rows.length - valid.length + over;
                toast.success(
                  result.imported + " imported" + (left ? ", " + left + " left out" : ""),
                );
                setOpen(false);
              } catch (e) {
                toast.error((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Import contacts
          </Button>
        </div>
      </Modal>
    </>
  );
}

function PhoneContacts() {
  const { request, refresh } = useMail(),
    input = useRef<HTMLInputElement>(null),
    [file, setFile] = useState<VCardResult | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const adding = file?.people.slice(0, 1000) ?? [];
  const read = async (chosen: File) => {
    setError("");
    if (chosen.size > 20e6) {
      toast.error("This file is too big. Pick one smaller than 20 MB.");
      return;
    }
    try {
      const parsed = parseVCards(await chosen.text());
      if (!parsed.found)
        toast.error("We found no contacts in this file. Pick a .vcf file from your phone.");
      else setFile(parsed);
    } catch {
      toast.error("We could not read this file.");
    }
  };
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await request<{ imported: number; skipped: number }>(
        "contacts/import",
        "POST",
        {
          contacts: adding.map((person) => ({ ...person, favorite: false, order: 0 })),
        },
      );
      await refresh();
      toast.success(
        plural(result.imported, "contact") +
          " added" +
          (result.skipped ? ". " + result.skipped + " you already had." : ""),
      );
      setFile(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button onClick={() => input.current?.click()}>
        <DeviceMobileIcon size={16} aria-hidden />
        Bring contacts from your phone
      </Button>
      <input
        hidden
        type="file"
        aria-label="Contact file from your phone"
        accept=".vcf,text/vcard,text/x-vcard"
        ref={input}
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (chosen) void read(chosen);
        }}
      />
      <Modal
        open={!!file}
        onClose={() => {
          if (!busy) setFile(null);
        }}
        title="Contacts from your phone"
      >
        {file && (
          <div className="wm-form">
            <p role="status">
              Found {file.found === 1 ? "1 person" : file.found + " people"}.
              {file.withoutEmail > 0 &&
                " " +
                  file.withoutEmail +
                  (file.withoutEmail === 1
                    ? " has no email and will be left out."
                    : " have no email and will be left out.")}
              {file.people.length > 1000 && " Only the first 1,000 can be added."}
            </p>
            <ul className="app-phone-preview">
              {adding.slice(0, 5).map((person, i) => (
                <li key={i}>
                  <strong>{person.name}</strong>
                  <span>{person.emails[0]}</span>
                </li>
              ))}
            </ul>
            {adding.length > 5 && <p className="wm-muted">And {adding.length - 5} more.</p>}
            {error && (
              <p className="wm-field-error" role="alert">
                {error}
              </p>
            )}
            <div className="wm-modal-actions">
              <Button disabled={busy} onClick={() => setFile(null)}>
                Cancel
              </Button>
              <Button primary busy={busy} disabled={!adding.length} onClick={() => void save()}>
                Add {adding.length === 1 ? "1 person" : adding.length + " people"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
