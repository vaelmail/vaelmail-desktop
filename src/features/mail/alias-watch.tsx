import { useQuery } from "@tanstack/react-query";
import { secondSender, sendersOf } from "@/lib/mail/alias-senders";
import { api } from "@/lib/mail/client";
import { useSmallStore } from "@/lib/use-small-store";
import type { AliasSenders } from "@/lib/mail/types";
import { useMail } from "@/features/mailbox/context";
import { Button } from "@/ui/controls";

const fineKey = "vael:senders-fine";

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

export function SecondSender({
  to,
  from,
  onPause,
}: {
  to: string;
  from: string;
  onPause: () => void;
}) {
  const { data } = useMail();
  const alias = data.resources.aliases.find((item) => item.address === to.toLowerCase());
  const list = useAliasSenders(!!alias);
  const [stored, setStored] = useSmallStore(fineKey, "[]");
  const fine = JSON.parse(stored) as string[];
  const domain = from.split("@").at(-1) ?? "",
    key = to.toLowerCase() + " " + domain;
  const text = alias ? secondSender(sendersOf(list, to), domain) : null;
  if (!alias || !text || fine.includes(key)) return null;
  return (
    <aside className="wm-notice wm-second-sender" aria-label="Another sender">
      <p>
        <strong>Somebody new has this address.</strong> {text} Some companies send from more than
        one name. If you do not know this one, pause the address and its mail stops.
      </p>
      <span className="wm-row">
        {alias.enabled ? (
          <Button onClick={onPause}>Pause this address</Button>
        ) : (
          <span role="status">This address is paused.</span>
        )}
        <Button onClick={() => setStored(JSON.stringify([...fine.slice(-200), key]))}>
          It is fine
        </Button>
      </span>
    </aside>
  );
}
