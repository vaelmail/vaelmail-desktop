import { useRef, useState, type RefObject } from "react";
import Papa from "papaparse";
import { toast } from "sonner";
import { useMail } from "@/features/mailbox/context";
import { count } from "@/features/mail/mail-text";
import { parseVCards, type VCardResult } from "@/lib/vcard";
import { Button, Dropdown, Modal } from "@/ui/controls";
import { VaelSelect } from "@/ui/select";

export function ContactFiles() {
  const { data, request, refresh } = useMail(),
    input = useRef<HTMLInputElement>(null),
    phone = useRef<HTMLInputElement>(null),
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
        className="wm-button"
        items={[
          {
            label: "Import from your phone (.vcf)…",
            action: () => phone.current?.click(),
          },
          { label: "Import a table (.csv)…", action: () => input.current?.click() },
          {
            label: "Export a table (.csv)",
            action: exportCSV,
            disabled: !data.resources.contacts.length,
          },
        ]}
      >
        Import or export…
      </Dropdown>
      <PhoneContacts input={phone} />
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
            toast.error("Choose a CSV file smaller than 2 MB.");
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
            {count(rows.length, "row")}, {valid.length} with an email address.
            {over > 0 && " Only the first 1,000 rows are read."}
          </p>
          <ul className="wm-plain-list">
            {rows.slice(0, 5).map((r, i) => (
              <li key={i}>
                <span>{r[mapping.name]}</span>
                <span className="wm-muted">{r[mapping.email]}</span>
              </li>
            ))}
          </ul>
          <div className="wm-modal-actions">
            <Button disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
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
        </div>
      </Modal>
    </>
  );
}

function PhoneContacts({ input }: { input: RefObject<HTMLInputElement | null> }) {
  const { request, refresh } = useMail(),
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
        count(result.imported, "contact") +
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
            <ul className="wm-plain-list">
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
