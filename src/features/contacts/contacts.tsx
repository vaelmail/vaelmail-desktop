import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { XIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { ResourceForm } from "@/features/mail/alias-shared";
import { useMail } from "@/features/mailbox/context";
import type { Contact } from "@/lib/mail/types";
import { copyAddress } from "@/shell/commands";
import { Button, Confirm, IconButton, MailLink, Modal } from "@/ui/controls";
import { ContactFiles } from "./contact-files";

const nameOf = (person: Contact) => person.name || person.emails[0] || "";

export function Contacts() {
  const { data, request, refresh, compose } = useMail();
  const [query, setQuery] = useState(""),
    [favorites, setFavorites] = useState(false),
    [selected, setSelected] = useState<string | null>(null),
    [edit, setEdit] = useState<Contact | "new" | null>(null),
    [discard, setDiscard] = useState(false),
    [remove, setRemove] = useState<Contact | null>(null);
  const dirty = useRef(false);
  const body = useRef<HTMLTableSectionElement>(null);
  const contacts = data.resources.contacts;
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return contacts
      .filter((person) => {
        const text = [person.name, ...person.emails, person.notes].join(" ").toLowerCase();
        return (!favorites || person.favorite) && words.every((word) => text.includes(word));
      })
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  }, [contacts, query, favorites]);
  const current = contacts.find((person) => person.id === selected);
  const write = (person: Contact) =>
    void compose({ to: [{ name: person.name, email: person.emails[0] ?? "" }] });
  const favorite = (person: Contact) =>
    void request("contacts/" + person.id, "PATCH", { ...person, favorite: !person.favorite })
      .then(refresh)
      .catch((failure: Error) => toast.error(failure.message));
  const close = () => {
    if (dirty.current) setDiscard(true);
    else setEdit(null);
  };
  const keys = (event: KeyboardEvent) => {
    const by = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    const at = shown.findIndex((person) => person.id === selected);
    const next = shown[at < 0 ? 0 : at + by];
    if (!next) return;
    event.preventDefault();
    setSelected(next.id);
    body.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(next.id)}"] button`)?.focus();
  };

  return (
    <section className="wm-page" aria-label="Contacts">
      <header className="wm-page-bar">
        <h1>Contacts</h1>
        {contacts.length > 0 && (
          <>
            <input
              type="search"
              aria-label="Find a contact"
              placeholder="Find a contact"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <div className="wm-choices" role="group" aria-label="Show">
              <button type="button" aria-pressed={!favorites} onClick={() => setFavorites(false)}>
                Everyone
              </button>
              <button type="button" aria-pressed={favorites} onClick={() => setFavorites(true)}>
                Favorites
              </button>
            </div>
          </>
        )}
        <span className="wm-page-space" />
        <ContactFiles />
        <Button onClick={() => setEdit("new")}>New contact…</Button>
      </header>
      <div className="wm-split">
        <div className="wm-table-scroll">
          {shown.length > 0 ? (
            <table className="wm-table wm-contact-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Notes</th>
                </tr>
              </thead>
              <tbody ref={body} onKeyDown={keys}>
                {shown.map((person) => (
                  <tr
                    key={person.id}
                    data-row={person.id}
                    data-selected={person.id === selected || undefined}
                    onClick={() => setSelected(person.id)}
                    onDoubleClick={() => write(person)}
                  >
                    <td>
                      <button type="button" aria-pressed={person.id === selected}>
                        {nameOf(person)}
                        {person.favorite && <small>Favorite</small>}
                      </button>
                    </td>
                    <td>{person.emails.join(", ")}</td>
                    <td>{person.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : contacts.length ? (
            <div className="wm-empty">
              <h2>{query ? `Nobody called “${query.trim()}”` : "No favorites yet"}</h2>
              <Button
                onClick={() => {
                  setQuery("");
                  setFavorites(false);
                }}
              >
                Show everyone
              </Button>
            </div>
          ) : (
            <div className="wm-empty">
              <h2>No contacts yet</h2>
              <p>Add people you write to, or bring them from your phone with Import or export.</p>
              <Button primary onClick={() => setEdit("new")}>
                Add my first contact
              </Button>
            </div>
          )}
        </div>
        {current && (
          <aside className="wm-detail" aria-label={nameOf(current)}>
            <header>
              <h2>{nameOf(current)}</h2>
              <IconButton label="Close" onClick={() => setSelected(null)}>
                <XIcon size={16} />
              </IconButton>
            </header>
            <div className="wm-row">
              <Button onClick={() => write(current)}>Write</Button>
              <MailLink
                className="wm-button"
                href={
                  "/webmail/search?q=" + encodeURIComponent("from:" + (current.emails[0] ?? ""))
                }
              >
                See mail
              </MailLink>
              <Button onClick={() => setEdit(current)}>Edit…</Button>
            </div>
            <ul className="wm-plain-list">
              {current.emails.map((email) => (
                <li key={email}>
                  <span>{email}</span>
                  <button type="button" className="wm-link" onClick={() => copyAddress(email)}>
                    Copy
                  </button>
                </li>
              ))}
            </ul>
            {current.notes && <p className="wm-notes">{current.notes}</p>}
            <div className="wm-row">
              <Button onClick={() => favorite(current)}>
                {current.favorite ? "Not a favorite" : "Make a favorite"}
              </Button>
              <Button onClick={() => setRemove(current)}>Remove…</Button>
            </div>
          </aside>
        )}
      </div>
      <Modal open={!!edit} onClose={close} title={edit === "new" ? "New contact" : "Edit contact"}>
        {edit && (
          <ResourceForm
            key={edit === "new" ? "new" : edit.id}
            collection="contacts"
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
        title={"Remove " + (remove ? nameOf(remove) : "") + "?"}
        description="Their messages stay."
        confirm="Remove contact"
        open={!!remove}
        onClose={() => setRemove(null)}
        action={async () => {
          await request("contacts/" + remove!.id, "DELETE");
          await refresh();
          setSelected(null);
        }}
      />
    </section>
  );
}
