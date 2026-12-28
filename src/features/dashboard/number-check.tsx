import { useId, useState, type FormEvent } from "react";
import { Button } from "@/ui/controls";
import { api } from "@/lib/mail/client";

type Kind = "number" | "code";
type Result = { tone: "good" | "bad"; text: string };

const answers: Record<string, Result> = {
  yes: { tone: "good", text: "That’s your number. Your copy is right." },
  no: {
    tone: "bad",
    text: "That’s not your number. Find the right copy, or make a new number while you’re still signed in.",
  },
  unused: { tone: "good", text: "This code works. We only looked, so it’s still unused." },
  used: { tone: "bad", text: "This code was already used. Cross it out and try the next one." },
  unknown: {
    tone: "bad",
    text: "This isn’t one of your codes. If you made new codes, the old ones stopped working.",
  },
};

export function NumberCheck({ hasCodes, real }: { hasCodes: boolean; real: boolean }) {
  const id = useId();
  const [kind, setKind] = useState<Kind>("number"),
    [value, setValue] = useState(""),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState<Result | null>(null);
  const number = kind === "number";
  async function check(event: FormEvent) {
    event.preventDefault();
    const typed = number ? value.replace(/\D/g, "") : value.trim();
    if (number && typed.length !== 16)
      return setResult({ tone: "bad", text: `A number has 16 digits. This has ${typed.length}.` });
    if (!typed) return setResult({ tone: "bad", text: "Type a backup code first." });
    if (!real)
      return setResult({
        tone: "bad",
        text: "This works in a real account. This one is a sample.",
      });
    setBusy(true);
    try {
      if (number) {
        const answer = await api<{ match: boolean }>("/api/account", "POST", {
          action: "check-number",
          accountKey: typed,
        });
        setResult(answers[answer.match ? "yes" : "no"] ?? null);
      } else {
        const answer = await api<{ state: string }>("/api/account", "POST", {
          action: "check-recovery-code",
          code: typed,
        });
        setResult(answers[answer.state] ?? answers.unknown ?? null);
      }
      setValue("");
    } catch (error) {
      setResult({
        tone: "bad",
        text: error instanceof Error ? error.message : "That didn’t work. Try again.",
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="wm-form wm-number-check" onSubmit={check} aria-busy={busy}>
      {hasCodes && (
        <div className="wm-row" role="radiogroup" aria-label="What do you want to check?">
          {(["number", "code"] as const).map((option) => (
            <label key={option} className="wm-check-label">
              <input
                type="radio"
                name={id}
                checked={kind === option}
                onChange={() => {
                  setKind(option);
                  setValue("");
                  setResult(null);
                }}
              />
              {option === "number" ? "My number" : "A backup code"}
            </label>
          ))}
        </div>
      )}
      <label htmlFor={id + "-value"}>
        {number
          ? "Check the number you wrote down. Nothing changes."
          : "Check one of your backup codes. It stays unused."}
      </label>
      <div className="wm-inline-field">
        <input
          id={id + "-value"}
          type="text"
          inputMode={number ? "numeric" : "text"}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={number ? 22 : 80}
          value={value}
          disabled={busy}
          onChange={(event) => {
            setValue(event.target.value);
            setResult(null);
          }}
          aria-describedby={id + "-result"}
        />
        <Button type="submit" busy={busy}>
          Check
        </Button>
      </div>
      <p id={id + "-result"} role="status" data-tone={result?.tone}>
        {result?.text}
      </p>
    </form>
  );
}
