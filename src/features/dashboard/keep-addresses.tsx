import { useState } from "react";
import { useMail } from "@/features/mailbox/context";
import { planDetails } from "@/lib/vael";
import type { Alias } from "@/lib/mail/types";

const free = planDetails.free;
const groups = [
  { generated: false, title: "Addresses you named", limit: free.customAliases },
  { generated: true, title: "Random addresses", limit: Number(free.generatedAliases) },
] as const;

export const keptWithout = (aliases: Alias[], limit: number) =>
  [...aliases]
    .sort((a, b) => Number(!!b.keep) - Number(!!a.keep))
    .slice(0, limit)
    .map((alias) => alias.id);

export function KeepAddresses({ until }: { until: string | null }) {
  const { data, request } = useMail();
  const [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState("");
  const over = groups
    .map((group) => ({
      ...group,
      aliases: data.resources.aliases.filter((alias) => alias.generated === group.generated),
    }))
    .filter((group) => group.aliases.length > group.limit);
  if (!over.length)
    return until ? (
      <p className="wm-muted">All your extra addresses fit into Free, so you lose none of them.</p>
    ) : null;
  async function toggle(alias: Alias) {
    setBusy(alias.id);
    setError("");
    try {
      await request("aliases/" + alias.id, "PATCH", { keep: !alias.keep });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That didn’t work. Try again.");
    } finally {
      setBusy(null);
    }
  }
  return (
    <section className="wm-set wm-keep" aria-labelledby="keep-addresses">
      <header>
        <h2 id="keep-addresses">Choose which addresses stay</h2>
      </header>
      <p>
        {until
          ? `Free has room for fewer. Tick the ones to keep before ${until}.`
          : "Free has room for fewer. Tick the ones to keep if you ever go back to it."}{" "}
        The others stop working for good.
      </p>
      {over.map((group) => {
        const ticked = group.aliases.filter((alias) => alias.keep).length;
        const staying = new Set(keptWithout(group.aliases, group.limit));
        return (
          <fieldset key={group.title}>
            <legend>
              {group.title}: {ticked} of {group.limit} ticked
            </legend>
            <ul>
              {group.aliases.map((alias) => (
                <li key={alias.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!alias.keep}
                      disabled={busy !== null || (!alias.keep && ticked >= group.limit)}
                      onChange={() => void toggle(alias)}
                    />
                    <span>
                      {alias.address}
                      {alias.description && <small>{alias.description}</small>}
                    </span>
                  </label>
                  {!staying.has(alias.id) && <em>will go</em>}
                </li>
              ))}
            </ul>
            {ticked < group.limit && (
              <p>
                {group.limit - ticked} still free. If you don’t tick them, your oldest addresses
                fill the rest.
              </p>
            )}
          </fieldset>
        );
      })}
      {error && (
        <p className="wm-field-error" role="alert">
          {error}
        </p>
      )}
      {busy && (
        <span className="sr-only" role="status">
          Saving
        </span>
      )}
    </section>
  );
}
