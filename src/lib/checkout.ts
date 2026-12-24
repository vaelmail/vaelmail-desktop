import { ApiError } from "./mail/client";

export type PayOption = {
  asset: string;
  network: string;
  networkName: string;
  confirmations: number;
  memoRequired: boolean;
  estimate?: string;
};
export type Order = {
  id: string;
  months: number;
  eurCents: number;
  state: string;
  asset: string;
  network: string;
  networkName: string;
  confirmations: number | null;
  address: string | null;
  memo: string | null;
  amount: string | null;
  received: string | null;
  remaining: string | null;
  deadline: string | null;
  createdAt: string;
  qr: string | null;
  uri?: string | null;
  uriQr?: string | null;
  warning: string;
};

export const starsNetwork = "telegram-stars";
export const isStars = (order: { network: string }) => order.network === starsNetwork;
export const activeStates = [
  "creating",
  "creation-unknown",
  "waiting",
  "paying",
  "confirming",
  "verified_paid",
];
export const terminalStates = [
  "granted",
  "failed",
  "expired",
  "refund-recorded",
  "manual-review",
  "underpaid",
];

const assetOrder = [
  "XMR",
  "BTC",
  "USDT",
  "LTC",
  "ETH",
  "SOL",
  "USDC",
  "TRX",
  "TON",
  "BNB",
  "BCH",
  "DOGE",
  "DASH",
  "DAI",
];
const networkOrder = ["TRON", "SOL", "TON", "POLYGON", "BSC", "ARBITRUM", "AVALANCHE", "ETH"];
const rank = (list: string[], value: string) => {
  const at = list.indexOf(value.toUpperCase());
  return at < 0 ? 500 : at;
};
export function compareOptions(a: PayOption, b: PayOption) {
  return (
    rank(assetOrder, a.asset) - rank(assetOrder, b.asset) ||
    a.asset.localeCompare(b.asset) ||
    rank(networkOrder, a.network) - rank(networkOrder, b.network) ||
    a.networkName.localeCompare(b.networkName)
  );
}
const usual: Record<string, string> = {
  BTC: "10 to 60 minutes",
  BCH: "10 to 60 minutes",
  XMR: "2 to 20 minutes",
  LTC: "3 to 15 minutes",
  DOGE: "2 to 15 minutes",
  DASH: "3 to 15 minutes",
  ETH: "1 to 5 minutes",
  TRON: "1 to 3 minutes",
  BSC: "1 to 3 minutes",
  POLYGON: "1 to 5 minutes",
  ARBITRUM: "1 to 5 minutes",
  AVALANCHE: "1 to 3 minutes",
  SOL: "about a minute",
  TON: "about a minute",
};
export const usualWait = (network: string) => usual[network.toUpperCase()] ?? "a few minutes";

const messages: Record<string, string> = {
  active_invoice_exists: "You already have an open payment. Finish it or close it first.",
  order_limit: "You have started a lot of payments. Wait an hour and try again.",
  asset_or_network_unavailable: "That coin isn’t available right now. Choose another.",
  payment_option_rejected: "The payment service can’t take that coin right now. Choose another.",
  checkout_unavailable: "Payments aren’t available right now. Nothing was charged.",
  metadata_unavailable: "We couldn’t load the coins. Try again in a moment.",
  provider_unavailable: "The payment service didn’t answer. Nothing was lost. Try again.",
  provider_contract: "The payment service sent a strange answer. Try again in a moment.",
  cannot_cancel_order: "A payment is already on its way, so this can’t be closed any more.",
  order_request_conflict: "That request was already used. Start again.",
  not_found: "That payment no longer exists.",
  service_unavailable: "Payments aren’t available right now. Try again in a moment.",
  unauthenticated: "You are signed out. Sign in again.",
};
export const failure = (cause: unknown) =>
  (cause instanceof ApiError && (messages[cause.detail?.code] || cause.message)) ||
  "We couldn’t load your payment. Try again to check it.";

const labels: Record<string, string> = {
  creating: "Getting payment details",
  "creation-unknown": "Getting payment details",
  waiting: "Waiting for payment",
  paying: "Payment seen",
  confirming: "Waiting for the network",
  verified_paid: "Payment checked",
  granted: "Paid",
  underpaid: "Not enough arrived",
  expired: "Closed",
  failed: "Didn’t go through",
  "manual-review": "We are checking it by hand",
  "refund-recorded": "Refunded",
};
export const stateLabel = (state: string) => labels[state] ?? state.replace(/[_-]/g, " ");
export function timeLeft(deadline: string, now: number) {
  const seconds = Math.max(0, Math.floor((Date.parse(deadline) - now) / 1000)),
    minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return minutes >= 10 ? minutes + " min" : `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
