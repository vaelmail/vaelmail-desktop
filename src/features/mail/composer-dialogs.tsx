import type { SendPreparation } from "@/lib/mail/types";
import { Button, Modal } from "@/ui/controls";
import { useState } from "react";
import { linkAddress } from "./compose-text";
import { localInputValue, sendLaterChoices } from "@/lib/mail/date";

type Choices = Record<string, "original" | "remove">;

export function AttachmentReminderModal({
  open,
  onReturn,
  onAdd,
  onSendAnyway,
}: {
  open: boolean;
  onReturn: () => void;
  onAdd: () => void;
  onSendAnyway: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onReturn}
      title="Did you mean to attach a file?"
      description="Your message mentions a file, but none is attached."
    >
      <div className="wm-modal-actions">
        <Button primary onClick={onAdd}>
          Add a file
        </Button>
        <Button onClick={onSendAnyway}>Send without</Button>
      </div>
    </Modal>
  );
}

export function UpgradeModal({
  open,
  onClose,
  onUpgrade,
}: {
  open: boolean;
  onClose: () => void;
  onUpgrade: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sending needs Plus"
      description="Free receives mail. Plus also sends it, holds 1 GB, and adds more addresses and your own domains. Your draft stays saved."
    >
      <div className="wm-modal-actions">
        <Button onClick={onClose}>Keep draft</Button>
        <Button primary onClick={onUpgrade}>
          Get Plus (€5 a month)
        </Button>
      </div>
    </Modal>
  );
}

export function PreparationModal({
  prompt,
  choices,
  setChoices,
  onCancel,
  onContinue,
}: {
  prompt: SendPreparation | null;
  choices: Choices;
  setChoices: (update: (old: Choices) => Choices) => void;
  onCancel: () => void;
  onContinue: () => void;
}) {
  return (
    <Modal
      open={!!prompt}
      onClose={onCancel}
      title="Some files need your choice"
      description="We could not remove the hidden details from these files. Choose what to do with each one."
    >
      {prompt?.files
        .filter((f) => f.status === "original-required")
        .map((f) => (
          <fieldset key={f.id} className="wm-metadata-choice">
            <legend>{f.name}</legend>
            <p className="wm-muted">{f.reason}</p>
            <label>
              <input
                type="radio"
                name={f.id}
                checked={choices[f.id] === "remove"}
                onChange={() => setChoices((old) => ({ ...old, [f.id]: "remove" }))}
              />
              Leave this file out
            </label>
            <label>
              <input
                type="radio"
                name={f.id}
                checked={choices[f.id] === "original"}
                onChange={() => setChoices((old) => ({ ...old, [f.id]: "original" }))}
              />
              Send it as it is. Hidden details may stay.
            </label>
          </fieldset>
        ))}
      <div className="wm-modal-actions">
        <Button onClick={onCancel}>Back to message</Button>
        <Button
          primary
          disabled={prompt?.files.some((f) => f.status === "original-required" && !choices[f.id])}
          onClick={onContinue}
        >
          Continue
        </Button>
      </div>
    </Modal>
  );
}

export function ScheduleModal({
  open,
  onClose,
  sendAt,
  setSendAt,
  sending,
  production,
  onSchedule,
}: {
  open: boolean;
  onClose: () => void;
  sendAt: string;
  setSendAt: (value: string) => void;
  sending: boolean;
  production: boolean;
  onSchedule: () => void;
}) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Send later"
      description={"Pick a time. Times are for " + zone.replace(/_/g, " ") + "."}
    >
      <div className="wm-form">
        <div className="vx-time-choices">
          {open &&
            sendLaterChoices().map((choice) => (
              <Button
                key={choice.label}
                aria-pressed={sendAt === localInputValue(choice.at)}
                onClick={() => setSendAt(localInputValue(choice.at))}
              >
                {choice.label}
              </Button>
            ))}
        </div>
        <label>
          Or choose a time
          <input
            type="datetime-local"
            min={open ? localInputValue(new Date()) : undefined}
            value={sendAt}
            onChange={(e) => setSendAt(e.target.value)}
          />
        </label>
        <p className="wm-muted">
          {production
            ? "We send it at that time. Your Plus plan must still be active then."
            : "In the demo it is delivered the next time you visit."}
        </p>
        <Button primary busy={sending} disabled={!sendAt} onClick={onSchedule}>
          Schedule message
        </Button>
      </div>
    </Modal>
  );
}

export function LinkModal({
  open,
  onClose,
  url,
  setUrl,
  onSubmit,
  onRemove,
}: {
  open: boolean;
  onClose: () => void;
  url: string;
  setUrl: (value: string) => void;
  onSubmit: (href: string) => void;
  onRemove?: () => void;
}) {
  const [problem, setProblem] = useState("");
  return (
    <Modal open={open} onClose={onClose} title={onRemove ? "Change link" : "Add a link"}>
      <form
        className="wm-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const href = linkAddress(url);
          if (!href) {
            setProblem("That is not a web address. Try example.com.");
            return;
          }
          setProblem("");
          onSubmit(href);
        }}
      >
        <label>
          Web address
          <input
            type="text"
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={!!problem}
            value={url}
            onChange={(e) => {
              setProblem("");
              setUrl(e.target.value);
            }}
            placeholder="example.com"
          />
        </label>
        {problem && (
          <p className="wm-field-error" role="alert">
            {problem}
          </p>
        )}
        <Button primary type="submit">
          {onRemove ? "Save link" : "Add link"}
        </Button>
        {onRemove && <Button onClick={onRemove}>Remove link</Button>}
      </form>
    </Modal>
  );
}

export function RecoveredDraftModal({
  open,
  onUseServer,
  onRestore,
}: {
  open: boolean;
  onUseServer: () => void;
  onRestore: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={() => {}}
      title="We found words you had not saved"
      description="They were kept on this device when the connection dropped."
    >
      <div className="wm-modal-actions">
        <Button onClick={onUseServer}>Keep the saved copy</Button>
        <Button primary onClick={onRestore}>
          Bring back what I typed
        </Button>
      </div>
    </Modal>
  );
}

export function ConflictModal({
  open,
  onLoadSaved,
  onSaveCopy,
}: {
  open: boolean;
  onLoadSaved: () => void;
  onSaveCopy: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={() => {}}
      title="This message was also changed on another device or tab"
      description="Keep the saved copy, or keep your words as a second draft."
    >
      <div className="wm-modal-actions">
        <Button onClick={onLoadSaved}>Keep the saved copy</Button>
        <Button primary onClick={onSaveCopy}>
          Save mine as a second draft
        </Button>
      </div>
    </Modal>
  );
}
