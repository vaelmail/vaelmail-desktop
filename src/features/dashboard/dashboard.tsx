import { toast } from "sonner";
import { CopyButton } from "./ui";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { copyText } from "@/lib/copy-text";
import { AppLink as NextLink } from "@/shell/app-link";
import dynamic from "@/ui/dynamic";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRightIcon,
  CheckCircleIcon,
  CircleDashedIcon,
  CopyIcon,
  CreditCardIcon,
  DatabaseIcon,
  EnvelopeIcon,
  HouseIcon,
  ShieldCheckIcon,
  ListChecksIcon,
  TagIcon,
  ArrowRightIcon,
  DownloadSimpleIcon,
} from "@phosphor-icons/react";
import { WorkspaceLink } from "@/shell/app-link";
import { useMail } from "@/features/mailbox/context";
import { Button, Failure, Skeleton } from "@/ui/controls";
import { ApiError } from "@/lib/mail/client";
import { formatSize } from "./format";
import type { AccountActionResult, AccountSnapshot } from "@/lib/account";
import { AccountContext, useAccount, dateLabel } from "./context";
const ProductionSecurity = dynamic(
  () => import("./production-security").then((m) => m.ProductionSecurity),
  { loading: () => <Skeleton variant="panel" /> },
);
const ProductionBilling = dynamic(
  () => import("./production-billing").then((m) => m.ProductionBilling),
  { loading: () => <Skeleton variant="panel" /> },
);
const ProductionData = dynamic(() => import("./production-data").then((m) => m.ProductionData), {
  loading: () => <Skeleton variant="panel" />,
});
const SecurityCheckupCard = dynamic(
  () => import("./security-checkup").then((m) => m.SecurityCheckupCard),
  { loading: () => <Skeleton variant="panel" /> },
);
const SecurityCheckup = dynamic(() => import("./security-checkup").then((m) => m.SecurityCheckup), {
  loading: () => <Skeleton variant="panel" />,
});
const ResourcesPanel = dynamic(
  () => import("@/features/mail/resources").then((m) => m.ResourcesPanel),
  { loading: () => <Skeleton /> },
);
const sections = [
  ["overview", "Overview", HouseIcon],
  ["billing", "Plus and billing", CreditCardIcon],
  ["storage", "Storage", DatabaseIcon],
  ["addresses", "Addresses", TagIcon],
  ["security", "Security", ShieldCheckIcon],
  ["checkup", "Security checkup", ListChecksIcon],
  ["data", "Your data", DownloadSimpleIcon],
] as const;
const descriptions: Record<string, string> = {
  overview: "Your address and what to do next.",
  billing: "Your plan and your payments.",
  storage: "How much room your mail takes.",
  addresses: "Your main address, extra addresses and domains.",
  security: "How you sign in, and where you are signed in.",
  data: "Download your things, or close your account.",
  checkup: "How your account is protected.",
};
export function Dashboard({
  children,
  initial,
  location,
}: {
  children?: ReactNode;
  initial: AccountSnapshot;
  location?: string;
}) {
  const { data, request, refresh, settingsSave, retrySettings } = useMail();
  const localURL = useMemo(
    () => new URL(location || "/dashboard/overview", "https://desktop.invalid"),
    [location],
  );
  const search = localURL.searchParams;
  const section = localURL.pathname.replace(/^\/dashboard\/?/, "") || "overview";
  const current = section.split("/")[0];
  const mainId = useId();
  const q = useQuery({
    queryKey: ["account", data.mailbox.id, data.mailbox.generation],
    initialData: initial,
    queryFn: () => request<AccountSnapshot>("/api/account"),
  });
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null),
    main = useRef<HTMLElement>(null),
    lastSection = useRef(section);
  useEffect(() => {
    if (lastSection.current !== section) {
      main.current?.scrollTo({ top: 0 });
      heading.current?.focus({ preventScroll: true });
      lastSection.current = section;
    }
    const control = search.get("control");
    const container = main.current;
    if (!control || !container) return;
    const reveal = () => {
      const row = container.querySelector<HTMLElement>("#" + CSS.escape(control));
      if (!row) return false;
      row.scrollIntoView({ block: "center" });
      row.focus({ preventScroll: true });
      return true;
    };
    if (reveal()) return;
    const observer = new MutationObserver(() => {
      if (reveal()) observer.disconnect();
    });
    observer.observe(container, { childList: true, subtree: true });
    const timeout = window.setTimeout(() => observer.disconnect(), 5000);
    return () => {
      observer.disconnect();
      window.clearTimeout(timeout);
    };
  }, [section, search]);
  const action = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const result = await request<AccountActionResult>("/api/account", "POST", {
        ...(body.type === "purchase" ? {} : { revision: q.data.revision }),
        ...body,
      });
      await refresh();
      return result;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) await refresh();
      throw error;
    } finally {
      setBusy(false);
    }
  };
  const navigation = (
    <nav aria-label="Account sections">
      {sections.map(([id, label, Icon]) => (
        <NextLink
          key={id}
          href={id === "overview" ? "/dashboard" : "/dashboard/" + id}
          className={current === id ? "active" : ""}
          aria-current={current === id ? "page" : undefined}
        >
          <Icon size={18} weight="regular" aria-hidden />
          <span>{label}</span>
        </NextLink>
      ))}
    </nav>
  );
  return (
    <AccountContext.Provider value={{ account: q.data, busy, action }}>
      <div className="wm da" data-account-page={current}>
        <aside className="da-nav">
          <h2>
            My account <span>{q.data.plan === "plus" ? "Plus" : "Free"}</span>
          </h2>
          {navigation}
        </aside>
        <main ref={main} id={mainId} className="da-main" aria-busy={q.isFetching}>
          <div className="da-content">
            <div className="da-page-heading">
              <h1 ref={heading} tabIndex={-1}>
                {sections.find(([id]) => id === current)?.[1]}
              </h1>
              <p>{current ? descriptions[current] : null}</p>
            </div>
            {settingsSave.status === "failed" && (
              <div className="da-notice" role="alert">
                {settingsSave.error || "We could not save your choice."}{" "}
                <Button onClick={() => void retrySettings().catch(() => {})}>
                  Try saving again
                </Button>
              </div>
            )}
            {q.error && q.data && (
              <div className="da-notice" role="alert">
                We could not refresh your account. You see what was loaded last.{" "}
                <Button onClick={() => void q.refetch()}>Try again</Button>
              </div>
            )}
            {q.error && !q.data ? (
              <Failure error={q.error} retry={() => void q.refetch()} />
            ) : (
              <>
                {current === "overview" && <Overview />}
                {current === "billing" && <ProductionBilling />}
                {current === "storage" && <Storage />}
                {current === "addresses" && (
                  <>
                    <div className="da-address-summary" id="setting-main-address" tabIndex={-1}>
                      <code translate="no">{data.mailbox.address}</code>
                      <CopyButton value={data.mailbox.address} label="Copy address" />
                      <span className="wm-badge">
                        {data.capabilities.send ? "Receive and send" : "Receive only"}
                      </span>
                    </div>
                    <nav className="da-tabs" aria-label="Address kinds">
                      <NextLink
                        href="/dashboard/addresses"
                        aria-current={section === "addresses" ? "page" : undefined}
                      >
                        Aliases <span>{data.resources.aliases.length}</span>
                      </NextLink>
                      <NextLink
                        href="/dashboard/addresses/domains"
                        aria-current={section.endsWith("domains") ? "page" : undefined}
                      >
                        Your own domains <span>{data.resources.domains.length}</span>
                      </NextLink>
                    </nav>
                    {section.endsWith("domains") && !data.capabilities.domains && (
                      <p className="da-notice">
                        Your own domains need Plus. The ones you have are kept.{" "}
                        <NextLink href="/dashboard/billing">See Plus</NextLink>
                      </p>
                    )}
                    <div
                      id={
                        section.endsWith("domains") ? "setting-custom-domains" : "setting-aliases"
                      }
                      tabIndex={-1}
                    >
                      <ResourcesPanel
                        key={section}
                        collection={section.endsWith("domains") ? "domains" : "aliases"}
                        embedded
                      />
                    </div>
                  </>
                )}
                {current === "security" && <ProductionSecurity />}
                {current === "checkup" && <SecurityCheckup />}
                {current === "data" && <ProductionData />}
              </>
            )}
            {children}
          </div>
        </main>
      </div>
    </AccountContext.Provider>
  );
}
const startKey = (id: string) => "vael-start:" + id;
const startListeners = new Set<() => void>();
const subscribeStart = (listener: () => void) => {
  startListeners.add(listener);
  return () => startListeners.delete(listener);
};
function readStart(id: string) {
  try {
    return localStorage.getItem(startKey(id)) || "";
  } catch {
    return "";
  }
}
function saveStart(id: string, value: "copied" | "hidden") {
  try {
    const parts = new Set(readStart(id).split(" ").filter(Boolean)).add(value);
    localStorage.setItem(startKey(id), [...parts].join(" "));
  } catch {}
  startListeners.forEach((listener) => listener());
}

