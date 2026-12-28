import { useState } from "react";
import { toast } from "sonner";
import { copyText } from "@/lib/copy-text";
import { api } from "@/lib/mail/client";
import type { Mailbox } from "@/lib/mail/types";
import { Button } from "@/ui/controls";

const newFor = 7 * 86_400_000;

export const isFirstInbox = (mailbox: Mailbox, total: number, now = Date.now()) =>
  total < 3 && now - Date.parse(mailbox.createdAt) < newFor;

export function FirstInbox({ address, real }: { address: string; real: boolean }) {
  const [copied, setCopied] = useState(false),
    [asked, setAsked] = useState<"no" | "busy" | "sent">("no");
  async function copy() {
    try {
      await copyText(address);
      setCopied(true);
    } catch {
      toast.error("We could not copy it. Select the address and copy it yourself.");
    }
  }
  async function test() {
    setAsked("busy");
    try {
      if (real) await api("/api/account", "POST", { action: "test-mail" });
      setAsked("sent");
    } catch (error) {
      setAsked("no");
      toast.error(error instanceof Error ? error.message : "That didn’t work. Try again.");
    }
  }
  return (
    <section className="wm-first" aria-labelledby="first-inbox">
      <h2 id="first-inbox">This is your address</h2>
      <p className="wm-first-address" translate="no">
        {address}
      </p>
      <div className="wm-row">
        <Button onClick={() => void copy()}>{copied ? "Copied" : "Copy address"}</Button>
        <Button onClick={() => void test()} disabled={asked !== "no"}>
          {asked === "sent" ? "On its way" : asked === "busy" ? "Sending…" : "Send me a test mail"}
        </Button>
      </div>
      <p className="wm-muted" role="status">
        {asked === "sent"
          ? "It comes from our own server and arrives in a few seconds."
          : "Give it to a website or a friend. What they send shows up here."}
      </p>
    </section>
  );
}
