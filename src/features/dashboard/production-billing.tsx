import { useWindowLocation } from "@/shell/window-context";
import { useRef, useState } from "react";
import { Checkout, orderPrice } from "@/features/checkout/checkout";
import { useCheckout } from "@/features/checkout/use-checkout";
import { useMail } from "@/features/mailbox/context";
import { Button } from "@/ui/controls";
import { activeStates, isStars, stateLabel } from "@/lib/checkout";
import { plusEndingRules, plusPhase } from "@/lib/plus-ending";
import { useAccount, dateLabel } from "./context";
import { KeepAddresses } from "./keep-addresses";

const days = (n: number) => n + (n === 1 ? " day" : " days");
const monthsLabel = (m: number) => m + (m === 1 ? " month" : " months");

export function ProductionBilling() {
  const { searchParams: query } = useWindowLocation();
  const { account } = useAccount(),
    { refresh } = useMail();
  const checkout = useCheckout({
    sessionId: account.sessions.find((s) => s.current)?.id,
    months: Number(query?.get("months")),
    orderId: query?.get("order") || null,
    onGranted: () => void refresh(),
  });
  const { orders, order, loading, historyError } = checkout;
  const [visible, setVisible] = useState(5),
    card = useRef<HTMLElement>(null);
  const phase = plusPhase(account.plusExpiresAt, checkout.now || undefined);
  return (
    <>
      <section className="da-billing-current">
        <div>
          <h2>
            {phase.phase === "plus"
              ? "You have Plus until " + dateLabel(phase.until.toISOString())
              : phase.phase === "grace"
                ? "Plus ended on " + dateLabel(phase.ended.toISOString())
                : "You have the Free plan"}
          </h2>
          <p>
            {phase.phase === "plus"
              ? days(phase.daysLeft) + " left. Nothing renews by itself."
              : phase.phase === "grace"
                ? "Sending is off. Mail still arrives. You have until " +
                  dateLabel(phase.until.toISOString()) +
                  " to renew."
                : "Free receives mail. Plus also sends it. You pay ahead, and nothing renews by itself."}
          </p>
          {phase.phase !== "free" && (
            <details
              className="da-plus-ending"
              open={phase.phase === "grace" || phase.daysLeft <= 14}
            >
              <summary>What happens when Plus ends</summary>
              <ul>
                {plusEndingRules.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </section>
      {phase.phase !== "free" && (
        <KeepAddresses
          until={phase.phase === "grace" ? dateLabel(phase.until.toISOString()) : null}
        />
      )}
      <section className="da-card da-purchase-card" ref={card} tabIndex={-1}>
        <Checkout
          checkout={checkout}
          skin="desk"
          renewing={phase.phase !== "free"}
          until={account.plusExpiresAt ? dateLabel(account.plusExpiresAt) : null}
          done={
            <Button primary onClick={checkout.leave}>
              Done
            </Button>
          }
        />
      </section>
      <section className="da-section da-panel">
        <h2>Past payments</h2>
        {loading ? (
          <p role="status">Loading your payments...</p>
        ) : historyError ? (
          <p>We could not load them.</p>
        ) : orders.length ? (
          orders.slice(0, visible).map((o) => (
            <div className="da-setting-row da-history-row" key={o.id}>
              <div>
                <h3>
                  {monthsLabel(o.months)}, {orderPrice(o)}
                </h3>
                <p>
                  {dateLabel(o.createdAt)}, {isStars(o) ? "in Telegram" : o.asset}
                  {!isStars(o) && o.networkName && o.networkName !== o.asset
                    ? " on " + o.networkName
                    : ""}
                </p>
              </div>
              <div className="da-history-side">
                <span className={"da-history-state da-history-" + o.state}>
                  {stateLabel(o.state)}
                </span>
                {o.id !== order?.id && (
                  <Button
                    disabled={checkout.busy}
                    onClick={() => {
                      checkout.select(o);
                      card.current?.scrollIntoView({ block: "start" });
                      card.current?.focus({ preventScroll: true });
                    }}
                  >
                    {activeStates.includes(o.state) ? "Open" : "Details"}
                  </Button>
                )}
              </div>
            </div>
          ))
        ) : (
          <p className="da-muted">No payments yet. Your payments and their state show up here.</p>
        )}
        {orders.length > 5 && (
          <div className="da-inline-actions">
            {visible < orders.length && (
              <Button onClick={() => setVisible((n) => n + 5)}>Show more</Button>
            )}
            {visible > 5 && <Button onClick={() => setVisible(5)}>Show less</Button>}
          </div>
        )}
      </section>
    </>
  );
}