function Overview() {
  const { account } = useAccount();
  const { data } = useMail();
  const id = data.mailbox.id;
  const start = useSyncExternalStore(
    subscribeStart,
    () => readStart(id),
    () => "hidden",
  );
  const recoveryLow = account.security.twoFactor && account.security.recoveryCount < 3;
  const steps = [
    {
      title: "Copy your address",
      text: "Give it to people and websites.",
      done: start.includes("copied"),
      href: null,
    },
    {
      title: "Make a spare address",
      text: "Use it for websites. Your main address stays private.",
      done: data.resources.aliases.length > 0,
      href: "/dashboard/addresses",
    },
    {
      title: "Add a second lock",
      text: "A code from your phone, on top of your account number.",
      done: account.security.twoFactor,
      href: "/dashboard/security?control=setting-two-factor-authentication",
    },
  ];
  const showStart = !start.includes("hidden") && steps.some((step) => !step.done);
  const copyAddress = () =>
    void copyText(account.address)
      .then(() => {
        saveStart(id, "copied");
        toast.success("Address copied");
      })
      .catch(() => toast.error("We could not copy it. Select the address and copy it yourself."));
  return (
    <>
      <div className="da-identity da-ready">
        <div>
          <p>Your address is ready</p>
          <h2 translate="no">{account.address}</h2>
          <p className="da-muted">
            Mail sent to it lands in your inbox. You made it on {dateLabel(account.createdAt)}.
          </p>
        </div>
        <div className="da-identity-actions">
          <WorkspaceLink className="wm-button primary" href="/webmail/inbox">
            <EnvelopeIcon size={17} aria-hidden />
            Open my mail
          </WorkspaceLink>
          <Button onClick={copyAddress}>
            <CopyIcon size={16} aria-hidden />
            Copy address
          </Button>
        </div>
      </div>
      {showStart && (
        <section className="da-section da-next-steps">
          <div className="da-section-heading">
            <h2>Start here</h2>
            <Button onClick={() => saveStart(id, "hidden")}>Hide this</Button>
          </div>
          {steps.map((step) => {
            const body = (
              <>
                <span className="da-task-icon">
                  {step.done ? (
                    <CheckCircleIcon size={20} weight="fill" aria-hidden />
                  ) : (
                    <CircleDashedIcon size={20} aria-hidden />
                  )}
                </span>
                <div>
                  <h3>
                    {step.title}
                    {step.done && <span className="wm-badge">Done</span>}
                  </h3>
                  <p>{step.text}</p>
                </div>
                <ArrowRightIcon size={18} aria-hidden />
              </>
            );
            return step.href ? (
              <NextLink key={step.title} className="da-task-row" href={step.href}>
                {body}
              </NextLink>
            ) : (
              <button key={step.title} type="button" className="da-task-row" onClick={copyAddress}>
                {body}
              </button>
            );
          })}
        </section>
      )}
      {recoveryLow && (
        <NextLink className="da-task-row" href="/dashboard/security?control=setting-recovery-codes">
          <span className="da-task-icon">
            <ShieldCheckIcon size={20} aria-hidden />
          </span>
          <div>
            <h3>Make new backup codes</h3>
            <p>You have {account.security.recoveryCount} left.</p>
          </div>
          <ArrowRightIcon size={18} aria-hidden />
        </NextLink>
      )}
      <div className="da-overview-grid">
        <Storage compact />
        <section className="da-card da-plan-card">
          <div className="da-card-title">
            <h2>{account.plan === "plus" ? "Plus" : "Free"}</h2>
          </div>
          <p>
            {account.plan === "plus"
              ? "You can send mail. You have more room and your own domains."
              : "You can receive mail. Plus lets you send."}
          </p>
          {account.plan === "plus" && (
            <div className="da-plan-meta">
              <span>Paid until</span>
              <strong>{dateLabel(account.plusExpiresAt)}</strong>
            </div>
          )}
          <NextLink className="da-text-link" href="/dashboard/billing">
            {account.plan === "plus" ? "Manage Plus" : "See Plus"}
            <ArrowRightIcon size={16} aria-hidden />
          </NextLink>
        </section>
        <SecurityCheckupCard />
      </div>
      {account.activity.length > 0 && (
        <section className="da-section">
          <div className="da-section-heading">
            <h2>Recent account activity</h2>
          </div>
          <Activity limit={4} />
        </section>
      )}
    </>
  );
}
function Activity({ limit = 12 }: { limit?: number }) {
  const { account } = useAccount();
  return account.activity.length ? (
    <ul className="da-activity">
      {account.activity.slice(0, limit).map((event) => (
        <li key={event.id}>
          <span>{event.title}</span>
          <time dateTime={event.createdAt}>{dateLabel(event.createdAt)}</time>
        </li>
      ))}
    </ul>
  ) : (
    <p className="da-muted">Changes to your account show up here.</p>
  );
}
function Storage({ compact = false }: { compact?: boolean }) {
  const { account } = useAccount();
  const storage = account.storage,
    percentage = storage.limit > 0 ? (storage.used / storage.limit) * 100 : 0;
  const rows = [
    ["Messages", storage.messages],
    ["Saved drafts", storage.drafts],
    ["Attachments", storage.attachments],
    ["Files you uploaded", storage.sources],
  ] as const;
  const shownRows = rows.filter(([, bytes]) => bytes > 0);
  const attachmentGroups: Record<string, number> = {};
  for (const [type, bytes] of Object.entries(storage.attachmentTypes || {})) {
    const group = type.startsWith("image/")
      ? "Images"
      : type.startsWith("audio/")
        ? "Audio"
        : type.startsWith("video/")
          ? "Video"
          : /pdf|document|text\/|sheet|presentation|officedocument/.test(type)
            ? "Documents"
            : "Other files";
    attachmentGroups[group] = (attachmentGroups[group] || 0) + bytes;
  }
  return (
    <section
      className={compact ? "da-card da-storage-card" : "da-storage-page da-panel"}
      id="setting-storage-plan"
      tabIndex={-1}
    >
      <div className="da-section-heading">
        <h2 className={compact ? undefined : "sr-only"}>Storage</h2>
        {compact && (
          <NextLink className="da-text-link" href="/dashboard/storage">
            See storage <ArrowUpRightIcon size={15} aria-hidden />
          </NextLink>
        )}
      </div>
      {!compact && (
        <p className="da-muted">Mail, drafts, attachments and waiting messages all take room.</p>
      )}
      <div className="da-storage-total">
        <strong>{formatSize(storage.used)}</strong>
        <span>of {formatSize(storage.limit)} used</span>
        <span className="da-storage-percent">
          {percentage < 0.1 && percentage > 0 ? "< 0.1" : percentage.toFixed(1)}%
        </span>
      </div>
      <progress
        value={Math.min(storage.used, storage.limit)}
        max={Math.max(1, storage.limit)}
        aria-label="Storage used"
        aria-valuetext={`${formatSize(storage.used)} of ${formatSize(storage.limit)} used`}
      />
      {percentage >= 80 && (
        <p className="da-notice" role="status">
          {percentage >= 100
            ? "Your mailbox is full. Delete some mail" +
              (account.plan === "plus" ? " or files." : ", or get Plus for more room.")
            : "Your mailbox is nearly full. Delete some mail" +
              (account.plan === "plus" ? " or files." : ", or get Plus for more room.")}{" "}
          <NextLink href="/dashboard/billing">
            {account.plan === "plus" ? "See your plan" : "See Plus"}
          </NextLink>
        </p>
      )}
      <p className="da-muted da-storage-remaining">
        {formatSize(Math.max(0, storage.limit - storage.used))} free
      </p>
      {!compact && (
        <>
          {storage.breakdownAvailable && (
            <div className="da-storage-breakdown">
              {shownRows.map(([label, bytes]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{formatSize(bytes)}</strong>
                </div>
              ))}
            </div>
          )}
          {storage.breakdownAvailable && Object.keys(attachmentGroups).length > 0 && (
            <section className="da-attachment-storage" aria-label="Kinds of attachments">
              <h3>What kinds of attachments</h3>
              <div className="da-storage-breakdown">
                {Object.entries(attachmentGroups)
                  .sort((a, b) => b[1] - a[1])
                  .map(([type, bytes]) => (
                    <div key={type}>
                      <span>{type}</span>
                      <strong>{formatSize(bytes)}</strong>
                    </div>
                  ))}
              </div>
              <details>
                <summary>Exact file types</summary>
                <div className="da-storage-breakdown">
                  {Object.entries(storage.attachmentTypes || {})
                    .sort((a, b) => b[1] - a[1])
                    .map(([type, bytes]) => (
                      <div key={type}>
                        <span>{type}</span>
                        <strong>{formatSize(bytes)}</strong>
                      </div>
                    ))}
                </div>
              </details>
            </section>
          )}
          <p className="da-muted da-storage-explanation">
            {storage.breakdownAvailable
              ? "Sizes are close estimates. Files in drafts count as saved drafts."
              : "The total is exact. The details are still being counted."}
          </p>
          <div className="da-inline-actions">
            <WorkspaceLink className="wm-button" href="/webmail/trash">
              Look in Trash
            </WorkspaceLink>
            <WorkspaceLink className="wm-button" href="/webmail/search?q=has%3Aattachment">
              Find attachments
            </WorkspaceLink>
            <NextLink className="wm-button" href="/dashboard/billing">
              {account.plan === "plus" ? "Manage Plus" : "Get 1 GB with Plus"}
            </NextLink>
          </div>
        </>
      )}
    </section>
  );
}
