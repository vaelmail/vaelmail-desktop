import { AppLink as NextLink } from "@/shell/app-link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  CircleDashedIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { ShieldCheckIcon } from "@phosphor-icons/react";
import { Button, Skeleton } from "@/ui/controls";
import { securityCheckup, type CheckupItem } from "@/lib/encryption/api";
import { AccountSection, InlineError } from "./ui";
import { PanicLock } from "./security-events";
import { checklist, checkupHref, checkupScore, type ChecklistItem } from "./checkup-items";

const statusCopy: Record<CheckupItem["status"], string> = {
  ok: "Done",
  warn: "Needs a look",
  todo: "Not set up yet",
};

function ChecklistRows({ items, fixes }: { items: ChecklistItem[]; fixes: boolean }) {
  return (
    <ul className="da-checkup">
      {items.map((item) => {
        const href = fixes ? checkupHref(item.action?.href) : null;
        const quiet = item.optional && item.status !== "ok";
        return (
          <li key={item.id} className={"da-checkup-item " + item.status}>
            <span className="da-checkup-icon">
              {item.status === "ok" ? (
                <CheckCircleIcon size={20} weight="fill" aria-hidden />
              ) : item.status === "warn" ? (
                <WarningCircleIcon size={20} weight="fill" aria-hidden />
              ) : (
                <CircleDashedIcon size={20} aria-hidden />
              )}
              <span className="sr-only">{statusCopy[item.status]}: </span>
            </span>
            <div>
              <h3>
                {item.title}
                {quiet && <span className="da-checkup-optional"> (optional)</span>}
              </h3>
              <p>{item.detail}</p>
            </div>
            {href && item.action && (
              <NextLink className="wm-button" href={href}>
                {sentence(item.action.label)}
                <ArrowRightIcon size={15} aria-hidden />
              </NextLink>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const sentence = (label: string) => (label === "Rotate" ? "Replace" : label);

export function SecurityCheckup() {
  const checkup = useQuery({
    queryKey: ["security-checkup"],
    queryFn: ({ signal }) => securityCheckup(signal),
    retry: false,
  });
  const items = checklist(checkup.data || []);
  const open = checkupScore(items).missing.length;
  return (
    <>
      <AccountSection
        title="Your checklist"
        id="setting-security-checkup"
        description={
          checkup.data
            ? open
              ? `${open} ${open === 1 ? "item needs" : "items need"} a look.`
              : "Your sign-in is well protected."
            : "How your account is protected."
        }
      >
        {checkup.isPending && <Skeleton variant="panel" />}
        {checkup.error && (
          <>
            <InlineError message="We could not load your checklist." />
            <Button onClick={() => void checkup.refetch()}>Try again</Button>
          </>
        )}
        {!!items.length && <ChecklistRows items={items} fixes />}
      </AccountSection>
      <PanicLock />
    </>
  );
}

const missingShown = 3;

export function SecurityCheckupCard() {
  const checkup = useQuery({
    queryKey: ["security-checkup"],
    queryFn: ({ signal }) => securityCheckup(signal),
    retry: false,
  });
  const items = checklist(checkup.data || []);
  const { done, total, missing } = checkupScore(items);
  const ready = !!total;
  return (
    <section className="da-card da-security-card da-checkup-card">
      <div className="da-card-title">
        <h2>Security checkup</h2>
        <ShieldCheckIcon size={22} aria-hidden />
      </div>
      {checkup.isPending && <Skeleton variant="panel" />}
      {checkup.error && <p>We could not load your checklist.</p>}
      {!checkup.isPending && !checkup.error && !ready && <p>Nothing to check yet.</p>}
      {ready && (
        <>
          <div className="da-checkup-score">
            <strong>
              {done}/{total}
            </strong>
            <span>done</span>
          </div>
          <div
            className="da-checkup-bar"
            role="progressbar"
            aria-label="Checklist progress"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
          >
            {items
              .filter((item) => !item.optional)
              .map((item) => (
                <span key={item.id} className={item.status === "ok" ? "on" : ""} />
              ))}
          </div>
          <p>
            {missing.length
              ? "Not set up yet: " +
                missing
                  .slice(0, missingShown)
                  .map((item) => item.title.toLowerCase())
                  .join(", ") +
                (missing.length > missingShown ? ` and ${missing.length - missingShown} more` : "")
              : "Your sign-in is well protected."}
          </p>
        </>
      )}
      <NextLink className="da-text-link" href="/dashboard/checkup">
        {ready && missing.length ? "Finish the checklist" : "Open the checklist"}
        <ArrowRightIcon size={16} aria-hidden />
      </NextLink>
    </section>
  );
}
