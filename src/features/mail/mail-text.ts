import { formatBytes } from "@/lib/mail/types";

export function count(total: number, noun: string) {
  return total + " " + noun + (total === 1 ? "" : "s");
}

export function sizeText(bytes: number) {
  return formatBytes(bytes)
    .replace(
      /(\d) ([kmg]?b)$/i,
      (_, digit: string, unit: string) => digit + " " + unit.toUpperCase(),
    )
    .replace(".0 ", " ");
}

const folderNames: Record<string, string> = { all: "All mail", snoozed: "Later" };

export function folderName(view: string) {
  return folderNames[view] ?? (view ? view[0]!.toUpperCase() + view.slice(1) : "");
}

export function loadError(error: Error) {
  return error instanceof TypeError
    ? new Error("We could not reach your mailbox. Check your internet, then try again.")
    : error;
}
