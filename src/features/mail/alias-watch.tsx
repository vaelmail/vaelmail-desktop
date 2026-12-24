import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { secondSender, sendersOf } from "@/lib/mail/alias-senders";
import { api } from "@/lib/mail/client";
import type { AliasSenders } from "@/lib/mail/types";
import { useMail } from "@/features/mailbox/context";
import { Button } from "@/ui/controls";

const fineKey = "vael:senders-fine";
const listeners = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(fineKey) || "[]";
  } catch {
    return "[]";
  }
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useAliasSenders(enabled = true) {
  const { data } = useMail();
  return (
    useQuery({
      queryKey: ["alias-senders", data.mailbox.id],
      queryFn: ({ signal }) =>
        api<AliasSenders[]>("alias-senders", "GET", undefined, undefined, signal).catch(() => null),
      staleTime: 60_000,
      enabled: enabled && data.resources.aliases.length > 0,
    }).data ?? undefined
  );
}

export function SecondSender({ to, from }: { to: string; from: string }) {
  const { data, request } = useMail();
  const alias = data.resources.aliases.find((item) => item.address === to.toLowerCase());
  const list = useAliasSenders(!!alias);
  const fine = JSON.parse(useSyncExternalStore(subscribe, read, () => "[]")) as string[];
  const domain = from.split("@").at(-1) ?? "",
    key = to.toLowerCase() + " " + domain;
  const text = alias ? secondSender(sendersOf(list, to), domain) : null;
  if (!alias || !text || fine.includes(key)) return null;
  return (
    <aside className="wm-second-sender" aria-label="Another sender">
      <p>
        <strong>Somebody new has this address.</strong> {text}
      </p>
      <p>
        Some companies send from more than one name. If you don’t know this one, turn the address
        off and its mail stops.
      </p>
      <div>
        {alias.enabled ? (
          <Button
            onClick={() =>
              void request("aliases/" + alias.id, "PATCH", { enabled: false }).then(
                () => toast.success(to + " is off. You can turn it on again in Aliases."),
                (error: Error) => toast.error(error.message),
              )
            }
          >
            Turn this address off
          </Button>
        ) : (
          <span role="status">This address is off.</span>
        )}
        <Button
          onClick={() => {
            try {
              localStorage.setItem(fineKey, JSON.stringify([...fine.slice(-200), key]));
            } catch {}
            listeners.forEach((listener) => listener());
          }}
        >
          It’s fine
        </Button>
      </div>
    </aside>
  );
}
