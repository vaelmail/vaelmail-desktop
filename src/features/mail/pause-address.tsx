import { useState } from "react";
import { toast } from "sonner";
import { useMail } from "@/features/mailbox/context";
import type { Alias } from "@/lib/mail/types";
import { Button, Modal } from "@/ui/controls";

export function useAddressSwitch() {
  const { request, refresh } = useMail();
  return async (alias: Alias, enabled: boolean) => {
    await request(`aliases/${alias.id}`, "PATCH", { ...alias, enabled, closesAt: null });
    await refresh();
    toast.success(alias.address + (enabled ? " receives mail again" : " is paused"));
  };
}

export function PauseAddress({ alias, onClose }: { alias: Alias | null; onClose: () => void }) {
  const { data } = useMail();
  const change = useAddressSwitch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const users = alias
    ? data.resources.services
        .filter((service) => service.aliasIds.includes(alias.id))
        .map((service) => service.name)
        .join(", ")
    : "";
  const close = () => {
    if (busy) return;
    setError("");
    onClose();
  };

  return (
    <Modal
      open={!!alias}
      onClose={close}
      title={`Pause ${alias?.address ?? "this address"}?`}
      description="New mail to it goes back to the sender. Mail you already have stays. You can turn it on again at any time."
    >
      {users && <p>{users} uses this address.</p>}
      {error && (
        <p className="wm-field-error" role="alert">
          {error}
        </p>
      )}
      <div className="wm-modal-actions">
        <Button disabled={busy} onClick={close}>
          Cancel
        </Button>
        <Button
          primary
          busy={busy}
          onClick={() => {
            if (!alias) return;
            setBusy(true);
            setError("");
            void change(alias, false)
              .then(onClose)
              .catch((failure: Error) => setError(failure.message))
              .finally(() => setBusy(false));
          }}
        >
          Pause this address
        </Button>
      </div>
    </Modal>
  );
}
