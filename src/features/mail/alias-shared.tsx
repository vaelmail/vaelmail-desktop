import { copyText } from "@/lib/copy-text";
import { VaelSelect } from "@/ui/select";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type {
  Alias,
  Collection,
  Resource,
  Rule,
  RuleCondition,
  RuleAction,
} from "@/lib/mail/types";
import { formatSingleSieveRule } from "@/lib/mail/sieve-formatter";
import {
  aliasCanSend,
  aliasDomains,
  defaultAliasDomain,
  validAliasLocal,
} from "@/lib/mail-domains";
import { aliasSendingSentence } from "@/lib/domain-copy";
import { useMail } from "@/features/mailbox/context";
import { ClosingTime, closingText, closingTime } from "./closing-time";
import { Button, IconButton } from "@/ui/controls";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ruleWords: Record<string, string> = {
  from: "Sender",
  to: "Sent to",
  subject: "Subject",
  attachment: "Attached file",
  read: "Mark as read",
  star: "Add a star",
  label: "Add a label",
  move: "Move to a folder",
  archive: "Archive",
  spam: "Mark as spam",
};
const nameRules =
  "Use 3 to 32 letters, numbers, dots or dashes. Start and end with a letter or number.";
type Fields = {
  name: string;
  emails: string;
  notes: string;
  favorite: boolean;
  address: string;
  description: string;
  generated: boolean;
  enabled: boolean;
  email: string;
  signature: string;
  domainId: string;
  domain: string;
  color: string;
  query: string;
  match: "all" | "any";
};
type RuleRow<T> = T & {
  rowKey: string;
};
const ruleRow = <T,>(value: T): RuleRow<T> => ({ ...value, rowKey: crypto.randomUUID() });
const conditionValues = (rows: RuleCondition[]): RuleCondition[] =>
  rows.map(({ field, value }) => ({ field, value }));
const actionValues = (rows: RuleAction[]): RuleAction[] =>
  rows.map(({ type, value }) => ({ type, value }));
