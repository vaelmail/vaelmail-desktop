import type { VaelPlan } from "./vael";

export const prepayPeriods = [1, 3, 6, 12] as const;
export type PrepayMonths = (typeof prepayPeriods)[number];
export type RegistrationState = { plan: VaelPlan; months: PrepayMonths };

export function registrationState(query: {
  plan: string | null;
  months: string | null;
}): RegistrationState {
  return {
    plan: query.plan === "plus" ? "plus" : "free",
    months: prepayPeriods.find((period) => String(period) === query.months) ?? 1,
  };
}

export const planPrices: Record<PrepayMonths, number> = {
  1: 5,
  3: 13.5,
  6: 25,
  12: 48,
};

export function termSavingsPercent(months: PrepayMonths) {
  const monthByMonth = months * planPrices[1];
  return Math.round((1 - planPrices[months] / monthByMonth) * 100);
}

export function prepayTotal(months: PrepayMonths) {
  return planPrices[months] ?? months * 5;
}
