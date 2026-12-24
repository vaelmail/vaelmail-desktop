const plusTerms = [1, 3, 6, 12] as const;
type PlusTerm = (typeof plusTerms)[number];

export const plusCryptoCents: Record<PlusTerm, number> = { 1: 500, 3: 1350, 6: 2500, 12: 4800 };
export const plusStarsCents: Record<PlusTerm, number> = { 1: 600, 3: 1620, 6: 3000, 12: 5760 };
export const starsPerEuro = 80;

export function euros(cents: number) {
  return (
    "€" +
    (cents / 100).toLocaleString("en-GB", {
      minimumFractionDigits: cents % 100 ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}
export function eurosDecimal(cents: number) {
  return (cents / 100).toFixed(2);
}
export function termLabel(months: PlusTerm) {
  return months === 12 ? "12 months" : months === 1 ? "1 month" : months + " months";
}
function perMonth(cents: number, months: PlusTerm) {
  return euros(Math.round(cents / months));
}

export const plusCryptoList = plusTerms.map((months) => ({
  months,
  cents: plusCryptoCents[months],
  price: euros(plusCryptoCents[months]),
  perMonth: perMonth(plusCryptoCents[months], months),
}));
export const plusStarsList = plusTerms.map((months) => ({
  months,
  cents: plusStarsCents[months],
  price: euros(plusStarsCents[months]),
  stars: (plusStarsCents[months] * starsPerEuro) / 100,
}));