export function ResourceForm({
  collection,
  value,
  done,
  cancel,
  onDirty,
}: {
  collection: Collection;
  value?: Resource;
  done: () => void;
  cancel: () => void;
  onDirty: (dirty: boolean) => void;
}) {
  const { data, request, refresh } = useMail(),
    record = value as unknown as Partial<Fields> & {
      emails?: string[];
    };
  const {
    register,
    setValue,
    setFocus,
    handleSubmit,
    control,
    formState: { isSubmitting, isDirty },
  } = useForm<Fields>({
    defaultValues: {
      name: "",
      notes: "",
      favorite: false,
      address: "",
      description: "",
      generated: collection === "aliases",
      enabled: true,
      email: "",
      signature: "",
      color: "brass",
      query: "",
      match: "all",
      ...record,
      emails: record?.emails?.join(", ") || "",
      domainId: record?.domainId || "",
      domain: defaultAliasDomain,
    },
  });
  const generated = useWatch({ control, name: "generated" });
  const selectValues = useWatch({ control });
  const existing = value as Rule | undefined;
  const closes = collection === "aliases" ? ((value as Alias | undefined)?.closesAt ?? null) : null;
  const stillOpen = closes && (value as Alias).enabled ? closingText(value as Alias) : null;
  const [closing, setClosing] = useState(stillOpen ? "keep" : "");
  const [conditions, setConditions] = useState<RuleRow<RuleCondition>[]>(() =>
      ((collection === "rules" && existing?.conditions) || [{ field: "from", value: "" }]).map(
        ruleRow,
      ),
    ),
    [actions, setActions] = useState<RuleRow<RuleAction>[]>(() =>
      ((collection === "rules" && existing?.actions) || [{ type: "read", value: "" }]).map(ruleRow),
    ),
    [error, setError] = useState(""),
    [invalid, setInvalid] = useState<{ field: "address" | "emails"; text: string } | null>(null),
    [ruleTab, setRuleTab] = useState<"visual" | "sieve">("visual"),
    [testResult, setTestResult] = useState<{
      count: number;
      subjects: string[];
    } | null>(null),
    [testingRule, setTestingRule] = useState(false),
    [copiedSieve, setCopiedSieve] = useState(false);
  const sieveCode =
    collection === "rules"
      ? formatSingleSieveRule(
          {
            name: selectValues.name,
            enabled: selectValues.enabled,
            match: selectValues.match,
            conditions,
            actions,
          },
          data.resources.folders,
          data.resources.labels,
        )
      : "";
  const testRule = async () => {
    if (!value?.id) {
      toast.info("Save the rule first. Then you can test it.");
      return;
    }
    setTestingRule(true);
    setTestResult(null);
    try {
      const result = await request<{
        count: number;
        subjects: string[];
      }>(`rules/${value.id}/apply`, "POST", { apply: false });
      setTestResult(result);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setTestingRule(false);
    }
  };
  useEffect(() => {
    onDirty(
      isDirty ||
        closing !== (stillOpen ? "keep" : "") ||
        (collection === "rules" &&
          (JSON.stringify(conditionValues(conditions)) !==
            JSON.stringify(
              conditionValues(existing?.conditions || [{ field: "from", value: "" }]),
            ) ||
            JSON.stringify(actionValues(actions)) !==
              JSON.stringify(actionValues(existing?.actions || [{ type: "read", value: "" }])))),
    );
  }, [isDirty, conditions, actions, existing, collection, onDirty, closing, stillOpen]);
  const submit = handleSubmit(async (f) => {
    setError("");
    setInvalid(null);
    const reject = (field: "address" | "emails", text: string) => {
      setInvalid({ field, text });
      setFocus(field);
    };
    if (collection === "aliases" && !value && !f.generated) {
      const local = f.address.split("@")[0] ?? "";
      if (!validAliasLocal(local)) return reject("address", nameRules);
    }
    if (collection === "contacts") {
      const wrong = f.emails
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .find((s) => !emailPattern.test(s));
      if (wrong) return reject("emails", "This does not look like an email address: " + wrong);
    }
    let payload: object = {};
    if (collection === "contacts")
      payload = {
        name: f.name,
        emails: f.emails
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        notes: f.notes,
        favorite: f.favorite,
      };
    if (collection === "aliases")
      payload = {
        address: f.address.includes("@") ? f.address : f.address + "@" + f.domain,
        ...(!value && (f.generated || !f.address.includes("@")) ? { domain: f.domain } : {}),
        description: f.description,
        generated: f.generated,
        enabled: f.enabled,
        closesAt: closing === "keep" ? closes : closingTime(closing),
      };
    if (collection === "domains") payload = { name: f.name };
    if (collection === "identities")
      payload = {
        name: f.name,
        email: f.email,
        signature: f.signature,
        domainId: f.domainId || null,
      };
    if (collection === "folders") payload = { name: f.name };
    if (collection === "labels") payload = { name: f.name, color: f.color };
    if (collection === "rules")
      payload = {
        name: f.name,
        enabled: f.enabled,
        match: f.match,
        conditions: conditionValues(conditions),
        actions: actionValues(actions),
      };
    if (collection === "saved-searches") payload = { name: f.name, query: f.query };
    try {
      await request(collection + (value ? "/" + value.id : ""), value ? "PATCH" : "POST", {
        ...payload,
        order: value?.order ?? data.resources[collection].length,
      });
      await refresh();
      done();
      if (!(collection === "aliases" && !value)) toast.success("Saved");
    } catch (e) {
      setError((e as Error).message);
    }
  });
  return (
    <form
      className={
        "wm-form" + (collection === "aliases" || collection === "contacts" ? " app-alias-form" : "")
      }
      onSubmit={submit}
      noValidate={collection === "aliases"}
    >
      {!["aliases"].includes(collection) && (
        <label>
          {collection === "domains" ? "Domain name" : "Name"}
          <input
            {...register("name")}
            required={collection !== "contacts" && collection !== "identities"}
            maxLength={200}
            readOnly={collection === "domains" && !!value}
            placeholder={collection === "domains" ? "example.com" : undefined}
          />
        </label>
      )}
      {collection === "contacts" && (
        <>
          <label>
            Email addresses
            <input
              {...register("emails")}
              required
              inputMode="email"
              autoCapitalize="none"
              placeholder="mara@example.com"
              aria-invalid={invalid?.field === "emails"}
              aria-describedby="wm-emails-help"
            />
          </label>
          <p
            id="wm-emails-help"
            className={invalid?.field === "emails" ? "wm-field-error" : "app-field-hint"}
            role={invalid?.field === "emails" ? "alert" : undefined}
          >
            {invalid?.field === "emails" ? invalid.text : "Put a comma between two addresses."}
          </p>
          <label>
            Notes
            <textarea {...register("notes")} rows={3} />
          </label>
          <label className="wm-check-label">
            <input type="checkbox" {...register("favorite")} />
            Favorite contact
          </label>
        </>
      )}
      {collection === "aliases" && (
        <>
          {value ? (
            <div className="app-alias-current">
              <code translate="no">{record?.address}</code>
              <Button
                onClick={() =>
                  void copyText(record?.address ?? "")
                    .then(() => toast.success("Address copied"))
                    .catch(() =>
                      toast.error("We could not copy it. Select the address and copy it yourself."),
                    )
                }
              >
                Copy
              </Button>
            </div>
          ) : (
            <>
              <div className="app-alias-kind" role="group" aria-label="Who picks the name">
                {(
                  [
                    [true, "Make one for me"],
                    [false, "I will choose the name"],
                  ] as const
                ).map(([kind, label]) => (
                  <button
                    type="button"
                    className="wm-button"
                    key={label}
                    aria-pressed={!!generated === kind}
                    onClick={() => {
                      setInvalid(null);
                      setValue("generated", kind, { shouldDirty: true });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {generated ? (
                <label>
                  Domain
                  <VaelSelect
                    value={selectValues.domain}
                    onValueChange={(next) => setValue("domain", next, { shouldDirty: true })}
                  >
                    {aliasDomains.map((d) => (
                      <option key={d} value={d}>
                        @{d}
                      </option>
                    ))}
                  </VaelSelect>
                </label>
              ) : (
                <div className="wm-alias-field">
                  <label htmlFor="wm-alias-name">Name before the @</label>
                  <div className="wm-alias-address">
                    <input
                      id="wm-alias-name"
                      {...register("address", {
                        onChange: (event) => {
                          setInvalid(null);
                          setValue(
                            "address",
                            String(event.target.value).toLowerCase().replace(/\s+/g, ""),
                          );
                        },
                      })}
                      maxLength={64}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="shop"
                      aria-invalid={invalid?.field === "address"}
                      aria-describedby="wm-alias-help"
                    />
                    <VaelSelect
                      aria-label="Domain"
                      value={selectValues.domain}
                      onValueChange={(next) => setValue("domain", next, { shouldDirty: true })}
                    >
                      {aliasDomains.map((d) => (
                        <option key={d} value={d}>
                          @{d}
                        </option>
                      ))}
                    </VaelSelect>
                  </div>
                  <p
                    id="wm-alias-help"
                    className={invalid?.field === "address" ? "wm-field-error" : "app-field-hint"}
                    role={invalid?.field === "address" ? "alert" : undefined}
                  >
                    {invalid?.field === "address"
                      ? invalid.text
                      : "3 to 32 letters, numbers, dots or dashes."}
                  </p>
                  {selectValues.address && !selectValues.address.includes("@") && (
                    <p className="app-field-hint">
                      Your address: {selectValues.address}@{selectValues.domain}
                    </p>
                  )}
                </div>
              )}
              <p className="app-field-hint">
                {aliasCanSend("x@" + selectValues.domain)
                  ? "You can send from this one on Plus."
                  : "This one only receives."}
              </p>
              {data.mode === "production" && (
                <p className="app-field-hint">
                  You can make up to{" "}
                  {data.mailbox?.plan === "plus" ? (generated ? 100 : 20) : generated ? 20 : 5}{" "}
                  {generated ? "of these" : "with your own name"} a day.
                </p>
              )}
            </>
          )}
          <label>
            Note: what is this for?
            <input {...register("description")} placeholder="Shoe shop" />
          </label>
          <ClosingTime
            id={"closing-" + (value?.id ?? "new")}
            value={closing}
            onChange={setClosing}
            open={stillOpen}
          />
          <label className="wm-check-label">
            <input type="checkbox" {...register("enabled")} />
            Receive mail at this address
          </label>
          {value && data.resources.services.some((s) => s.aliasIds.includes(value.id)) && (
            <p className="wm-muted" role="note">
              If you stop mail here, these services stop too:{" "}
              {data.resources.services
                .filter((s) => s.aliasIds.includes(value.id))
                .map((s) => s.name)
                .join(", ")}
              . Old mail stays.
            </p>
          )}
        </>
      )}
      {collection === "identities" && (
        <>
          <label>
            Email address
            <input
              {...register("email")}
              required
              type="email"
              readOnly={true}
              disabled={true}
              value={record?.email || data.mailbox.address}
            />
          </label>
          {
            <p className="wm-form-hint">
              You pick the address under From when you write. This name and signature are used with
              every address. {aliasSendingSentence}
            </p>
          }
          <label>
            Signature
            <textarea {...register("signature")} rows={4} placeholder="<p>river</p>" />
          </label>
        </>
      )}
      {collection === "labels" && (
        <label>
          Color
          <VaelSelect
            value={selectValues.color}
            onValueChange={(value) =>
              setValue("color", value as Fields["color"], { shouldDirty: true })
            }
          >
            {["brass", "sage", "rose", "blue", "stone"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </VaelSelect>
        </label>
      )}
      {collection === "saved-searches" && (
        <label>
          Search for
          <input {...register("query")} required placeholder="from:mara is:unread" />
        </label>
      )}
      {collection === "domains" && value && "token" in value && (
        <div className="wm-dns-record">
          <p>Demo TXT record</p>
          <code>{value.token}</code>
          <p>Checking it here only changes the demo.</p>
        </div>
      )}
      {collection === "rules" && (
        <>
          <div className="wm-sieve-tabs">
            <button
              type="button"
              className={`wm-sieve-tab ${ruleTab === "visual" ? "is-active" : ""}`}
              onClick={() => setRuleTab("visual")}
            >
              Build
            </button>
            <button
              type="button"
              className={`wm-sieve-tab ${ruleTab === "sieve" ? "is-active" : ""}`}
              onClick={() => setRuleTab("sieve")}
            >
              Script
            </button>
          </div>

          {ruleTab === "sieve" ? (
            <div className="wm-sieve-panel">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "6px",
                }}
              >
                <span className="wm-muted" style={{ fontSize: "13px" }}>
                  The script for this rule
                </span>
                <button
                  type="button"
                  className="wm-sieve-starter-btn"
                  onClick={() => {
                    void copyText(sieveCode).then(
                      () => {
                        setCopiedSieve(true);
                        setTimeout(() => setCopiedSieve(false), 2000);
                      },
                      () =>
                        toast.error("We could not copy it. Select the text and copy it yourself."),
                    );
                  }}
                >
                  {copiedSieve ? "Copied" : "Copy script"}
                </button>
              </div>
              <pre className="wm-sieve-code-panel">{sieveCode}</pre>
              <p className="wm-muted" style={{ fontSize: "13px", marginTop: "6px" }}>
                The mail server runs this script when new mail arrives.
              </p>
            </div>
          ) : (
            <>
              <div className="wm-sieve-starters">
                <span className="wm-muted" style={{ fontSize: "13px", alignSelf: "center" }}>
                  Start from:
                </span>
                <button
                  type="button"
                  className="wm-sieve-starter-btn"
                  onClick={() => {
                    setConditions([ruleRow({ field: "to", value: "+alias" })]);
                    if (data.resources.folders.length > 0) {
                      setActions([
                        ruleRow({ type: "move", value: data.resources.folders[0]?.id ?? "" }),
                      ]);
                    }
                  }}
                >
                  Plus address
                </button>
                <button
                  type="button"
                  className="wm-sieve-starter-btn"
                  onClick={() => {
                    setConditions([ruleRow({ field: "subject", value: "newsletter" })]);
                    setActions([
                      ruleRow({ type: "archive", value: "" }),
                      ruleRow({ type: "read", value: "" }),
                    ]);
                  }}
                >
                  Newsletters
                </button>
                <button
                  type="button"
                  className="wm-sieve-starter-btn"
                  onClick={() => {
                    setConditions([ruleRow({ field: "attachment", value: "yes" })]);
                    setActions([ruleRow({ type: "star", value: "" })]);
                  }}
                >
                  Has a file
                </button>
              </div>

              <label className="wm-check-label">
                <input type="checkbox" {...register("enabled")} />
                Turn this rule on
              </label>
              <label>
                When
                <VaelSelect
                  value={selectValues.match}
                  onValueChange={(val) =>
                    setValue("match", val as Fields["match"], {
                      shouldDirty: true,
                    })
                  }
                >
                  <option value="all">All of these are true</option>
                  <option value="any">Any of these is true</option>
                </VaelSelect>
              </label>
              <div className="wm-rule-group">
                {conditions.map((c, i) => (
                  <div className="wm-rule-line" key={c.rowKey}>
                    <VaelSelect
                      aria-label={"condition field " + (i + 1)}
                      value={c.field}
                      onChange={(e) =>
                        setConditions((s) =>
                          s.map((x, j) =>
                            i === j
                              ? {
                                  ...x,
                                  field: e.target.value as RuleCondition["field"],
                                }
                              : x,
                          ),
                        )
                      }
                    >
                      {["from", "to", "subject", "attachment"].map((f) => (
                        <option key={f} value={f}>
                          {ruleWords[f]}
                        </option>
                      ))}
                    </VaelSelect>
                    <input
                      aria-label={"condition value " + (i + 1)}
                      required
                      value={c.value}
                      placeholder={c.field === "attachment" ? "yes or no" : "contains…"}
                      onChange={(e) =>
                        setConditions((s) =>
                          s.map((x, j) => (i === j ? { ...x, value: e.target.value } : x)),
                        )
                      }
                    />
                    <IconButton
                      label="Remove condition"
                      disabled={conditions.length === 1}
                      onClick={() => setConditions((s) => s.filter((_, j) => j !== i))}
                    >
                      <span>×</span>
                    </IconButton>
                  </div>
                ))}
                <Button
                  disabled={conditions.length >= 10}
                  onClick={() => {
                    const row = ruleRow<RuleCondition>({ field: "subject", value: "" });
                    setConditions((s) => [...s, row]);
                  }}
                >
                  Add condition
                </Button>
              </div>
              <p className="wm-muted">Then do this</p>
              <div className="wm-rule-group">
                {actions.map((a, i) => (
                  <div className="wm-rule-line" key={a.rowKey}>
                    <VaelSelect
                      aria-label={"action type " + (i + 1)}
                      value={a.type}
                      onChange={(e) =>
                        setActions((s) =>
                          s.map((x, j) =>
                            i === j
                              ? {
                                  ...x,
                                  type: e.target.value as RuleAction["type"],
                                  value: "",
                                }
                              : x,
                          ),
                        )
                      }
                    >
                      {["read", "star", "label", "move", "archive", "spam"].map((t) => (
                        <option key={t} value={t}>
                          {ruleWords[t]}
                        </option>
                      ))}
                    </VaelSelect>
                    {["label", "move"].includes(a.type) && (
                      <VaelSelect
                        required
                        aria-label={"action target " + (i + 1)}
                        value={a.value}
                        onChange={(e) =>
                          setActions((s) =>
                            s.map((x, j) => (i === j ? { ...x, value: e.target.value } : x)),
                          )
                        }
                      >
                        <option value="">Choose a {a.type === "label" ? "label" : "folder"}</option>
                        {data.resources[a.type === "label" ? "labels" : "folders"].map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </VaelSelect>
                    )}
                    {["move", "archive", "spam"].includes(a.type) && (
                      <span
                        className="wm-sieve-terminal-pill"
                        title="Later rules do not run on this mail"
                      >
                        Last step
                      </span>
                    )}
                    <IconButton
                      label="Remove action"
                      disabled={actions.length === 1}
                      onClick={() => setActions((s) => s.filter((_, j) => j !== i))}
                    >
                      <span>×</span>
                    </IconButton>
                  </div>
                ))}
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <Button
                    disabled={actions.length >= 10}
                    onClick={() => {
                      const row = ruleRow<RuleAction>({ type: "star", value: "" });
                      setActions((s) => [...s, row]);
                    }}
                  >
                    Add action
                  </Button>
                  <Button type="button" disabled={testingRule} onClick={() => void testRule()}>
                    {testingRule ? "Testing…" : "Test on my mail"}
                  </Button>
                </div>
              </div>

              {testResult && (
                <div className="wm-sieve-test-result">
                  <strong>
                    {testResult.count === 0
                      ? "No messages match."
                      : `${testResult.count} ${testResult.count === 1 ? "message matches" : "messages match"}:`}
                  </strong>
                  {testResult.subjects.length > 0 && (
                    <ul style={{ margin: "6px 0 0", paddingLeft: "18px", fontSize: "13px" }}>
                      {testResult.subjects.map((subj, idx) => (
                        <li key={idx} className="wm-muted">
                          {subj}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="wm-field-error">
          {error}
        </p>
      )}
      <div className="wm-modal-actions">
        <Button onClick={cancel}>Cancel</Button>
        <Button primary type="submit" busy={isSubmitting}>
          {collection === "aliases" && !value ? "Create address" : "Save"}
        </Button>
      </div>
    </form>
  );
}
