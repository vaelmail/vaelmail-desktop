import { format, startOfWeek } from "date-fns";
import { TZDate } from "@date-fns/tz";
export function mailDate(value: string, pattern: string, timezone: string) {
  return format(new TZDate(value, timezone), pattern);
}

export function mailPeriod(value: string, timezone: string, now = new Date()) {
  const date = new TZDate(value, timezone),
    today = new TZDate(now, timezone);
  if (!Number.isFinite(date.getTime())) return "Older";
  if (format(date, "yyyy-MM-dd") === format(today, "yyyy-MM-dd")) return "Today";
  if (date >= startOfWeek(today, { weekStartsOn: 1 })) return "This Week";
  if (format(date, "yyyy-MM") === format(today, "yyyy-MM")) return "This Month";
  return "Older";
}

export type TimeChoice = { label: string; at: Date };

function localDay(now: Date, days: number, hour: number) {
  const at = new Date(now);
  at.setDate(at.getDate() + days);
  at.setHours(hour, 0, 0, 0);
  return at;
}

export function snoozeChoices(now = new Date()): TimeChoice[] {
  const day = now.getDay();
  const tomorrow = localDay(now, 1, 8);
  const saturday = localDay(now, (6 - day + 7) % 7 || 7, 9);
  const monday = localDay(now, (1 - day + 7) % 7 || 7, 8);
  return [
    ...(now.getHours() < 17 ? [{ label: "This evening, 18:00", at: localDay(now, 0, 18) }] : []),
    { label: "Tomorrow, 08:00", at: tomorrow },
    ...(day === 5 || day === 6 ? [] : [{ label: "Saturday, 09:00", at: saturday }]),
    ...(day === 0 ? [] : [{ label: "Next Monday, 08:00", at: monday }]),
  ];
}

export function sendLaterChoices(now = new Date()): TimeChoice[] {
  const day = now.getDay();
  return [
    { label: "In 1 hour", at: new Date(now.getTime() + 3_600_000) },
    { label: "Tomorrow, 08:00", at: localDay(now, 1, 8) },
    ...(day === 0
      ? []
      : [{ label: "Monday, 08:00", at: localDay(now, (1 - day + 7) % 7 || 7, 8) }]),
  ];
}

export function localInputValue(date: Date) {
  return format(date, "yyyy-MM-dd'T'HH:mm");
}
