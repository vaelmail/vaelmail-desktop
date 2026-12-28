import { useEffect, useState } from "react";
import { useMail } from "@/features/mailbox/context";
import { ShortcutHelp } from "@/features/mail/shortcut-help";
import { Button, Modal } from "@/ui/controls";
import { openHref } from "./store";

export function ShortcutsDialog() {
  const { data } = useMail();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("vael:shortcuts", show);
    return () => window.removeEventListener("vael:shortcuts", show);
  }, []);
  return (
    <Modal
      wide
      open={open}
      onClose={() => setOpen(false)}
      title="Keyboard shortcuts"
      description={
        data.mailbox.settings.shortcuts
          ? "Single keys do nothing while you type."
          : "Single-key shortcuts are turned off in Settings."
      }
    >
      <ShortcutHelp />
      <div className="wm-modal-actions">
        <Button
          onClick={() => {
            setOpen(false);
            void openHref("/webmail/settings/general?control=setting-keyboard-shortcuts");
          }}
        >
          Shortcut settings
        </Button>
        <Button primary onClick={() => setOpen(false)}>
          Done
        </Button>
      </div>
    </Modal>
  );
}
