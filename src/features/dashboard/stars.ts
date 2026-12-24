import type { PrepayMonths } from "@/lib/registration";

export const starsPrices: Record<PrepayMonths, number> = { 1: 480, 3: 1296, 6: 2400, 12: 4608 };
export const starsPerEuro = 80;

export function starsLine(months: PrepayMonths) {
  const stars = starsPrices[months];
  const euros = stars / starsPerEuro;
  return `${months} ${months === 1 ? "month" : "months"}: ${stars} Stars, about €${Number.isInteger(euros) ? euros : euros.toFixed(2)}.`;
}
