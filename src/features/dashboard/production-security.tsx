import { useSession } from "@/app/session";
import { answerLost, numberChangeUnsure } from "@/lib/number-change";
import { NumberCheck } from "./number-check";
import { ConnectedApps } from "./connected-apps";
import { Passkeys } from "./passkeys";
import { MailboxEncryption } from "./mailbox-encryption";
import { PanicLock, SecurityEvents } from "./security-events";
import { AppLink as NextLink } from "@/shell/app-link";
import Image from "@/ui/image";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { encryptionQueryKey } from "@/lib/encryption/api";
import { encryptionStatus } from "@/lib/encryption/api";
import {
  ArrowRightIcon,
  DownloadSimpleIcon,
  ListChecksIcon,
  ShieldCheckIcon,
} from "@phosphor-icons/react";
import { VaelSelect } from "@/ui/select";
import { Button } from "@/ui/controls";
import { api, recovery } from "@/lib/mail/client";
import { useMail } from "@/features/mailbox/context";
import { useAccount, dateLabel, downloadText } from "./context";
import { saveOpenDrafts } from "@/lib/workspace-navigation";
import {
  AccountDialog,
  AccountSection,
  CopyButton,
  DialogActions,
  InlineError,
  SecretValue,
  VerificationFields,
  digits,
  digitCount,
} from "./ui";

type Credential = {
  id: string;
  login: string;
  label: string;
  scope: string;
  revoked_at: string | null;
  created_at: string;
  last_used_at?: string | null;
};
type Setup = { grant: string; secret: string; qr: string };
type Rotation = { grant: string; accountKey: string };
type Flow =
  | "enable"
  | "disable"
  | "replace"
  | "rotate"
  | "credential"
  | "codes"
  | "issued"
  | "revoke"
  | "session"
  | "telegram";
