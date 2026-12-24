import { useEffect, useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DownloadSimpleIcon,
  LockSimpleIcon,
  LockSimpleOpenIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { ApiError } from "@/lib/mail/client";
import { Button, Confirm } from "@/ui/controls";
import { useMail } from "@/features/mailbox/context";
import { encryptionQueryKey } from "@/lib/encryption/api";
import {
  addContactKey,
  backupRetention,
  beginChangeKey,
  beginEncryption,
  commitChangeKey,
  deleteContactKey,
  DISABLE_PHRASE,
  disableEncryption,
  disablePhraseMatches,
  enableEncryption,
  encryptionStatus,
  exportPrivateKey,
  publicKeyArmor,
  listContactKeys,
  lockMailbox,
  pgpSecret,
  type BeginResult,
  type ChangeKeyBegin,
  type ContactKey,
  type EncryptionStatus,
} from "@/lib/encryption/api";
import { openUnlockPrompt, reportMailboxLocked } from "@/lib/encryption/lock-state";
import {
  CONFIRM_GROUPS,
  confirmGroupsMatch,
  confirmValue,
  mailboxKeyFile,
  mailboxKeyGroups,
  normalizeMailboxKey,
} from "@/lib/encryption/mailbox-key";
import { useAccount, dateLabel, downloadText } from "./context";
import {
  AccountDialog,
  AccountSection,
  CopyButton,
  DialogActions,
  InlineError,
  VerificationFields,
} from "./ui";

type Issued = BeginResult | ChangeKeyBegin;
type Flow = "enable" | "change" | "contact" | "export" | "disable";
type Step = "explain" | "verify" | "save" | "confirm" | "working" | "done";

const OFFLINE_TOOL_SHA256 =
  (typeof process !== "undefined" && process.env.VAEL_DECRYPT_SHA256) || "";

function oldKeyCopy(days: number) {
  return `The new key protects your mailbox from now on. Someone who already had your old key and a copy of an older backup could still read that mail until the backup is gone, within ${days} days.`;
}

function imapClientsWarning(count: number) {
  return count === 1
    ? "1 other mail app uses an app password. It will not be able to read your mail once it is encrypted."
    : `${count} other mail apps use app passwords. They will not be able to read your mail once it is encrypted.`;
}
const titles: Record<Flow, string> = {
  enable: "Turn on the encrypted mailbox",
  change: "Change your mailbox key",
  contact: "Add someone's public key",
  export: "Save your OpenPGP private key",
  disable: "Turn off the encrypted mailbox",
};

const stateLabels: Record<EncryptionStatus["state"], string> = {
  off: "off",
  enabled: "on",
  migrating: "turning on...",
  disabling: "turning off...",
};

function migrateErrorCopy(error: string, direction: "encrypt" | "decrypt") {
  if (error === "locked")
    return direction === "encrypt"
      ? "Paused. Unlock to go on encrypting your mail."
      : "Paused. Unlock to go on making your mail readable again.";
  if (error === "quota_full")
    return "Stopped. Your mailbox is too full. Each message needs room twice while it is saved again. Delete some, then unlock to go on. Your messages are safe.";
  return "Stopped. Your messages are safe. Unlock again to retry, or write to vael-support@vael.email.";
}

function safeFileName(name: string | undefined, fallback: string) {
  const clean = (name || "").replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
  return clean && !clean.startsWith(".") ? clean : fallback;
}

function formatFingerprint(value: string) {
  return (
    value
      .replace(/\s+/g, "")
      .toUpperCase()
      .match(/.{1,4}/g)
      ?.join(" ") ?? value
  );
}

export function MailboxEncryption() {
  const { account } = useAccount(),
    { data } = useMail();
  const client = useQueryClient();
  const status = useQuery({
    queryKey: encryptionQueryKey,
    queryFn: ({ signal }) => encryptionStatus(signal),
    refetchInterval: (q) =>
      q.state.data?.state === "migrating" || q.state.data?.state === "disabling" ? 3000 : false,
    retry: false,
  });
  const [flow, setFlow] = useState<Flow | null>(null),
    [step, setStep] = useState<Step>("verify");
  const [number, setNumber] = useState(""),
    [factor, setFactor] = useState("");
  const [currentKey, setCurrentKey] = useState(""),
    [phrase, setPhrase] = useState("");
  const [issued, setIssued] = useState<Issued | null>(null);
  const [typed, setTyped] = useState<[string, string]>(["", ""]),
    [saved, setSaved] = useState(false),
    [discard, setDiscard] = useState(false);
  const [armor, setArmor] = useState("");
  const [imapAck, setImapAck] = useState(false),
    [doneNote, setDoneNote] = useState("");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const refresh = () => client.invalidateQueries({ queryKey: encryptionQueryKey });
  const lockedHere = !!status.data && status.data.state !== "off" && !status.data.unlocked;
  useEffect(() => {
    if (lockedHere) reportMailboxLocked(false);
  }, [lockedHere]);
  function reset() {
    setFlow(null);
    setStep("verify");
    setNumber("");
    setFactor("");
    setCurrentKey("");
    setPhrase("");
    setIssued(null);
    setTyped(["", ""]);
    setSaved(false);
    setDiscard(false);
    setArmor("");
    setImapAck(false);
    setDoneNote("");
    setError("");
  }
  function open(next: Flow) {
    reset();
    setFlow(next);
    if (next === "disable") setStep("explain");
  }
  function close() {
    if (inFlight.current) return;
    if (issued && (step === "save" || step === "confirm")) {
      setDiscard(true);
      return;
    }
    reset();
  }
  async function run(work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      if (mounted.current)
        setError(
          e instanceof ApiError && e.detail.code === "mailbox_key_invalid"
            ? "That mailbox key was not right. Check it and try again."
            : e instanceof ApiError && e.status === 429
              ? "Too many tries. Wait a little and try again."
              : e instanceof ApiError && e.detail.code === "disable_confirmation_mismatch"
                ? `Type "${DISABLE_PHRASE}" exactly.`
                : e instanceof ApiError && e.detail.code === "mailbox_encryption_migrating"
                  ? "Your mail is still being encrypted. Start again to cancel instead."
                  : (e as Error).message || "We could not make this change. Try again.",
        );
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  if (status.isPending) return null;
  if (status.error)
    return (
      <AccountSection title="Encrypted mailbox" id="setting-mailbox-encryption">
        <InlineError message="We could not check the encrypted mailbox." />
        <Button onClick={() => void status.refetch()}>Try again</Button>
      </AccountSection>
    );
  const s = status.data;
  if (!s) return null;
  const reauthReady = /^[0-9]{16}$/.test(number) && (!account.security.twoFactor || !!factor);
  const groups = issued ? mailboxKeyGroups(issued.key) : [];
  const days = backupRetention(s);
  const imapClients =
    Number.isInteger(s.imapClients) && (s.imapClients as number) > 0
      ? (s.imapClients as number)
      : 0;
  const cancelling = s.state === "migrating";
  const commitDisable = () =>
    run(async () => {
      const normalized = normalizeMailboxKey(currentKey);
      if (!normalized)
        throw new Error("That is not a mailbox key. It has 32 letters and digits in 8 groups.");
      setCurrentKey("");
      await disableEncryption({ accountKey: number, factor }, normalized, phrase, {
        cancel: cancelling,
      });
      if (mounted.current) reset();
      await Promise.all([
        refresh(),
        client.invalidateQueries({ queryKey: ["security-events"] }),
        client.invalidateQueries({ queryKey: ["security-checkup"] }),
      ]);
    });
  const commitEnable = () =>
    run(async () => {
      if (!issued?.grant) return;
      setStep("working");
      try {
        let pgp;
        if (issued.pgpPassphrase) {
          const { generateAccountKey } = await import("@/lib/encryption/pgp");
          pgp = await generateAccountKey(data.mailbox.address, issued.pgpPassphrase);
        }
        await enableEncryption({
          grant: issued.grant,
          confirm: confirmValue(typed),
          pgp,
        });
      } catch (e) {
        if (mounted.current) setStep("confirm");
        throw e;
      }
      if (mounted.current) reset();
      await refresh();
    });
  const commitChange = () =>
    run(async () => {
      if (!issued?.grant) return;
      setStep("working");
      let result;
      try {
        let privateKey: string | undefined;
        if (issued.pgpPassphrase && s.pgp) {
          const [{ relockPrivateKey }, secret] = await Promise.all([
            import("@/lib/encryption/pgp"),
            pgpSecret(),
          ]);
          if (secret.privateKey)
            privateKey = await relockPrivateKey(
              secret.privateKey,
              secret.passphrase,
              issued.pgpPassphrase,
            );
        }
        result = await commitChangeKey({
          grant: issued.grant,
          confirm: confirmValue(typed),
          privateKey,
        });
      } catch (e) {
        if (mounted.current) setStep("confirm");
        throw e;
      }
      if (mounted.current) {
        setIssued(null);
        setTyped(["", ""]);
        setSaved(false);
        setDoneNote(result.oldKeyNote?.trim() || oldKeyCopy(days));
        setStep("done");
      }
      await refresh();
    });
  return (
    <>
      <AccountSection
        title="Encrypted mailbox"
        id="setting-mailbox-encryption"
        description="You do not need it. When on, stored mail needs a key that only you have."
      >
        <EncryptionSwitch
          status={s}
          onTurnOn={() => open("enable")}
          onTurnOff={() => open("disable")}
        />
        {s.state === "off" ? (
          <EncryptionExplainer retentionDays={s.backupRetentionDays} />
        ) : s.state === "disabling" ? (
          <EncryptionDisabling status={s} onAddContact={() => open("contact")} />
        ) : (
          <EncryptionOn
            status={s}
            onChangeKey={() => open("change")}
            onAddContact={() => open("contact")}
            onExport={() => open("export")}
            refresh={refresh}
          />
        )}
      </AccountSection>
      <AccountDialog
        open={!!flow}
        onClose={close}
        title={
          discard
            ? "Close without saving?"
            : flow === "disable" && cancelling
              ? "Cancel the encrypted mailbox"
              : flow
                ? titles[flow]
                : "Encrypted mailbox"
        }
      >
        {discard ? (
          <div className="wm-form">
            <p>
              {flow === "change"
                ? "Nothing has changed. Your old mailbox key keeps working. The new key shown here will not be used."
                : "Nothing has changed. The key shown here will not be used. You can start again."}
            </p>
            <DialogActions>
              <Button onClick={() => setDiscard(false)}>Go back and save it</Button>
              <Button danger onClick={reset}>
                Close without saving
              </Button>
            </DialogActions>
          </div>
        ) : (
          <form
            className="wm-form da-security-form"
            onSubmit={(e) => {
              e.preventDefault();
              e.currentTarget
                .querySelector<HTMLButtonElement>(".da-dialog-actions button.primary")
                ?.click();
            }}
          >
            {flow === "export" && (
              <>
                <p>
                  The file holds your OpenPGP private key. Its password is your mailbox key. GnuPG,
                  Thunderbird or our offline tool can open it and read your mail without VaelMail.
                  Keep it as safe as the mailbox key.
                </p>
                <label>
                  Mailbox key
                  <input
                    name="exportMailboxKey"
                    type="password"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={80}
                    value={currentKey}
                    onChange={(e) => setCurrentKey(e.target.value)}
                    disabled={busy}
                    data-sensitive
                  />
                </label>
              </>
            )}
            {flow === "contact" && (
              <>
                <p>
                  Paste their public key. It starts with &quot;-----BEGIN PGP PUBLIC KEY
                  BLOCK-----&quot;. We use it to encrypt mail to them and to check their signature.
                </p>
                <label>
                  Public key
                  <textarea
                    className="da-armor-input"
                    rows={8}
                    spellCheck={false}
                    autoComplete="off"
                    value={armor}
                    onChange={(e) => setArmor(e.target.value)}
                    disabled={busy}
                  />
                </label>
              </>
            )}
            {flow === "disable" && step === "explain" && (
              <DisableExplainer
                status={s}
                cancelling={cancelling}
                onExport={() => open("export")}
              />
            )}
            {flow === "disable" && step === "verify" && (
              <>
                <div className="da-step-label">
                  Step 2 of 2<span>Confirm it&#39;s you</span>
                </div>
                <p>
                  You need your mailbox key and your account number
                  {account.security.twoFactor ? ", plus a code" : ""}.
                </p>
                <label>
                  Current mailbox key
                  <input
                    name="disableMailboxKey"
                    type="password"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={80}
                    value={currentKey}
                    onChange={(e) => setCurrentKey(e.target.value)}
                    disabled={busy}
                    data-sensitive
                  />
                </label>
                <VerificationFields
                  number={number}
                  factor={factor}
                  onNumber={setNumber}
                  onFactor={setFactor}
                  twoFactor={account.security.twoFactor}
                  busy={busy}
                />
                <label>
                  Type &quot;{DISABLE_PHRASE}&quot; to confirm
                  <input
                    name="disablePhrase"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={80}
                    value={phrase}
                    onChange={(e) => setPhrase(e.target.value)}
                    disabled={busy}
                  />
                </label>
              </>
            )}
            {(flow === "enable" || flow === "change") && step === "verify" && (
              <>
                <div className="da-step-label">
                  Step 1 of 3<span>Confirm it&#39;s you</span>
                </div>
                {flow === "enable" ? (
                  <>
                    <p>
                      Next you see your new mailbox key once. Save it. We never keep it. Your
                      OpenPGP key is made on this computer for your main address only. Your aliases
                      are never on it.
                    </p>
                    {imapClients > 0 && (
                      <>
                        <div className="da-enc-warning" role="note">
                          <WarningIcon size={18} aria-hidden />
                          <p>{imapClientsWarning(imapClients)}</p>
                        </div>
                        <label className="da-checkbox">
                          <input
                            type="checkbox"
                            checked={imapAck}
                            disabled={busy}
                            onChange={(e) => setImapAck(e.target.checked)}
                          />
                          I understand my other mail apps will stop reading my mail
                        </label>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <p>
                      You need your mailbox key. The new one is shown once. It takes over after you
                      confirm you saved it. Other browsers then need the new key.
                    </p>
                    <p className="da-small">{oldKeyCopy(days)}</p>
                    <label>
                      Current mailbox key
                      <input
                        name="currentMailboxKey"
                        type="password"
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={80}
                        value={currentKey}
                        onChange={(e) => setCurrentKey(e.target.value)}
                        disabled={busy}
                        data-sensitive
                      />
                    </label>
                  </>
                )}
                <VerificationFields
                  number={number}
                  factor={factor}
                  onNumber={setNumber}
                  onFactor={setFactor}
                  twoFactor={account.security.twoFactor}
                  busy={busy}
                />
              </>
            )}
            {issued && step === "save" && (
              <>
                <div className="da-step-label">
                  Step 2 of 3<span>Save your mailbox key</span>
                </div>
                <MailboxKeyDisplay groups={groups} />
                <div className="da-inline-actions">
                  <CopyButton value={groups.join("-")} label="Copy key" />
                  <Button
                    onClick={() =>
                      downloadText(
                        "vael-mailbox-key.txt",
                        mailboxKeyFile(issued.key, data.mailbox.address),
                      )
                    }
                  >
                    <DownloadSimpleIcon size={16} aria-hidden />
                    Download as text
                  </Button>
                </div>
                <div className="da-enc-warning" role="note">
                  <WarningIcon size={18} aria-hidden />
                  <p>
                    If you lose this key, your encrypted mail and your OpenPGP private key are gone
                    for good. We keep no copy. Support cannot get it back.
                    {flow === "enable" &&
                      " Older backups still hold readable copies until they are gone," +
                        (s.backupRetentionDays
                          ? " within " + s.backupRetentionDays + " days."
                          : " after our usual backup time.")}
                  </p>
                </div>
              </>
            )}
            {issued && step === "confirm" && (
              <>
                <div className="da-step-label">
                  Step 3 of 3<span>Check you saved it</span>
                </div>
                <p>
                  From your saved copy, type groups {CONFIRM_GROUPS[0]} and {CONFIRM_GROUPS[1]} of
                  your mailbox key.
                </p>
                <div className="da-enc-confirm">
                  {CONFIRM_GROUPS.map((group, i) => (
                    <label key={group}>
                      Group {group}
                      <input
                        name={"group" + group}
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={9}
                        value={typed[i]}
                        onChange={(e) =>
                          setTyped((t) =>
                            i === 0 ? [e.target.value, t[1]] : [t[0], e.target.value],
                          )
                        }
                        disabled={busy}
                        data-sensitive
                      />
                    </label>
                  ))}
                </div>
                <label className="da-checkbox">
                  <input
                    type="checkbox"
                    checked={saved}
                    disabled={busy}
                    onChange={(e) => setSaved(e.target.checked)}
                  />
                  I saved my mailbox key somewhere safe. VaelMail cannot get it back.
                </label>
              </>
            )}
            {step === "working" && (
              <p role="status">
                {flow === "disable"
                  ? "Turning off encryption..."
                  : flow === "enable"
                    ? "Making your OpenPGP key and turning encryption on..."
                    : "Switching to your new mailbox key..."}
              </p>
            )}
            {step === "done" && (
              <>
                <p role="status">
                  Your new mailbox key works now. This computer stays unlocked. Other devices need
                  the new key. Mail apps are disconnected.
                </p>
                <p className="da-small">{doneNote}</p>
              </>
            )}
            <InlineError message={error} />
            <DialogActions>
              <Button disabled={busy} onClick={close}>
                Cancel
              </Button>
              {flow === "export" && (
                <Button
                  primary
                  busy={busy}
                  disabled={!currentKey.trim()}
                  onClick={() =>
                    void run(async () => {
                      const normalized = normalizeMailboxKey(currentKey);
                      setCurrentKey("");
                      if (!normalized)
                        throw new Error(
                          "That is not a mailbox key. It has 32 letters and digits in 8 groups.",
                        );
                      const result = await exportPrivateKey(normalized);
                      downloadText(
                        safeFileName(result.filename, "vael-openpgp-private-key.asc"),
                        result.armored,
                      );
                      if (mounted.current) reset();
                    })
                  }
                >
                  <DownloadSimpleIcon size={16} aria-hidden />
                  Save private key
                </Button>
              )}
              {flow === "contact" && (
                <Button
                  primary
                  busy={busy}
                  disabled={!armor.includes("BEGIN PGP PUBLIC KEY BLOCK")}
                  onClick={() =>
                    void run(async () => {
                      const { inspectPublicKey } = await import("@/lib/encryption/pgp");
                      const key = await inspectPublicKey(armor).catch(() => {
                        throw new Error("That is not an OpenPGP public key.");
                      });
                      await addContactKey(key.armored);
                      if (mounted.current) reset();
                      await client.invalidateQueries({ queryKey: ["contact-keys"] });
                    })
                  }
                >
                  Add key
                </Button>
              )}
              {flow === "disable" && step === "explain" && (
                <Button primary onClick={() => setStep("verify")}>
                  Continue
                </Button>
              )}
              {flow === "disable" && step === "verify" && (
                <Button
                  danger
                  busy={busy}
                  disabled={!reauthReady || !currentKey.trim() || !disablePhraseMatches(phrase)}
                  onClick={() => void commitDisable()}
                >
                  {cancelling ? "Cancel encryption" : "Turn off encryption"}
                </Button>
              )}
              {(flow === "enable" || flow === "change") && step === "verify" && (
                <Button
                  primary
                  busy={busy}
                  disabled={
                    !reauthReady ||
                    (flow === "change" && !currentKey.trim()) ||
                    (flow === "enable" && imapClients > 0 && !imapAck)
                  }
                  onClick={() =>
                    void run(async () => {
                      const reauth = { accountKey: number, factor };
                      if (flow === "enable") {
                        const result = await beginEncryption(reauth);
                        if (mounted.current) setIssued(result);
                      } else {
                        const normalized = normalizeMailboxKey(currentKey);
                        setCurrentKey("");
                        if (!normalized)
                          throw new Error(
                            "That is not a mailbox key. It has 32 letters and digits in 8 groups.",
                          );
                        const result = await beginChangeKey(reauth, normalized);
                        if (!result.grant)
                          throw new Error("We could not start the change. Try again.");
                        if (mounted.current) setIssued(result);
                      }
                      if (mounted.current) {
                        setNumber("");
                        setFactor("");
                        setStep("save");
                      }
                    })
                  }
                >
                  {flow === "enable" ? "Show my mailbox key" : "Make a new key"}
                </Button>
              )}
              {issued && step === "save" && (
                <Button primary onClick={() => setStep("confirm")}>
                  I saved it, continue
                </Button>
              )}
              {issued && step === "confirm" && (
                <Button disabled={busy} onClick={() => setStep("save")}>
                  Show my key again
                </Button>
              )}
              {issued && step === "confirm" && (
                <Button
                  primary
                  busy={busy}
                  disabled={!saved || !confirmGroupsMatch(issued.key, typed)}
                  onClick={() => void (flow === "enable" ? commitEnable() : commitChange())}
                >
                  {flow === "enable" ? "Turn on encryption" : "Use the new key"}
                </Button>
              )}
              {step === "done" && (
                <Button primary onClick={reset}>
                  Done
                </Button>
              )}
            </DialogActions>
          </form>
        )}
      </AccountDialog>
    </>
  );
}

function MailboxKeyDisplay({ groups }: { groups: string[] }) {
  return (
    <ol className="da-mailbox-key" aria-label="Your mailbox key, 8 groups">
      {groups.map((group, i) => (
        <li key={i}>
          <span aria-hidden>{i + 1}</span>
          <code translate="no">{group}</code>
        </li>
      ))}
    </ol>
  );
}

function EncryptionExplainer({
  retentionDays,
  children,
}: {
  retentionDays?: number;
  children?: React.ReactNode;
}) {
  return (
    <div className="da-enc-explainer">
      <details className="da-enc-more">
        <summary>What changes exactly?</summary>
        <div className="da-enc-table-scroll">
          <table className="da-enc-table">
            <caption className="sr-only">What changes when you turn it on</caption>
            <thead>
              <tr>
                <th scope="col">What</th>
                <th scope="col">Today</th>
                <th scope="col">Encrypted</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Stored mail and backups</th>
                <td>Our servers and staff can read it</td>
                <td>Locked with a key only you have</td>
              </tr>
              <tr>
                <th scope="row">Subjects, senders and first lines</th>
                <td>Stored readable</td>
                <td>Locked. They need your key</td>
              </tr>
              <tr>
                <th scope="row">Mail as it arrives</th>
                <td>Our server sees it</td>
                <td>Our server still sees it, then locks it</td>
              </tr>
              <tr>
                <th scope="row">While you are signed in and unlocked</th>
                <td>The server reads mail to show it to you</td>
                <td>The same. The server opens it to show it</td>
              </tr>
              <tr>
                <th scope="row">OpenPGP mail in this webmail</th>
                <td>Not available</td>
                <td>End-to-end, only on your own devices</td>
              </tr>
              <tr>
                <th scope="row">OpenPGP without JavaScript</th>
                <td>Not available</td>
                <td>Done on our server for that page. The page says so</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="da-enc-points">
          <li>
            You see your mailbox key once. If you lose it, your encrypted mail is gone for good.
            Support cannot help.
          </li>
          <li>After signing in you unlock with the key. New mail still arrives while locked.</li>
          <li>
            Older backups keep readable copies until they are gone
            {retentionDays ? ", within " + retentionDays + " days" : ""}.
          </li>
          <li>Your OpenPGP key holds only your main address. Aliases are never linked to it.</li>
          <li>
            VaelMask cannot read codes from an encrypted mailbox. @vaelmail_bot can read it only
            while you keep it unlocked there.
          </li>
          <li>
            You can turn it off later with your mailbox key, account number and a code. Mail is then
            readable again and the OpenPGP key is deleted.
          </li>
        </ul>
      </details>
      {children}
    </div>
  );
}

function EncryptionSwitch({
  status,
  onTurnOn,
  onTurnOff,
}: {
  status: EncryptionStatus;
  onTurnOn: () => void;
  onTurnOff: () => void;
}) {
  const id = useId();
  const on = status.state !== "off";
  const detail =
    status.state === "off"
      ? "Off. VaelMail servers can read your stored mail. On, stored mail needs your key. If you lose the key, the mail is gone for good."
      : status.state === "enabled"
        ? "Stored mail is locked with your mailbox key. Turning it off needs that key and your account number."
        : status.state === "migrating"
          ? "Your mail is being encrypted. Turning it off now cancels that."
          : "Your mail is being made readable again. This cannot be stopped. You can turn encryption on later with a new key.";
  return (
    <div className="da-setting-row da-enc-switch">
      <div>
        <h3 id={id + "-label"}>Encrypted mailbox: {stateLabels[status.state]}</h3>
        <p id={id + "-detail"}>{detail}</p>
      </div>
      <input
        className="wm-switch"
        type="checkbox"
        role="switch"
        aria-labelledby={id + "-label"}
        aria-describedby={id + "-detail"}
        checked={on}
        disabled={status.state === "disabling"}
        onChange={() => (on ? onTurnOff() : onTurnOn())}
      />
    </div>
  );
}

function DisableExplainer({
  status,
  cancelling,
  onExport,
}: {
  status: EncryptionStatus;
  cancelling: boolean;
  onExport: () => void;
}) {
  return (
    <>
      <div className="da-step-label">
        Step 1 of 2<span>What changes</span>
      </div>
      <p>
        {cancelling
          ? "Your mail is still being encrypted. Cancelling stops that and turns encryption off:"
          : "When you turn it off:"}
      </p>
      <ul className="da-enc-points">
        <li>
          Our servers can read your mail again, with subjects, people and first lines. So can new
          backups.
        </li>
        <li>
          Your OpenPGP key is deleted. People cannot send you new OpenPGP mail. Old OpenPGP messages
          need a saved copy of the key.
        </li>
        <li>Your mailbox key stops working. Turning it on again gives you a new one.</li>
        <li>Mail apps disconnect and come back by themselves.</li>
        <li>
          Your mail is saved again in the background. Keep a browser unlocked until it is done.
          Nothing is deleted before the new copy is checked.
        </li>
      </ul>
      {status.pgp && (
        <div className="da-setting-row">
          <div>
            <h3>Save your OpenPGP private key first</h3>
            <p>
              {status.unlocked
                ? "You need it to read the OpenPGP mail you already have."
                : "Unlock this computer to save it first."}
            </p>
          </div>
          <Button disabled={!status.unlocked} onClick={onExport}>
            <DownloadSimpleIcon size={16} aria-hidden />
            Save my private key
          </Button>
        </div>
      )}
    </>
  );
}

function EncryptionDisabling({
  status,
  onAddContact,
}: {
  status: EncryptionStatus;
  onAddContact: () => void;
}) {
  const id = useId();
  const { total, done } = status.migrate || { total: 0, done: 0 };
  const error = status.migrate?.error;
  return (
    <>
      <div className="da-enc-progress" aria-labelledby={id + "-progress"}>
        <p id={id + "-progress"} role="status">
          {error
            ? migrateErrorCopy(error, "decrypt")
            : total
              ? `${done} of ${total} messages made readable again`
              : "Getting ready..."}
        </p>
        <progress
          value={Math.min(done, total)}
          max={Math.max(1, total)}
          aria-label="Mail made readable again"
          aria-valuetext={`${done} of ${total} messages`}
        />
        {!status.unlocked ? (
          <>
            <p className="da-small">
              This computer is locked. Unlock with your mailbox key to go on and to read the rest.
            </p>
            <Button primary onClick={openUnlockPrompt}>
              <LockSimpleOpenIcon size={16} aria-hidden />
              Unlock to continue
            </Button>
          </>
        ) : (
          error &&
          error !== "locked" && <Button onClick={openUnlockPrompt}>Unlock and try again</Button>
        )}
      </div>
      <ContactKeys onAdd={onAddContact} />
    </>
  );
}

function EncryptionOn({
  status,
  onChangeKey,
  onAddContact,
  onExport,
  refresh,
}: {
  status: EncryptionStatus;
  onChangeKey: () => void;
  onAddContact: () => void;
  onExport: () => void;
  refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [downloading, setDownloading] = useState(false),
    [error, setError] = useState("");
  const id = useId();
  const migrating = status.state === "migrating";
  const { total, done } = status.migrate || { total: 0, done: 0 };
  const migrateError = status.migrate?.error;
  return (
    <>
      <div className="da-setting-row">
        <div>
          <h3>
            {migrating ? "Encrypting your mail" : "This computer"}{" "}
            <span className={"da-status-pill" + (status.unlocked ? " enabled" : "")}>
              {status.unlocked ? (
                <LockSimpleOpenIcon size={13} aria-hidden />
              ) : (
                <LockSimpleIcon size={13} aria-hidden />
              )}
              {status.unlocked ? "Unlocked" : "Locked"}
            </span>
          </h3>
          <p>
            {status.unlocked
              ? "This computer can read your mail. Lock it when you walk away."
              : "Your mail stays locked until you unlock it with your mailbox key."}
          </p>
        </div>
        {status.unlocked ? (
          <Button
            busy={busy}
            onClick={() => {
              setBusy(true);
              setError("");
              void lockMailbox()
                .then(refresh)
                .catch((e) => setError((e as Error).message || "We could not lock it. Try again."))
                .finally(() => setBusy(false));
            }}
          >
            <LockSimpleIcon size={16} aria-hidden />
            Lock now
          </Button>
        ) : (
          <Button primary onClick={openUnlockPrompt}>
            <LockSimpleOpenIcon size={16} aria-hidden />
            Unlock
          </Button>
        )}
      </div>
      {migrating && (
        <div className="da-enc-progress" aria-labelledby={id + "-progress"}>
          <p id={id + "-progress"}>
            {migrateError
              ? migrateErrorCopy(migrateError, "encrypt")
              : total
                ? `${done} of ${total} messages encrypted`
                : "Getting ready..."}
          </p>
          <progress
            value={Math.min(done, total)}
            max={Math.max(1, total)}
            aria-label="Mail encrypted"
            aria-valuetext={`${done} of ${total} messages encrypted`}
          />
          {migrateError === "locked" && (
            <Button onClick={openUnlockPrompt}>Unlock to continue</Button>
          )}
        </div>
      )}
      <InlineError message={error} />
      <div className="da-setting-row">
        <div>
          <h3>Change mailbox key</h3>
          <p>
            You need your current key and account number. Save the new key the same way.{" "}
            {oldKeyCopy(backupRetention(status))}
          </p>
        </div>
        <Button disabled={!status.unlocked} onClick={onChangeKey}>
          Change key
        </Button>
      </div>
      {status.pgp && (
        <div className="da-setting-row">
          <div>
            <h3>Your OpenPGP key</h3>
            <p>
              People can find it by your main address and send you encrypted mail. Aliases are not
              on it. The private part is locked with your mailbox key.
            </p>
            <code className="da-fingerprint" translate="no">
              {formatFingerprint(status.pgp.fingerprint)}
            </code>
          </div>
          <div className="da-inline-actions">
            <Button
              busy={downloading}
              onClick={() => {
                setDownloading(true);
                setError("");
                void publicKeyArmor()
                  .catch(() => ({
                    armored: status.pgp!.publicKey,
                    fingerprint: status.pgp!.fingerprint,
                  }))
                  .then((key) => {
                    if (!key.armored) throw new Error("The public key is not available.");
                    downloadText("vael-openpgp-public-key.asc", key.armored);
                  })
                  .catch((e) => setError((e as Error).message))
                  .finally(() => setDownloading(false));
              }}
            >
              <DownloadSimpleIcon size={16} aria-hidden />
              Download public key
            </Button>
            <Button onClick={onExport}>Save my private key</Button>
          </div>
        </div>
      )}
      {status.pgp && (
        <div className="da-setting-row">
          <div>
            <h3>Offline reading tool</h3>
            <p>
              One file that opens your downloaded mail with your private key, on your own computer.
              Download it and open it from there.
            </p>
            {OFFLINE_TOOL_SHA256 && (
              <p className="da-small">
                Before opening the file, check that its SHA-256 is{" "}
                <code className="da-fingerprint" translate="no">
                  {OFFLINE_TOOL_SHA256}
                </code>{" "}
                (for example with <code>shasum -a 256 vael-decrypt.html</code>).
              </p>
            )}
          </div>
          <a className="wm-button" href="/tools/vael-decrypt.html" download="vael-decrypt.html">
            <DownloadSimpleIcon size={16} aria-hidden />
            Download the tool
          </a>
        </div>
      )}
      <ContactKeys onAdd={onAddContact} />
    </>
  );
}

function ContactKeys({ onAdd }: { onAdd: () => void }) {
  const client = useQueryClient();
  const keys = useQuery({
    queryKey: ["contact-keys"],
    queryFn: ({ signal }) => listContactKeys(signal),
    retry: false,
  });
  return (
    <div className="da-enc-contacts">
      <div className="da-setting-row">
        <div>
          <h3>Other people&apos;s keys</h3>
          <p>Public keys you added yourself. VaelMail also finds keys on its own.</p>
        </div>
        <Button onClick={onAdd}>Add a key</Button>
      </div>
      {keys.isPending && (
        <p className="da-muted" role="status">
          Loading keys...
        </p>
      )}
      {keys.error && <InlineError message="We could not load the keys." />}
      {keys.data && !keys.data.length && (
        <p className="da-empty-message">
          No keys yet. Add one to send encrypted mail to someone outside VaelMail.
        </p>
      )}
      {keys.data?.map((key: ContactKey) => (
        <div className="da-setting-row" key={key.id}>
          <div>
            <h3 data-sensitive>{key.email}</h3>
            <p>
              <code className="da-fingerprint" translate="no">
                {formatFingerprint(key.fingerprint)}
              </code>
              {key.createdAt ? ". Added " + dateLabel(key.createdAt) : ""}
            </p>
          </div>
          <Confirm
            title={`Remove the key for ${key.email}?`}
            description="Mail to them is no longer encrypted with this key, unless VaelMail finds it again."
            confirm="Remove key"
            trigger={(open) => <Button onClick={open}>Remove</Button>}
            action={async () => {
              await deleteContactKey(key.id);
              await client.invalidateQueries({ queryKey: ["contact-keys"] });
            }}
          />
        </div>
      ))}
    </div>
  );
}
