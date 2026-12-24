import { copyText } from "@/lib/copy-text";
import Image from "@/ui/image";
import { AppLink as Link } from "@/shell/app-link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircleIcon, CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { CoinIcon, coinName } from "@/ui/coin-icon";
import { TelegramStarIcon } from "@/ui/telegram-star-icon";
import { orderView } from "@/lib/billing-order";
import { isStars, timeLeft, usualWait, type Order, type PayOption } from "@/lib/checkout";
import { euros, plusCryptoList, plusStarsList, termLabel } from "@/lib/pricing";
import type { PrepayMonths } from "@/lib/registration";
import type { CheckoutState } from "./use-checkout";

type Skin = "front" | "desk";
const support = "vael-support@vael.email";
const coinsShown = 6;
const cheapNetworks = ["TRON", "SOL", "TON", "POLYGON", "BSC", "ARBITRUM", "AVALANCHE"];
const stars = (months: number) => plusStarsList.find((row) => row.months === months)!;
const coins = (months: number) => plusCryptoList.find((row) => row.months === months)!;
const buttonClass = (skin: Skin, main = false) =>
  skin === "front"
    ? "fr-button" + (main ? "" : " fr-button-quiet")
    : "wm-button" + (main ? " primary" : "");

function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<"" | "done" | "blocked">("");
  const copy = () => {
    void copyText(value).then(
      () => setState("done"),
      () => setState("blocked"),
    );
    setTimeout(() => setState(""), 2400);
  };
  return (
    <button type="button" className="co-copy" onClick={copy} aria-label={"Copy " + label}>
      {state === "done" ? (
        <CheckIcon size={18} weight="bold" aria-hidden="true" />
      ) : (
        <CopyIcon size={18} aria-hidden="true" />
      )}
      <span role="status">
        {state === "done" ? "Copied" : state === "blocked" ? "Select it by hand" : "Copy"}
      </span>
    </button>
  );
}
function Address({ value }: { value: string }) {
  return (
    <code className="co-code">
      <b>{value.slice(0, 6)}</b>
      {value.slice(6, -6)}
      <b>{value.slice(-6)}</b>
    </code>
  );
}

