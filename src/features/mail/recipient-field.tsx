import { useState } from "react";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { XIcon } from "@phosphor-icons/react";
import type { Recipient } from "@/lib/mail/types";
import { useMail } from "@/features/mailbox/context";

export function RecipientField({
  name,
  value,
  onChange,
  invalid,
  setInvalid,
}: {
  name: string;
  value: Recipient[];
  onChange: (value: Recipient[]) => void;
  invalid: boolean;
  setInvalid: (invalid: boolean) => void;
}) {
  const { data } = useMail(),
    [text, setText] = useState("");
  const [picked, setPicked] = useState(false);
  const [attempted, setAttempted] = useState(false),
    [problem, setProblem] = useState("");
  const suggestions = data.resources.contacts.flatMap((c) =>
    c.emails
      .filter((email) => !value.some((r) => r.email === email))
      .map((email) => (c.name ? c.name + " <" + email + ">" : email)),
  );
  const commit = (raw = text) => {
    if (!raw.trim()) return true;
    const parts = raw
      .split(/[;,\n]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    const mapped = parts.map((x) => {
      const m = x.match(/^(.*?)\s*<([^>]+)>$/);
      return {
        email: (m ? (m[2] ?? "") : x).toLowerCase(),
        ...(m?.[1] ? { name: m[1].replace(/^"|"$/g, "") } : {}),
      };
    });
    const complete = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const good = mapped.filter((m) => complete(m.email));
    const bad = parts.filter((_, i) => !complete(mapped[i]!.email));
    const all = [...value, ...good].filter(
      (r, i, a) => a.findIndex((x) => x.email === r.email) === i,
    );
    if (all.length > 50) {
      setText(raw);
      setProblem("You can send to 50 people at most.");
      setInvalid(true);
      setAttempted(true);
      return false;
    }
    if (all.length !== value.length) onChange(all);
    if (bad.length) {
      setText(bad.join(", "));
      setProblem(
        bad.length === 1
          ? '"' + bad[0] + '" is not an email address. It needs an @, like bob@example.org.'
          : "These are not email addresses. Each one needs an @.",
      );
      setInvalid(true);
      setAttempted(true);
      return false;
    }
    setText("");
    setProblem("");
    setInvalid(false);
    setAttempted(false);
    return true;
  };
  return (
    <div className="wm-recipient-row">
      <label htmlFor={"recipient-" + name}>
        {{ to: "To", cc: "Cc", bcc: "Bcc" }[name.split("-")[0] as "to" | "cc" | "bcc"]}
      </label>
      <div className="wm-recipient-input">
        {value.map((r, i) => (
          <span
            className={"wm-recipient-chip" + (picked && i === value.length - 1 ? " picked" : "")}
            key={r.email}
            title={r.email}
          >
            {r.name || r.email}
            <button
              type="button"
              aria-label={"Remove " + r.email}
              onClick={() => onChange(value.filter((_, j) => j !== i))}
            >
              <XIcon size={14} />
            </button>
          </span>
        ))}
        <Autocomplete.Root
          items={suggestions}
          value={text}
          onValueChange={(next, details) => {
            if (details.reason === "item-press") {
              commit(next);
            } else {
              setPicked(false);
              setText(next);
              setInvalid(!!next);
              setAttempted(false);
            }
          }}
        >
          <Autocomplete.Input
            id={"recipient-" + name}
            aria-invalid={invalid && attempted}
            aria-describedby={invalid && attempted ? "recipient-error-" + name : undefined}
            placeholder={value.length ? "Add another" : "Name or email address"}
            onBlur={(event) => {
              setPicked(false);
              if (!(event.relatedTarget as HTMLElement)?.closest(".wm-recipient-suggestions"))
                commit();
            }}
            onPaste={(e) => {
              const raw = e.clipboardData.getData("text");
              if (/[;,\n]/.test(raw)) {
                e.preventDefault();
                commit(raw);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.currentTarget.getAttribute("aria-activedescendant"))
                return;
              if (["Enter", ",", ";", "Tab"].includes(e.key) && text) {
                if (e.key !== "Tab") e.preventDefault();
                commit();
              }
              if (e.key === "Backspace" && !text && value.length) {
                if (picked) onChange(value.slice(0, -1));
                setPicked(!picked);
              }
            }}
          />
          <Autocomplete.Portal>
            <Autocomplete.Positioner className="wm-menu-positioner" sideOffset={4}>
              <Autocomplete.Popup className="wm-recipient-suggestions">
                <Autocomplete.List>
                  {(item: string) => (
                    <Autocomplete.Item key={item} value={item}>
                      <strong>{item.includes("<") ? item.split(" <")[0] : item}</strong>
                      {item.includes("<") && (
                        <small>{(item.split("<")[1] ?? "").replace(">", "")}</small>
                      )}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>
        <span className="sr-only" role="status">
          {picked && value.length
            ? "Press Backspace again to remove " + value[value.length - 1]!.email
            : ""}
        </span>
        {invalid && attempted && text && (
          <span id={"recipient-error-" + name} className="wm-field-error" role="alert">
            {problem || "Finish the email address, then press Enter."}
          </span>
        )}
      </div>
    </div>
  );
}
