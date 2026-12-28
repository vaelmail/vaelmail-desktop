import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ComputerSettings } from "@/features/computer";
import { ProductionData } from "@/features/dashboard/production-data";
import { ProductionSecurity } from "@/features/dashboard/production-security";
import { useMail } from "@/features/mailbox/context";
import type { SettingsPage } from "@/lib/desktop/registry";
import { searchSettings, settingId } from "@/lib/mail/settings-registry";
import { useWindowCloseGuard } from "@/shell/close-guard";
import { useWindowLocation } from "@/shell/window-context";
import { Button, Loading, MailLink } from "@/ui/controls";
import { AccountGate } from "./account-gate";
import { AddressSettings } from "./addresses";
import { GeneralSettings } from "./general";
import { MailSettings } from "./mail";
import { PrivacySettings } from "./privacy";

const StorageSettings = lazy(() =>
  import("./storage").then((module) => ({ default: module.StorageSettings })),
);

const pages: [SettingsPage, string][] = [
  ["general", "General"],
  ["mail", "Mail"],
  ["addresses", "Addresses"],
  ["privacy", "Privacy"],
  ["sign-in", "Sign-in"],
  ["storage", "Storage and plan"],
  ["computer", "This computer"],
  ["data", "Your data"],
];

function Page({ page }: { page: SettingsPage }) {
  switch (page) {
    case "general":
      return <GeneralSettings />;
    case "mail":
      return <MailSettings />;
    case "addresses":
      return <AddressSettings />;
    case "privacy":
      return <PrivacySettings />;
    case "sign-in":
      return (
        <AccountGate>
          <ProductionSecurity />
        </AccountGate>
      );
    case "storage":
      return (
        <Suspense fallback={<Loading />}>
          <StorageSettings />
        </Suspense>
      );
    case "computer":
      return <ComputerSettings />;
    case "data":
      return (
        <AccountGate>
          <ProductionData />
        </AccountGate>
      );
  }
}

const saveLabels = { idle: "", saving: "Saving…", saved: "Saved", failed: "Not saved" };

export function SettingsPanel() {
  const { pathname, searchParams, href } = useWindowLocation();
  const { settingsSave, retrySettings } = useMail();
  const [query, setQuery] = useState("");
  const page = (pathname.split("/")[3] ?? "general") as SettingsPage;
  const control = searchParams.get("control");
  const body = useRef<HTMLDivElement>(null);
  const label = pages.find(([id]) => id === page)?.[1] ?? "General";

  useWindowCloseGuard(() => {
    if (settingsSave.status === "saving" || settingsSave.status === "failed")
      throw new Error("Your last change is not saved yet. Save it before you leave Settings.");
  });

  useEffect(() => {
    const container = body.current;
    if (!container) return;
    if (!control) {
      container.scrollTo({ top: 0 });
      return;
    }
    const reveal = () => {
      const row = container.querySelector<HTMLElement>("#" + CSS.escape(control));
      if (!row) return false;
      row.scrollIntoView({ block: "center" });
      row.setAttribute("data-found", "");
      (row.querySelector<HTMLElement>("input,textarea,button,a") ?? row).focus({
        preventScroll: true,
      });
      window.setTimeout(() => row.removeAttribute("data-found"), 2400);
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
  }, [control, href]);

  const found = query.trim() ? searchSettings(query) : [];

  return (
    <div className="wm-settings" data-settings-page={page}>
      <nav className="wm-settings-nav" aria-label="Settings">
        <h1>Settings</h1>
        <input
          type="search"
          aria-label="Find a setting"
          placeholder="Find a setting"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query.trim() ? (
          <>
            {found.map((entry) => (
              <MailLink
                key={entry.title}
                href={entry.href + "?control=" + settingId(entry.anchor)}
                onClick={() => setQuery("")}
              >
                {entry.title}
              </MailLink>
            ))}
            {!found.length && (
              <p className="wm-muted" role="status">
                No setting is called that.
              </p>
            )}
          </>
        ) : (
          pages.map(([id, name]) => (
            <MailLink
              key={id}
              href={"/webmail/settings/" + id}
              aria-current={id === page ? "page" : undefined}
            >
              {name}
            </MailLink>
          ))
        )}
      </nav>
      <div className="wm-settings-scroll" ref={body}>
        <div className="wm-settings-body">
          <header>
            <h1>{label}</h1>
            <span className="wm-muted" role="status">
              {saveLabels[settingsSave.status]}
            </span>
          </header>
          {settingsSave.status === "failed" && (
            <div className="wm-notice" data-tone="bad" role="alert">
              <p>{settingsSave.error || "We could not save your change."}</p>
              <Button onClick={() => void retrySettings()}>Try again</Button>
            </div>
          )}
          <Page key={page} page={page} />
        </div>
      </div>
    </div>
  );
}