function Choose({
  checkout,
  skin,
  renewing,
}: {
  checkout: CheckoutState;
  skin: Skin;
  renewing: boolean;
}) {
  const { months, setMonths, options, optionsLoading, open, busy, ready, pending } = checkout;
  const [way, setWay] = useState<"coins" | "stars" | null>(null),
    [picked, setPicked] = useState<{ asset: string; network: string } | null>(null);
  const [terms, setTerms] = useState(skin === "desk"),
    [all, setAll] = useState(false),
    [ack, setAck] = useState(false),
    [missing, setMissing] = useState("");
  const ackBox = useRef<HTMLInputElement>(null),
    coinBox = useRef<HTMLFieldSetElement>(null);
  const assets = options.filter(
    (option, i) => options.findIndex((o) => o.asset === option.asset) === i,
  );
  const networks = picked ? options.filter((option) => option.asset === picked.asset) : [];
  const option = networks.find((o) => o.network === picked!.network);
  const shown =
    all || assets.length <= coinsShown + 1
      ? assets
      : assets.filter((o, i) => i < coinsShown || o.asset === picked?.asset);
  const pick = (value: PayOption) => {
    setPicked({ asset: value.asset, network: value.network });
    setMissing("");
  };
  const price = coins(months).price;

  const pay = () => {
    const ask = (text: string, target: HTMLElement | null) => {
      setMissing(text);
      target?.querySelector("input")?.focus();
    };
    if (way === "coins" && !option) return ask("Pick a coin first.", coinBox.current);
    if (!ack) {
      setMissing("Please tick the box first.");
      return ackBox.current?.focus();
    }
    setMissing("");
    if (way === "stars") void checkout.payWithStars();
    else checkout.payWithCoin(option!);
  };

  if (pending) {
    return (
      <div className="co-note" role="status">
        <p>
          Your last request got no answer. Check it before you start another. Checking never makes a
          second payment.
        </p>
        <button
          type="button"
          className={buttonClass(skin, true)}
          disabled={busy}
          onClick={checkout.resume}
        >
          {busy ? "Checking…" : "Check my request"}
        </button>
      </div>
    );
  }
  return (
    <div className="co-choose">
      {terms ? (
        <fieldset className="co-terms" disabled={busy}>
          <legend>
            {renewing ? "How much time do you want to add?" : "How long do you want Plus?"}
          </legend>
          {plusCryptoList.map((row) => (
            <label key={row.months}>
              <input
                type="radio"
                name="co-term"
                checked={months === row.months}
                onChange={() => setMonths(row.months as PrepayMonths)}
              />
              <span>{termLabel(row.months)}</span>
              <b>
                {way === "stars"
                  ? stars(row.months).stars.toLocaleString("en-GB") + " Stars"
                  : row.price}
              </b>
              <small>
                {way === "stars" ? "about " + stars(row.months).price : row.perMonth + " a month"}
              </small>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="co-sum">
          <span>
            Plus for <b>{termLabel(months)}</b>
          </span>
          <button type="button" className="co-link" onClick={() => setTerms(true)}>
            Change
          </button>
        </p>
      )}

      <fieldset className="co-ways" disabled={busy}>
        <legend>How do you want to pay?</legend>
        <label>
          <input
            type="radio"
            name="co-way"
            checked={way === "coins"}
            onChange={() => {
              setWay("coins");
              setMissing("");
            }}
          />
          <span className="co-way-icons" aria-hidden="true">
            <CoinIcon asset="XMR" />
            <CoinIcon asset="BTC" />
            <CoinIcon asset="USDT" />
          </span>
          <strong>I have crypto</strong>
          <span>Monero, Bitcoin, USDT and others</span>
          <b>{price}</b>
        </label>
        <label>
          <input
            type="radio"
            name="co-way"
            checked={way === "stars"}
            onChange={() => {
              setWay("stars");
              setMissing("");
            }}
          />
          <span className="co-way-icons" aria-hidden="true">
            <TelegramStarIcon size={26} animated={false} />
          </span>
          <strong>I don’t have crypto</strong>
          <span>Pay in Telegram with Stars. You buy them there like anything in an app store</span>
          <b>
            {stars(months).stars.toLocaleString("en-GB")} Stars, about {stars(months).price}
          </b>
        </label>
      </fieldset>

      {way === "coins" && (
        <fieldset className="co-coins" ref={coinBox} disabled={busy}>
          <legend>Which coin?</legend>
          {optionsLoading && !options.length ? (
            <div className="co-coin-grid" role="status" aria-label="Loading coins">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} className="co-coin co-wait" />
              ))}
            </div>
          ) : !open || !options.length ? (
            <p className="co-note">
              {open
                ? "No coin can take this amount right now. Try a longer time, or pay with Stars."
                : "Coins are closed right now. You can still pay with Stars."}
            </p>
          ) : (
            <>
              <div className="co-coin-grid">
                {shown.map((o) => (
                  <label key={o.asset} className="co-coin">
                    <input
                      type="radio"
                      name="co-coin"
                      checked={picked?.asset === o.asset}
                      onChange={() => pick(o)}
                    />
                    <CoinIcon asset={o.asset} />
                    <span>
                      <strong>{coinName(o.asset)}</strong>
                      {coinName(o.asset) !== o.asset && <small>{o.asset}</small>}
                    </span>
                  </label>
                ))}
                {assets.length > shown.length && (
                  <button type="button" className="co-coin co-more" onClick={() => setAll(true)}>
                    {assets.length - shown.length} more
                  </button>
                )}
              </div>
              {networks.length > 1 && (
                <div
                  className="co-networks"
                  role="radiogroup"
                  aria-label={"Network for " + picked!.asset}
                >
                  <p>
                    <b>{picked!.asset} moves on several networks.</b> Pick the one your wallet sends
                    on.
                  </p>
                  <div>
                    {networks.map((o) => (
                      <label key={o.network}>
                        <input
                          type="radio"
                          name="co-network"
                          checked={picked!.network === o.network}
                          onChange={() => pick(o)}
                        />
                        {o.networkName}
                        {cheapNetworks.includes(o.network.toUpperCase()) && <small>low fee</small>}
                        {o.network.toUpperCase() === "ETH" && <small>high fee</small>}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              {option && (
                <p className="co-hint" role="status">
                  {option.estimate ? (
                    <>
                      About{" "}
                      <b>
                        {option.estimate} {option.asset}
                      </b>
                      . You see the exact amount next.{" "}
                    </>
                  ) : (
                    "You see the exact amount next. "
                  )}
                  It usually takes {usualWait(option.network)} to arrive.
                  {option.memoRequired
                    ? " This one needs an extra code, which we show you too."
                    : ""}
                </p>
              )}
            </>
          )}
        </fieldset>
      )}
      {way === "stars" && (
        <p className="co-hint">
          You open our bot in Telegram, confirm there, and Plus switches on here. You don’t have to
          sign in to VaelMail in Telegram. Telegram sees that you paid us, and we note your Telegram
          ID with the payment.
        </p>
      )}

      {way && (
        <label className="co-ack">
          <input
            ref={ackBox}
            type="checkbox"
            checked={ack}
            aria-invalid={missing.includes("tick") || undefined}
            onChange={(event) => {
              setAck(event.target.checked);
              setMissing("");
            }}
          />
          <span>
            I accept the{" "}
            <Link href="/terms" target="_blank" rel="noopener">
              terms
            </Link>
            . Payments are not refunded unless the law requires it.
          </span>
        </label>
      )}
      {missing && (
        <p className="co-bad" role="alert">
          {missing}
        </p>
      )}
      {way && (
        <button
          type="button"
          className={buttonClass(skin, true) + " co-go"}
          disabled={busy || !ready || (way === "coins" && (!open || !options.length))}
          onClick={pay}
        >
          {busy
            ? "Getting your payment ready…"
            : way === "stars"
              ? `Pay ${stars(months).stars.toLocaleString("en-GB")} Stars`
              : way === "coins" && option
                ? `Pay ${price} with ${coinName(option.asset)}`
                : `Pay ${price}`}
        </button>
      )}
      <p className="co-fine">
        {renewing ? "New time goes on top of the time you still have. " : ""}Nothing renews by
        itself.
      </p>
    </div>
  );
}

function Progress({ at, first }: { at: 0 | 1 | 2; first: string }) {
  return (
    <ol className="co-progress" aria-label="How far your payment is">
      {[first, "Arriving", "Plus is on"].map((name, i) => (
        <li key={name} data-done={i < at || undefined} aria-current={i === at ? "step" : undefined}>
          {name}
        </li>
      ))}
    </ol>
  );
}
function PayAnotherWay({
  checkout,
  order,
  skin,
}: {
  checkout: CheckoutState;
  order: Order;
  skin: Skin;
}) {
  const [asking, setAsking] = useState(false),
    ask = useRef<HTMLDivElement>(null),
    link = useRef<HTMLButtonElement>(null),
    used = useRef(false);
  useEffect(() => {
    if (asking) {
      used.current = true;
      ask.current?.focus();
    } else if (used.current) link.current?.focus();
  }, [asking]);
  const inTelegram = isStars(order);
  if (!asking)
    return (
      <button ref={link} type="button" className="co-link" onClick={() => setAsking(true)}>
        Pay another way
      </button>
    );
  return (
    <div ref={ask} tabIndex={-1} className="co-ask" role="group" aria-label="Close this payment">
      <p>
        <b>{inTelegram ? "Did you already pay in Telegram?" : "Did you already send it?"}</b> Then
        stay here, it can take a while to show up. If not, we close this payment and you choose
        again.
      </p>
      <div>
        <button
          type="button"
          className={buttonClass(skin)}
          disabled={checkout.busy}
          onClick={() => void checkout.stop(order)}
        >
          {inTelegram ? "I didn’t pay, close it" : "I sent nothing, close it"}
        </button>
        <button type="button" className={buttonClass(skin)} onClick={() => setAsking(false)}>
          Stay here
        </button>
      </div>
    </div>
  );
}

function Trouble({ order }: { order: Order }) {
  return (
    <details className="co-trouble">
      <summary>Something not right?</summary>
      <dl>
        {!isStars(order) && (
          <>
            <dt>I sent too little</dt>
            <dd>
              Exchanges often take their fee out of what you send. If less arrives, this page shows
              how much is missing and you send the rest to the same address.
            </dd>
          </>
        )}
        {!isStars(order) && (
          <>
            <dt>I used another coin or network</dt>
            <dd>We can’t count that by ourselves. Don’t send again, write to us first.</dd>
          </>
        )}
        {isStars(order) && (
          <>
            <dt>Telegram doesn’t open</dt>
            <dd>Scan the code with your phone, or open @vaelmail_bot and choose Plus there.</dd>
          </>
        )}
        <dt>I paid and nothing happens</dt>
        <dd>
          Write to <b>{support}</b> with this number: <code className="co-code">{order.id}</code>
        </dd>
      </dl>
    </details>
  );
}

function Clock({ order, now }: { order: Order; now: number }) {
  if (!order.deadline) return null;
  const at = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(
    new Date(order.deadline),
  );
  return (
    <p className="co-clock" data-soon={Date.parse(order.deadline) - now < 600_000 || undefined}>
      <b>{timeLeft(order.deadline, now)}</b> left, until {at}
    </p>
  );
}

function Send({ checkout, order, skin }: { checkout: CheckoutState; order: Order; skin: Skin }) {
  const [plain, setPlain] = useState(false);
  const due = (order.remaining || order.amount)!,
    linked = !!order.uriQr && !plain,
    code = linked ? order.uriQr! : order.qr;
  const seen = order.state !== "waiting";
  return (
    <>
      <header className="co-head">
        <h2>
          {order.remaining ? (
            <>
              Send {due} {order.asset} more
            </>
          ) : seen ? (
            "We see your payment"
          ) : (
            "Send it from your wallet"
          )}
        </h2>
        {(!seen || order.remaining) && <Clock order={order} now={checkout.now} />}
      </header>
      <Progress at={seen && !order.remaining ? 1 : 0} first="Send" />
      {order.remaining && (
        <p className="co-note" data-tone="bad" role="alert">
          <b>
            {order.received} of {order.amount} {order.asset} arrived.
          </b>{" "}
          An exchange probably took its fee out of it. Send the rest to the same address and you’re
          done.
        </p>
      )}
      {seen && !order.remaining ? (
        <p className="co-lead" role="status">
          It usually takes {usualWait(order.network)}. Please don’t pay again. You can close this
          page, Plus switches on by itself.
        </p>
      ) : (
        <>
          <div className="co-send">
            <dl>
              <div>
                <dt>Exactly this amount</dt>
                <dd>
                  <span className="co-amount">
                    {due} <small>{order.asset}</small>
                  </span>
                  <CopyButton value={due} label="amount" />
                </dd>
              </div>
              <div>
                <dt>To this address</dt>
                <dd>
                  <Address value={order.address!} />
                  <CopyButton value={order.address!} label="address" />
                </dd>
              </div>
              {order.memo && (
                <div data-must="">
                  <dt>With this extra code, or it gets lost</dt>
                  <dd>
                    <code className="co-code">{order.memo}</code>
                    <CopyButton value={order.memo} label="extra code" />
                  </dd>
                </div>
              )}
              <div>
                <dt>On this network only</dt>
                <dd>
                  <span className="co-network-name">
                    <CoinIcon asset={order.asset} />
                    {order.networkName}
                  </span>
                </dd>
              </div>
            </dl>
            {code && (
              <figure>
                <Image
                  unoptimized
                  src={code}
                  width={196}
                  height={196}
                  alt={
                    linked
                      ? "Code to scan with your wallet. It holds the address and the amount"
                      : "Code to scan with your wallet. It holds only the address"
                  }
                />
                <figcaption>
                  {linked
                    ? "Address and amount are in the code"
                    : "Only the address is in the code, so type the amount"}
                </figcaption>
                {order.uri && (
                  <a className={buttonClass(skin)} href={order.uri}>
                    Open in my wallet
                  </a>
                )}
                {order.uriQr && order.qr && (
                  <button
                    type="button"
                    className="co-link"
                    onClick={() => setPlain((value) => !value)}
                  >
                    {plain ? "Code with the amount" : "My wallet can’t read it"}
                  </button>
                )}
              </figure>
            )}
          </div>
          <p className="co-status" role="status">
            <i aria-hidden="true" />
            Waiting for your payment. This page updates by itself.
          </p>
          <p className="co-hint">
            <b>Paying from an exchange?</b> Add its fee on top, so that the full amount arrives. You
            can close this page after sending.
          </p>
        </>
      )}
      <footer className="co-foot">
        {order.state === "waiting" && (
          <PayAnotherWay checkout={checkout} order={order} skin={skin} />
        )}
        <Trouble order={order} />
      </footer>
    </>
  );
}

function SendStars({
  checkout,
  order,
  skin,
}: {
  checkout: CheckoutState;
  order: Order;
  skin: Skin;
}) {
  return (
    <>
      <header className="co-head">
        <h2>Pay {Number(order.amount).toLocaleString("en-GB")} Stars in Telegram</h2>
        <Clock order={order} now={checkout.now} />
      </header>
      <Progress at={0} first="Pay in Telegram" />
      <div className="co-stars">
        <div>
          <ol>
            <li>
              <span>
                Open Telegram and press <b>Start</b>. The bill is waiting there.
              </span>
            </li>
            <li>
              <span>No Stars yet? Telegram offers to sell you some when you pay.</span>
            </li>
            <li>
              <span>Come back here. Plus is on.</span>
            </li>
          </ol>
          {order.uri && (
            <a
              className={buttonClass(skin, true) + " co-go"}
              href={order.uri}
              target="_blank"
              rel="noopener noreferrer"
            >
              <TelegramStarIcon size={20} animated={false} />
              Open Telegram
            </a>
          )}
        </div>
        {order.uriQr && (
          <figure>
            <Image
              unoptimized
              src={order.uriQr}
              width={172}
              height={172}
              alt="Code that opens the payment in Telegram"
            />
            <figcaption>Telegram on your phone? Scan this</figcaption>
          </figure>
        )}
      </div>
      <p className="co-status" role="status">
        <i aria-hidden="true" />
        Waiting for Telegram. This page updates by itself.
      </p>
      <footer className="co-foot">
        <PayAnotherWay checkout={checkout} order={order} skin={skin} />
        <Trouble order={order} />
      </footer>
    </>
  );
}

function Result({
  title,
  tone,
  children,
  action,
}: {
  title: string;
  tone?: "bad";
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="co-result" data-tone={tone} role={tone ? "alert" : "status"}>
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}

function PaidNote({ skin, until, done }: { skin: Skin; until: string | null; done: ReactNode }) {
  return (
    <div className="co-result co-paid" role="status">
      <CheckCircleIcon size={44} weight="duotone" aria-hidden />
      {skin === "desk" && <h2>Plus is on</h2>}
      <p>
        {until ? (
          <>
            It lasts until <b>{until}</b>. We remind you before it ends, and nothing renews by
            itself.
          </>
        ) : (
          "We remind you before it ends, and nothing renews by itself."
        )}
      </p>
      {done}
    </div>
  );
}
export function PlusOn(props: { skin: Skin; until: string | null; done: ReactNode }) {
  return (
    <div className="co-frame">
      <div className="co" data-skin={props.skin}>
        <PaidNote {...props} />
      </div>
    </div>
  );
}

export function Checkout({
  checkout,
  skin,
  until,
  done,
  renewing = false,
}: {
  checkout: CheckoutState;
  skin: Skin;
  until: string | null;
  done: ReactNode;
  renewing?: boolean;
}) {
  const { order, now } = checkout,
    box = useRef<HTMLDivElement>(null),
    shown = useRef<string | null>(null);
  const view = orderView(order, now),
    key = order ? order.id + (order.state === "granted" ? ":on" : "") : null;
  useEffect(() => {
    if (shown.current === key) return;
    const first = shown.current === null && !checkout.busy && !key;
    shown.current = key;
    if (first) return;
    box.current?.focus({ preventScroll: true });
    if ((box.current?.getBoundingClientRect().top ?? 0) < 0)
      box.current?.scrollIntoView({ block: "start" });
  }, [key, checkout.busy]);
  const again = (
    <button
      type="button"
      className={buttonClass(skin, true)}
      disabled={checkout.busy}
      onClick={checkout.leave}
    >
      Start a new payment
    </button>
  );
  const write = (
    <>
      Write to <b>{support}</b> with this number: <code className="co-code">{order?.id}</code>
    </>
  );

  let body: ReactNode;
  if (!order)
    body = checkout.loading ? (
      <p className="co-lead" role="status">
        Loading your payments…
      </p>
    ) : (
      <Choose checkout={checkout} skin={skin} renewing={renewing} />
    );
  else if (order.state === "granted") {
    body = <PaidNote skin={skin} until={until} done={done} />;
  } else if (order.state === "verified_paid")
    body = (
      <>
        <Progress at={2} first={isStars(order) ? "Pay in Telegram" : "Send"} />
        <Result title="Your payment is here">Switching Plus on. This takes a few seconds.</Result>
      </>
    );
  else if (order.state === "creating" || order.state === "creation-unknown") {
    body = (
      <Result
        title="Getting your payment ready"
        action={<PayAnotherWay checkout={checkout} order={order} skin={skin} />}
      >
        The payment service hasn’t answered yet. There is no address, so there is nothing to pay.
        This page keeps checking.
      </Result>
    );
  } else if (view === "expired")
    body = (
      <Result tone="bad" title="This payment is closed" action={again}>
        {isStars(order)
          ? "Nothing was charged. Start a new one when you’re ready."
          : "Don’t send anything to its address now. If you sent it in time, Plus still switches on by itself."}
      </Result>
    );
  else if (view === "settling")
    body = (
      <>
        <Progress at={1} first="Send" />
        <Result title="We see your payment">
          It arrived in time and is waiting for the network. Please don’t pay again. You can close
          this page.
        </Result>
      </>
    );
  else if (view === "payable" && isStars(order))
    body = <SendStars checkout={checkout} order={order} skin={skin} />;
  else if (view === "payable" && order.address && order.amount)
    body = <Send checkout={checkout} order={order} skin={skin} />;
  else if (order.state === "underpaid")
    body = (
      <Result tone="bad" title="Not enough arrived" action={again}>
        An exchange often takes its fee out of the amount. {write}. We’ll sort it out.
      </Result>
    );
  else if (order.state === "failed")
    body = (
      <Result tone="bad" title="This payment didn’t go through" action={again}>
        Plus was not added.
      </Result>
    );
  else if (order.state === "refund-recorded")
    body = (
      <Result title="This payment was refunded" action={again}>
        Plus was not added for it.
      </Result>
    );
  else
    body = (
      <Result tone="bad" title="We’re checking this one by hand" action={again}>
        Plus isn’t on yet. If you sent money: {write}.
      </Result>
    );

  return (
    <div className="co-frame">
      <div
        className="co"
        data-skin={skin}
        ref={box}
        tabIndex={-1}
        aria-label="Payment"
        role="region"
      >
        {body}
        {checkout.error && (
          <div className="co-note" data-tone="bad">
            <p role="alert">{checkout.error}</p>
            <button
              type="button"
              className={buttonClass(skin)}
              disabled={checkout.busy}
              onClick={checkout.tryAgain}
            >
              Try again
            </button>
          </div>
        )}
        {checkout.historyError && !checkout.error && (
          <div className="co-note" data-tone="bad">
            <p role="alert">{checkout.historyError}</p>
            <button
              type="button"
              className={buttonClass(skin)}
              onClick={() => void checkout.loadOrders()}
            >
              Try again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export const orderPrice = (order: Order) =>
  isStars(order)
    ? stars(order.months).stars.toLocaleString("en-GB") + " Stars"
    : euros(order.eurCents);