const scopeLabels: Record<string, string> = {
  both: "Read and send",
  imap: "Read only",
  smtp: "Send only",
};
function sessionName(session: { name: string; current: boolean }) {
  if (session.current) return "This computer";
  return session.name === "telegram" ? "Telegram" : "Another browser";
}
function recoveryFile(codes: string[]) {
  const made = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
  return (
    "VaelMail backup codes, made " +
    made +
    ".\nEach works once. You also need your account number.\nOlder sets no longer work.\n\n" +
    codes.join("\n") +
    "\n"
  );
}
const titles: Record<Flow, string> = {
  enable: "Set up two-step sign-in",
  disable: "Turn off the authenticator app?",
  replace: "Make new backup codes?",
  rotate: "Replace account number",
  credential: "Use VaelMail in a mail app",
  codes: "Save your backup codes",
  issued: "Save your app password",
  revoke: "Remove this app password?",
  session: "Sign out that browser?",
  telegram: "Connect Telegram",
};
export function ProductionSecurity() {
  const { account } = useAccount(),
    { refresh, data } = useMail();
  const encryption = useQuery({
    queryKey: encryptionQueryKey,
    queryFn: ({ signal }) => encryptionStatus(signal),
    retry: false,
  });
  const mailboxEncrypted = !!encryption.data && encryption.data.state !== "off";
  const [flow, setFlow] = useState<Flow | null>(null);
  const [number, setNumber] = useState(""),
    [factor, setFactor] = useState("");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const [setup, setSetup] = useState<Setup | null>(null),
    [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[]>([]),
    [saved, setSaved] = useState(false),
    [discard, setDiscard] = useState(false);
  const [rotation, setRotation] = useState<Rotation | null>(null),
    [proof, setProof] = useState("");
  const [rotationSent, setRotationSent] = useState(false);
  const [fromSetup, setFromSetup] = useState(false);
  const [label, setLabel] = useState(""),
    [scope, setScope] = useState("both");
  const [issued, setIssued] = useState<{
    login: string;
    secret: string;
  } | null>(null);
  const [target, setTarget] = useState<{ id: string; label: string } | null>(null);
  const [telegram, setTelegram] = useState<{
    url: string;
    expiresAt: string;
  } | null>(null);
  const [credentials, setCredentials] = useState<Credential[]>([]),
    [credentialsLoading, setCredentialsLoading] = useState(true),
    [credentialsError, setCredentialsError] = useState("");
  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController();
    void api<Credential[]>("/api/account/credentials", "GET", undefined, undefined, abort.signal)
      .then((values) => {
        if (!abort.signal.aborted) setCredentials(values);
      })
      .catch((e) => {
        if (!abort.signal.aborted) setCredentialsError(e.message);
      })
      .finally(() => {
        if (!abort.signal.aborted) setCredentialsLoading(false);
      });
    return () => {
      mounted.current = false;
      abort.abort();
    };
  }, []);
  async function load() {
    setCredentialsLoading(true);
    setCredentialsError("");
    try {
      const values = await api<Credential[]>("/api/account/credentials");
      if (mounted.current) setCredentials(values);
    } catch (e) {
      if (mounted.current) setCredentialsError((e as Error).message);
    } finally {
      if (mounted.current) setCredentialsLoading(false);
    }
  }
  function reset() {
    setFlow(null);
    setNumber("");
    setFactor("");
    setError("");
    setSetup(null);
    setCode("");
    setCodes([]);
    setRotation(null);
    setRotationSent(false);
    setProof("");
    setSaved(false);
    setIssued(null);
    setTarget(null);
    setTelegram(null);
    setLabel("");
    setScope("both");
    setDiscard(false);
  }
  function open(next: Flow, value?: { id: string; label: string }) {
    reset();
    setFlow(next);
    setTarget(value ?? null);
    setFromSetup(next === "enable");
  }
  function close() {
    if (inFlight.current) return;
    if (!saved && (flow === "codes" || flow === "issued" || !!rotation)) {
      setDiscard(true);
      return;
    }
    reset();
  }
  async function perform<T>(action: string, extra: object = {}): Promise<T> {
    return api<T>("/api/account", "POST", {
      action,
      accountKey: number,
      ...(factor ? { factor } : {}),
      ...extra,
    });
  }
  async function sync() {
    try {
      await refresh();
    } catch {
      if (mounted.current)
        setError("The change was saved. Save what you see here, then reload the page.");
    }
  }
  async function run(work: () => Promise<void>, generatesSecret = false, rotationCommit = false) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      if (mounted.current) {
        const uncertain = (generatesSecret || rotationCommit) && answerLost(e);
        if (rotationCommit) setRotationSent(uncertain);
        setError(
          uncertain && rotationCommit
            ? numberChangeUnsure
            : uncertain
              ? "We lost the connection. The change may have been made. Reload this page and check before you try again." +
                (flow === "replace"
                  ? " Your old codes may no longer work. If you have no new ones, make them again."
                  : "")
              : (e as Error).message || "We could not make this change. Try again.",
        );
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const needsVerification =
    flow === "disable" ||
    flow === "replace" ||
    flow === "credential" ||
    flow === "enable" ||
    flow === "rotate" ||
    (flow === "telegram" && !telegram);
  return (
    <>
      <div className="da-wrong">
        <strong>Something wrong?</strong>
        <NextLink className="wm-button" href="/dashboard/security?control=setting-panic-lock">
          Lock everything
        </NextLink>
      </div>
      <div className="da-security-summary">
        <ShieldCheckIcon size={22} aria-hidden />
        <div>
          <strong>
            {account.security.twoFactor ? "Two-step sign-in is on" : "Add a second lock"}
          </strong>
          <p>
            {account.security.twoFactor
              ? "Keep your account number and backup codes somewhere safe."
              : "A code from your phone protects you if someone learns your account number."}
          </p>
        </div>
        <span className={"da-status-pill" + (account.security.twoFactor ? " enabled" : "")}>
          {account.security.twoFactor ? "On" : "Off"}
        </span>
      </div>
      <NextLink className="da-task-row" href="/dashboard/checkup">
        <span className="da-task-icon">
          <ListChecksIcon size={20} aria-hidden />
        </span>
        <div>
          <h3>Security checkup</h3>
          <p>Sign-in, browsers and encryption in one list.</p>
        </div>
        <ArrowRightIcon size={18} aria-hidden />
      </NextLink>
      <AccountSection
        title="Two-step sign-in"
        id="setting-two-factor-authentication"
        description="A second step when you sign in."
      >
        <div className="da-setting-row">
          <div>
            <h3>Authenticator app</h3>
            <p>
              {(account.security.totp ?? account.security.twoFactor)
                ? "You enter a code from your phone when you sign in."
                : "Scan a square code with an app on your phone, then save your backup codes."}
            </p>
          </div>
          <Button
            primary={!(account.security.totp ?? account.security.twoFactor)}
            onClick={() =>
              open((account.security.totp ?? account.security.twoFactor) ? "disable" : "enable")
            }
          >
            {(account.security.totp ?? account.security.twoFactor)
              ? "Turn off the app"
              : "Set up the app"}
          </Button>
        </div>
        {account.security.twoFactor && (
          <div className="da-setting-row" id="setting-recovery-codes" tabIndex={-1}>
            <div>
              <h3>Backup codes</h3>
              <p>
                {account.security.recoveryCount === 1
                  ? "1 code"
                  : account.security.recoveryCount + " codes"}{" "}
                left. Each one works once instead of a code from your app. You still need your
                account number.
              </p>
            </div>
            <Button onClick={() => open("replace")}>Make new codes</Button>
          </div>
        )}
      </AccountSection>
      <AccountSection
        title="Check your saved copy"
        id="setting-check-number"
        description="Find out now if what you wrote down is right, not on the day you need it."
      >
        <NumberCheck hasCodes={account.security.recoveryCount > 0} real />
      </AccountSection>
      <Passkeys />
      <AccountSection
        title="Account number"
        id="setting-account-key"
        description="This number is the key to your account. We cannot show it or get it back."
      >
        <div className="da-setting-row">
          <div>
            <h3>Replace your account number</h3>
            <p>
              This signs out every browser and removes every app password. It happens only after you
              save the new number.
            </p>
            {account.security.keyChangedAt && (
              <p className="da-small">Changed {dateLabel(account.security.keyChangedAt)}</p>
            )}
          </div>
          <Button onClick={() => open("rotate")}>Replace number</Button>
        </div>
      </AccountSection>
      <AccountSection
        title="Where you are signed in"
        id="setting-sessions"
        description="Browsers and apps that can open your account right now."
      >
        {account.sessions.map((s) => (
          <div className="da-setting-row" key={s.id}>
            <div>
              <h3 data-sensitive>{sessionName(s)}</h3>
              <p>Last used {dateLabel(s.lastActive)}</p>
            </div>
            {!s.current && (
              <Button onClick={() => open("session", { id: s.id, label: sessionName(s) })}>
                Sign out
              </Button>
            )}
          </div>
        ))}
      </AccountSection>
      <ConnectedApps />
      <AccountSection
        title="Telegram"
        id="setting-telegram"
        description="Read and send mail and manage aliases in @vaelmail_bot."
      >
        <div className="da-setting-row">
          <div>
            <h3>Sign in to the bot</h3>
            <p>You get a link that works once. Your account number never goes to Telegram.</p>
          </div>
          <Button onClick={() => open("telegram")}>Connect Telegram</Button>
        </div>
      </AccountSection>
      <SecurityEvents />
      <MailboxEncryption />
      <AccountSection
        title="Other mail apps"
        id="setting-mail-apps"
        description="Each app gets its own password. Your account number is never used there."
      >
        <div className="da-setting-row">
          <div>
            <h3>Use VaelMail in another mail app</h3>
            <p>Free can read mail in an app. Sending needs Plus.</p>
          </div>
          <Button onClick={() => open("credential")}>Add a mail app</Button>
        </div>
        {mailboxEncrypted && (
          <p className="da-small" role="note">
            Your mailbox is encrypted. Other mail apps cannot read your encrypted mail.
          </p>
        )}
        {credentialsLoading && (
          <p className="da-muted" role="status">
            Loading your app passwords...
          </p>
        )}
        {credentialsError && (
          <>
            <InlineError message={credentialsError} />
            <Button onClick={() => void load()} disabled={credentialsLoading}>
              Try again
            </Button>
          </>
        )}
        {!credentialsLoading && !credentialsError && !credentials.some((c) => !c.revoked_at) && (
          <p className="da-empty-message">
            No mail apps yet. Add one to read your mail on your phone or computer.
          </p>
        )}
        {credentials
          .filter((c) => !c.revoked_at)
          .map((c) => (
            <div className="da-setting-row" key={c.id}>
              <div>
                <h3 data-sensitive>{c.label}</h3>
                <p>
                  {scopeLabels[c.scope] || c.scope}. Made {dateLabel(c.created_at)}.{" "}
                  {c.last_used_at
                    ? "Last used " + dateLabel(c.last_used_at) + "."
                    : "Not used yet."}
                </p>
              </div>
              <Button onClick={() => open("revoke", { id: c.id, label: c.label })}>Remove</Button>
            </div>
          ))}
        <details className="da-connection-help">
          <summary>Server settings</summary>
          <ConnectionDetails />
        </details>
      </AccountSection>
      <PanicLock />
      <InlineError message={!flow ? error : ""} />
      <AccountDialog
        open={!!flow}
        onClose={close}
        title={discard ? "Close without saving?" : flow ? titles[flow] : "Security"}
      >
        {discard ? (
          <div className="wm-form">
            <p>
              You see this only once. If you close now, it is gone.{" "}
              {flow === "codes"
                ? "You can make new codes again."
                : rotation
                  ? rotationSent
                    ? "We could not tell if the change went through. Copy the new number before you close, and keep your old one too. One of them works."
                    : "Nothing has changed yet. Your old account number keeps working."
                  : "You can remove this password and make another."}
            </p>
            <DialogActions>
              <Button onClick={() => setDiscard(false)}>Go back and save it</Button>
              <Button danger onClick={reset}>
                {rotationSent ? "I kept both numbers, close" : "Close without saving"}
              </Button>
            </DialogActions>
          </div>
        ) : (
          <form
            className="wm-form da-security-form"
            onSubmit={(e) => {
              e.preventDefault();
              e.currentTarget
                .querySelector<HTMLButtonElement>(
                  ".da-dialog-actions button.primary, .da-dialog-actions button.danger",
                )
                ?.click();
            }}
          >
            {flow === "enable" && (
              <>
                <div className="da-step-label">
                  {setup ? "Step 2 of 3" : "Step 1 of 3"}
                  <span>{setup ? "Connect your app" : "Confirm it is you"}</span>
                </div>
                {!setup && (
                  <p>
                    You need an authenticator app on your phone. At the end you save backup codes,
                    in case you lose the phone.
                  </p>
                )}
                {setup && (
                  <>
                    <div className="da-qr-panel">
                      <Image
                        unoptimized
                        src={setup.qr}
                        alt="Square code to scan with your authenticator app"
                        width={200}
                        height={200}
                      />
                    </div>
                    <details className="da-manual-setup">
                      <summary>Cannot scan? Type a setup key</summary>
                      <SecretValue label="Setup key" value={setup.secret} />
                    </details>
                    <label>
                      6-digit code from the app
                      <input
                        name="code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        disabled={busy}
                      />
                    </label>
                  </>
                )}
              </>
            )}
            {flow === "disable" && (
              <p>
                Codes from your app will stop working. Passkeys and backup codes keep working if you
                have a passkey. Without one, two-step sign-in turns off.
              </p>
            )}
            {flow === "replace" && (
              <p>
                Your old backup codes stop working, saved copies too. Your app keeps working. Save
                the new codes when you see them.
              </p>
            )}
            {flow === "rotate" && !rotation && (
              <p>
                First save the new number and type it back. Then every browser is signed out and
                every app password is removed.
              </p>
            )}
            {flow === "rotate" && rotation && (
              <>
                <div className="da-step-label">
                  Step 2 of 2<span>Save the new number</span>
                </div>
                <p>
                  Your old number keeps working until you confirm. We cannot get the new one back.
                </p>
                <SecretValue label="New account number" value={rotation.accountKey} />
                <Button
                  onClick={() => downloadText("vael-account-number.txt", rotation.accountKey)}
                >
                  <DownloadSimpleIcon size={16} aria-hidden />
                  Download number
                </Button>
                <label className="da-checkbox">
                  <input
                    type="checkbox"
                    checked={saved}
                    disabled={busy}
                    onChange={(e) => setSaved(e.target.checked)}
                  />
                  I saved the new number
                </label>
                <label>
                  Type the new number
                  <input
                    name="newNumber"
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={40}
                    value={proof}
                    onChange={(e) => setProof(digits(e.target.value))}
                    disabled={busy}
                  />
                  <span className="da-field-help">{digitCount(proof)}</span>
                </label>
                {!!account.security.passkeyCount && (
                  <Button onClick={() => setFactor(factor === "@passkey" ? "" : "@passkey")}>
                    {factor === "@passkey" ? "Use a code instead" : "Use a passkey"}
                  </Button>
                )}
                {account.security.twoFactor && factor !== "@passkey" && (
                  <label>
                    A new code from your app, or an unused backup code
                    <input
                      name="factor"
                      autoComplete="one-time-code"
                      autoCapitalize="none"
                      spellCheck={false}
                      maxLength={80}
                      value={factor}
                      onChange={(e) => setFactor(e.target.value)}
                      disabled={busy}
                    />
                  </label>
                )}
              </>
            )}
            {flow === "credential" && (
              <>
                <p>Give it a name you know. You see its password only once.</p>
                <label>
                  Name for this app
                  <input
                    name="label"
                    maxLength={80}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    disabled={busy}
                    placeholder="Like Thunderbird"
                  />
                </label>
                <label>
                  What it may do
                  <VaelSelect
                    aria-label="What it may do"
                    value={scope}
                    disabled={busy}
                    onChange={(e) => setScope(e.target.value)}
                  >
                    <option value="both">Read and send</option>
                    <option value="imap">Read only</option>
                    <option value="smtp">Send only</option>
                  </VaelSelect>
                </label>
              </>
            )}
            {needsVerification &&
              !rotation &&
              !(flow === "enable" && setup && !account.security.twoFactor) && (
                <VerificationFields
                  number={number}
                  factor={factor}
                  onNumber={setNumber}
                  onFactor={setFactor}
                  twoFactor={account.security.twoFactor}
                  busy={busy}
                />
              )}
            {flow === "codes" && (
              <>
                <div className="da-step-label">
                  {fromSetup ? "Step 3 of 3" : "Backup codes"}
                  <span>Shown once</span>
                </div>
                <p>
                  Each code works once instead of a code from your app. Keep your account number
                  too.
                </p>
                <ul className="da-recovery-codes">
                  {codes.map((c) => (
                    <li key={c}>
                      <code translate="no">{c}</code>
                    </li>
                  ))}
                </ul>
                <div className="da-inline-actions">
                  <Button
                    onClick={() => downloadText("vael-recovery-codes.txt", recoveryFile(codes))}
                  >
                    <DownloadSimpleIcon size={16} aria-hidden />
                    Download codes
                  </Button>
                  <CopyButton value={codes.join("\n")} label="Copy codes" />
                </div>
                <label className="da-checkbox">
                  <input
                    type="checkbox"
                    checked={saved}
                    onChange={(e) => setSaved(e.target.checked)}
                  />
                  I saved my backup codes
                </label>
              </>
            )}
            {flow === "issued" && issued && (
              <>
                <p>Put this name and password into your mail app. Keep both somewhere safe.</p>
                <SecretValue label="Username" value={issued.login} />
                <SecretValue label="Password" value={issued.secret} />
                <ConnectionDetails />
                <Button
                  onClick={() =>
                    downloadText(
                      "vael-app-password.txt",
                      "Username: " + issued.login + "\nPassword: " + issued.secret,
                    )
                  }
                >
                  <DownloadSimpleIcon size={16} aria-hidden />
                  Download
                </Button>
                <label className="da-checkbox">
                  <input
                    type="checkbox"
                    checked={saved}
                    onChange={(e) => setSaved(e.target.checked)}
                  />
                  I saved this password
                </label>
              </>
            )}
            {flow === "revoke" && (
              <p>
                &quot;{target?.label}&quot; will lose access to your mail. To use it again, make a
                new password.
              </p>
            )}
            {flow === "telegram" && !telegram && (
              <p>Confirm it&#39;s you to get a sign-in link for @vaelmail_bot.</p>
            )}
            {flow === "telegram" && telegram && (
              <>
                <p>
                  Open the link where you use Telegram. It works once, until{" "}
                  {new Date(telegram.expiresAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  .
                </p>
                <a
                  className="wm-button primary"
                  href={telegram.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open @vaelmail_bot
                </a>
                <CopyButton value={telegram.url} label="Copy link" />
              </>
            )}
            {flow === "session" && (
              <p>{target?.label} will be signed out. This computer stays signed in.</p>
            )}
            <InlineError message={error} />
            <DialogActions>
              <Button disabled={busy} onClick={close}>
                {flow === "codes" || flow === "issued" ? "Close" : "Cancel"}
              </Button>
              {flow === "enable" && (
                <Button
                  primary
                  busy={busy}
                  disabled={
                    setup
                      ? !/^[0-9]{6}$/.test(code) || (account.security.twoFactor && !factor)
                      : !/^[0-9]{16}$/.test(number)
                  }
                  onClick={() =>
                    void run(async () => {
                      if (!setup) {
                        const result = await perform<Setup>("totp-begin");
                        if (mounted.current) {
                          setSetup(result);
                          if (factor !== "@passkey") setFactor("");
                        }
                      } else {
                        const result = await perform<{ codes: string[] }>("totp-commit", {
                          grant: setup.grant,
                          code,
                        });
                        if (mounted.current) {
                          setCodes(result.codes);
                          setSetup(null);
                          setNumber("");
                          setCode("");
                          setFlow(result.codes.length ? "codes" : null);
                          setSaved(false);
                        }
                        await sync();
                      }
                    }, true)
                  }
                >
                  {setup ? "Turn on" : "Continue"}
                </Button>
              )}
              {(flow === "disable" || flow === "replace") && (
                <Button
                  danger={flow === "disable"}
                  primary={flow === "replace"}
                  busy={busy}
                  disabled={!/^[0-9]{16}$/.test(number) || !factor}
                  onClick={() =>
                    void run(async () => {
                      if (flow === "disable") {
                        await perform("totp-disable");
                        if (mounted.current) reset();
                      } else {
                        const result = await perform<{ codes: string[] }>("recovery-codes");
                        if (mounted.current) {
                          setCodes(result.codes);
                          setNumber("");
                          setFactor("");
                          setFlow("codes");
                          setSaved(false);
                        }
                      }
                      await sync();
                    }, flow === "replace")
                  }
                >
                  {flow === "disable" ? "Turn off the app" : "Make new codes"}
                </Button>
              )}
              {flow === "rotate" && (
                <Button
                  primary={!rotation}
                  danger={!!rotation}
                  busy={busy}
                  disabled={
                    rotation
                      ? !saved ||
                        proof !== rotation.accountKey ||
                        (account.security.twoFactor && !factor)
                      : !/^[0-9]{16}$/.test(number) || (account.security.twoFactor && !factor)
                  }
                  onClick={() =>
                    void run(
                      async () => {
                        if (!rotation) {
                          const result = await perform<Rotation>("rotation-begin");
                          if (mounted.current) {
                            setRotation(result);
                            setFactor("");
                          }
                        } else {
                          await saveOpenDrafts();
                          await perform("rotation-commit", {
                            grant: rotation.grant,
                            newNumber: proof,
                            saved: true,
                          });
                          await recovery.drafts
                            .where("mailboxId")
                            .equals(data.mailbox.id)
                            .delete()
                            .catch(() => {});
                          void useSession.getState().signOut();
                        }
                      },
                      true,
                      !!rotation,
                    )
                  }
                >
                  {rotation ? "Use the new number and sign out" : "Make a new number"}
                </Button>
              )}
              {flow === "credential" && (
                <Button
                  primary
                  busy={busy}
                  disabled={
                    !label.trim() ||
                    !/^[0-9]{16}$/.test(number) ||
                    (account.security.twoFactor && !factor)
                  }
                  onClick={() =>
                    void run(async () => {
                      const result = await perform<{
                        login: string;
                        secret: string;
                      }>("app-credential", { label: label.trim(), scope });
                      if (mounted.current) {
                        setIssued(result);
                        setNumber("");
                        setFactor("");
                        setFlow("issued");
                        setSaved(false);
                      }
                      await load();
                    }, true)
                  }
                >
                  Make a password
                </Button>
              )}
              {flow === "telegram" && !telegram && (
                <Button
                  primary
                  busy={busy}
                  disabled={!/^[0-9]{16}$/.test(number) || (account.security.twoFactor && !factor)}
                  onClick={() =>
                    void run(async () => {
                      const result = await perform<{
                        url: string;
                        expiresAt: string;
                      }>("telegram-link");
                      if (mounted.current) {
                        setTelegram(result);
                        setNumber("");
                        setFactor("");
                      }
                    })
                  }
                >
                  Make a link
                </Button>
              )}
              {(flow === "codes" || flow === "issued") && (
                <Button primary disabled={!saved} onClick={reset}>
                  Done
                </Button>
              )}
              {(flow === "revoke" || flow === "session") && (
                <Button
                  danger
                  busy={busy}
                  onClick={() =>
                    void run(async () => {
                      if (
                        flow === "session" &&
                        account.sessions.some(
                          (session) => session.id === target!.id && session.current,
                        )
                      )
                        await saveOpenDrafts();
                      await api(
                        "/api/account/" +
                          (flow === "revoke" ? "credentials/" : "sessions/") +
                          target!.id,
                        "DELETE",
                      );
                      if (mounted.current) reset();
                      await (flow === "revoke" ? load() : sync());
                    })
                  }
                >
                  {flow === "revoke" ? "Remove password" : "Sign out browser"}
                </Button>
              )}
            </DialogActions>
          </form>
        )}
      </AccountDialog>
    </>
  );
}
function ConnectionDetails() {
  return (
    <dl className="da-connection-details">
      <div>
        <dt>Server</dt>
        <dd>mail.vael.email</dd>
      </div>
      <div>
        <dt>IMAP</dt>
        <dd>993, TLS</dd>
      </div>
      <div>
        <dt>SMTP</dt>
        <dd>587, STARTTLS</dd>
      </div>
      <div>
        <dt>SMTP, second choice</dt>
        <dd>465, TLS</dd>
      </div>
    </dl>
  );
}
