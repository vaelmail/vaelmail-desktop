export type OrderView = "expired" | "settling" | "payable" | "other";

export function orderView(
  order: { state: string; deadline: string | null } | null,
  now: number,
): OrderView {
  if (!order) return "other";
  const late = !!order.deadline && Date.parse(order.deadline) <= now;
  if (order.state === "expired" || (late && order.state === "waiting")) return "expired";
  if (["paying", "confirming"].includes(order.state)) return late ? "settling" : "payable";
  return order.state === "waiting" ? "payable" : "other";
}
