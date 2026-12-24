import { saveFrom } from "@/app/external-links";
import { useSession } from "@/app/session";
import { useEffect, useRef, useState } from "react";
import { DownloadSimpleIcon, FileTextIcon, EnvelopeIcon } from "@phosphor-icons/react";
import { VaelSelect } from "@/ui/select";
import { Button } from "@/ui/controls";
import { api, recovery } from "@/lib/mail/client";
import { useMail } from "@/features/mailbox/context";
import { useAccount } from "./context";
import { useWindowCloseGuard } from "@/shell/close-guard";
import {
  AccountDialog,
  AccountSection,
  DialogActions,
  InlineError,
  VerificationFields,
} from "./ui";
const mailExportUrl = "/api/account/mail-export";
const accountExportUrl = "/api/account/export";
export function ProductionData() {
  const { account } = useAccount(),
    { data } = useMail();
  const [flow, setFlow] = useState<"inactivity" | "delete" | null>(null);
  const [number, setNumber] = useState(""),
    [factor, setFactor] = useState("");
  const [confirmation, setConfirmation] = useState(""),
    [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const inFlight = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const [exporting, setExporting] = useState(false);
  const [policyLoading, setPolicyLoading] = useState(true),
    [policyError, setPolicyError] = useState("");
  const [policySaved, setPolicySaved] = useState(false),
    [months, setMonths] = useState("disabled"),
    [storedMonths, setStoredMonths] = useState("disabled");
  useWindowCloseGuard(() => {
    if (busy || inFlight.current) throw new Error("Wait for the current request to finish.");
    if (months !== storedMonths)
      throw new Error("Save or undo your change before you leave Your data.");
  });
  useEffect(() => {
    const abort = new AbortController();
    void api<{ months: number | null }>(
      "/api/account/inactivity",
      "GET",
      undefined,
      undefined,
      abort.signal,
    )
      .then((v) => {
        if (!abort.signal.aborted) {
          const value = v.months === null ? "disabled" : String(v.months);
          setMonths(value);
          setStoredMonths(value);
        }
      })
      .catch(() => {
        if (!abort.signal.aborted) setPolicyError("We could not load this choice.");
      })
      .finally(() => {
        if (!abort.signal.aborted) setPolicyLoading(false);
      });
    return () => abort.abort();
  }, []);
  async function reloadPolicy() {
    setPolicyLoading(true);
    setPolicyError("");
    try {
      const policy = await api<{ months: number | null }>("/api/account/inactivity");
      const value = policy.months === null ? "disabled" : String(policy.months);
      setMonths(value);
      setStoredMonths(value);
    } catch {
      setPolicyError("We could not load this choice.");
    } finally {
      setPolicyLoading(false);
    }
  }
  function close() {
    if (inFlight.current) return;
    setFlow(null);
    setNumber("");
    setFactor("");
    setConfirmation("");
    setAck(false);
    setError("");
  }
  function open(next: typeof flow) {
    close();
    setFlow(next);
  }
  async function submit() {
    if (inFlight.current) return;
    const missing: [boolean, string, string][] = [
      [
        flow === "delete" && confirmation.trim() !== account.address,
        "[name=confirmation]",
        "Type your address exactly.",
      ],
      [flow === "delete" && !ack, "[name=ack]", "Tick the box first."],
      [
        !/^[0-9]{16}$/.test(number),
        "[name=accountKey]",
        "Enter all 16 digits of your account number.",
      ],
      [account.security.twoFactor && !factor, "[name=factor]", "Enter a code."],
    ];
    const gap = missing.find(([failed]) => failed);
    if (gap) {
      setError(gap[2]);
      form.current?.querySelector<HTMLElement>(gap[1])?.focus();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await api("/api/account", "POST", {
        action: flow,
        accountKey: number,
        ...(factor ? { factor } : {}),
        ...(flow === "delete"
          ? { confirmation: confirmation.trim() }
          : { months: months === "disabled" ? null : Number(months) }),
      });
      if (flow === "delete") {
        await recovery.drafts
          .where("mailboxId")
          .equals(data.mailbox.id)
          .delete()
          .catch(() => {});
        void useSession.getState().signOut();
      } else {
        setStoredMonths(months);
        setPolicySaved(true);
        setFlow(null);
        setNumber("");
        setFactor("");
      }
    } catch (e) {
      setError((e as Error).message || "We could not save this change. Try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const runExport = async (path: string) => {
    setExporting(true);
    await saveFrom(path);
    setExporting(false);
  };
  const exportMail = (
    <Button busy={exporting} onClick={() => void runExport(mailExportUrl)}>
      <DownloadSimpleIcon size={16} aria-hidden />
      Download all my mail
    </Button>
  );
  const exportState = (
    <>
      {exporting && (
        <p role="status" className="da-muted">
          Preparing your download...
        </p>
      )}
    </>
  );
  return (
    <>
      <AccountSection
        title="Download your things"
        description="Keep a copy, or move to another mail app."
      >
        <div className="da-export-row">
          <FileTextIcon size={22} aria-hidden />
          <div>
            <h3>Account details</h3>
            <p>Your settings and addresses. No passwords.</p>
          </div>
          <Button busy={exporting} onClick={() => void runExport(accountExportUrl)}>
            <DownloadSimpleIcon size={16} aria-hidden />
            Download account details
          </Button>
        </div>
        <div className="da-export-row">
          <EnvelopeIcon size={22} aria-hidden />
          <div>
            <h3>All your mail</h3>
            <p>
              Mail, files, drafts and waiting messages in one mbox file, which many mail apps can
              open. Mail that changes while it is being made may be left out.
            </p>
          </div>
          {exportMail}
        </div>
        {!flow && exportState}
      </AccountSection>
      <AccountSection
        id="setting-inactivity"
        title="Close my account if I stop using it"
        description="Off unless you choose a time."
      >
        {policyLoading && (
          <p role="status" className="da-muted">
            Loading...
          </p>
        )}
        {policyError && (
          <>
            <InlineError message={policyError} />
            <Button disabled={policyLoading} onClick={() => void reloadPolicy()}>
              Try again
            </Button>
          </>
        )}
        <div className="da-setting-row">
          <div>
            <h3>Close it after</h3>
            <p>
              Mail arriving does not count. Opening VaelMail, or your mail app signing in, does.
              Nothing is closed while Plus is paid or in its 30 extra days.
            </p>
          </div>
          <VaelSelect
            aria-label="Close my account after"
            disabled={policyLoading || !!policyError || busy}
            value={months}
            onChange={(e) => {
              setMonths(e.target.value);
              setPolicySaved(false);
            }}
          >
            <option value="disabled">Never</option>
            {[3, 6, 12, 24].map((m) => (
              <option key={m} value={m}>
                {m} months
              </option>
            ))}
          </VaelSelect>
        </div>
        <div className="da-inline-actions">
          <Button
            disabled={policyLoading || !!policyError || busy || months === storedMonths}
            onClick={() => open("inactivity")}
          >
            Save
          </Button>
          {months !== storedMonths && (
            <Button
              disabled={busy}
              onClick={() => {
                setMonths(storedMonths);
                setPolicySaved(false);
              }}
            >
              Undo change
            </Button>
          )}
          {policySaved && (
            <span role="status" className="da-muted">
              Saved.
            </span>
          )}
          {months !== storedMonths && <span className="da-muted">Not saved yet</span>}
        </div>
      </AccountSection>
      <AccountSection
        danger
        id="setting-delete-your-account"
        title="Delete your account"
        description="Your mailbox is removed for good. Download anything you want to keep first."
      >
        <div className="da-setting-row">
          <div>
            <h3>Delete for good</h3>
            <p>Sign-in, mail apps and new mail stop at once. This cannot be undone.</p>
          </div>
          <Button danger onClick={() => open("delete")}>
            Delete account
          </Button>
        </div>
      </AccountSection>
      <AccountDialog
        open={!!flow}
        onClose={close}
        title={flow === "delete" ? "Delete your account for good?" : "Save this choice?"}
      >
        <form
          ref={form}
          className="wm-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {flow === "delete" ? (
            <>
              <p>
                Sign-in, mail apps and new mail stop at once. Your mail is wiped within 24 hours.
                Locked backups are gone within 7 days.
              </p>
              <p>
                Your main address and random addresses are never given out again. Other people can
                take your named aliases after 24 hours, and may get mail meant for you.
              </p>
              {exportMail}
              {exportState}
              <label>
                Type {account.address}
                <input
                  name="confirmation"
                  value={confirmation}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={busy}
                  onChange={(e) => setConfirmation(e.target.value)}
                />
              </label>
              <label className="da-checkbox">
                <input
                  type="checkbox"
                  name="ack"
                  checked={ack}
                  disabled={busy}
                  onChange={(e) => setAck(e.target.checked)}
                />
                I understand that this cannot be undone.
              </label>
            </>
          ) : (
            <p>
              {months === "disabled"
                ? "Your account will never be deleted for being unused."
                : `Your account will be deleted after ${months} months without use. Paid time and the 30 extra days come first.`}
            </p>
          )}
          <VerificationFields
            number={number}
            factor={factor}
            onNumber={setNumber}
            onFactor={setFactor}
            twoFactor={account.security.twoFactor}
            busy={busy}
          />
          <InlineError message={error} />
          <DialogActions>
            <Button disabled={busy} onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              danger={flow === "delete"}
              primary={flow !== "delete"}
              busy={busy}
            >
              {flow === "delete" ? "Delete account" : "Save"}
            </Button>
          </DialogActions>
        </form>
      </AccountDialog>
    </>
  );
}
