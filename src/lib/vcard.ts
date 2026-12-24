import { resourceSchema } from "@/lib/mail/validation";

export type VCardPerson = { name: string; emails: string[]; notes: string };
export type VCardResult = { found: number; withoutEmail: number; people: VCardPerson[] };

const emailSchema = resourceSchema("contacts").shape.emails.element;
const byteOrderMark = 0xfeff;
const isQuotedPrintable = (line: string) => /^[^:]*;(ENCODING=)?QUOTED-PRINTABLE[;:]/i.test(line);

function logicalLines(text: string): string[] {
  const lines: string[] = [];
  let soft = false;
  const body = text.charCodeAt(0) === byteOrderMark ? text.slice(1) : text;
  for (const raw of body.split(/\r\n|\n|\r/)) {
    const last = lines.length - 1;
    if (soft) lines[last] += raw.replace(/^[ \t]/, "");
    else if (last >= 0 && /^[ \t]/.test(raw)) lines[last] += raw.slice(1);
    else lines.push(raw);
    const line = lines[lines.length - 1] ?? "";
    soft = line.endsWith("=") && isQuotedPrintable(line);
    if (soft) lines[lines.length - 1] = line.slice(0, -1);
  }
  return lines;
}

function decodeQuotedPrintable(value: string, charset: string): string {
  const bytes: number[] = [];
  const encoder = new TextEncoder();
  for (const part of value.split(/(=[0-9A-Fa-f]{2})/)) {
    if (/^=[0-9A-Fa-f]{2}$/.test(part)) bytes.push(parseInt(part.slice(1), 16));
    else for (const byte of encoder.encode(part)) bytes.push(byte);
  }
  try {
    return new TextDecoder(charset).decode(new Uint8Array(bytes));
  } catch {
    return new TextDecoder().decode(new Uint8Array(bytes));
  }
}

const unescapeText = (value: string) =>
  value.replace(/\\([\\;,nN])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c));

const fields = (value: string) =>
  (value.match(/(?:\\.|[^\\;])*(?:;|$)/g) ?? []).map((part) =>
    unescapeText(part.replace(/;$/, "")).trim(),
  );

type Card = { fn: string; n: string[]; org: string; emails: string[]; notes: string[] };

function person(card: Card): VCardPerson {
  const [family = "", given = "", middle = "", prefix = "", suffix = ""] = card.n;
  const emails: string[] = [];
  for (const value of card.emails) {
    const email = value.trim().replace(/^mailto:/i, "");
    if (
      emailSchema.safeParse(email).success &&
      !emails.some((e) => e.toLowerCase() === email.toLowerCase())
    )
      emails.push(email);
  }
  const name =
    card.fn ||
    [prefix, given, middle, family, suffix].filter(Boolean).join(" ") ||
    card.org ||
    emails[0] ||
    "";
  return {
    name: name.slice(0, 200),
    emails: emails.slice(0, 10),
    notes: card.notes.join("\n").slice(0, 5000),
  };
}

export function parseVCards(text: string): VCardResult {
  const result: VCardResult = { found: 0, withoutEmail: 0, people: [] };
  let card: Card | null = null;
  for (const line of logicalLines(text)) {
    const colon = line.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    if (colon < 0) continue;
    const [head = "", ...params] = line.slice(0, colon).split(";");
    const key = head
      .slice(head.lastIndexOf(".") + 1)
      .trim()
      .toUpperCase();
    let value = line.slice(colon + 1);
    if (key === "BEGIN" && value.trim().toUpperCase() === "VCARD") {
      card = { fn: "", n: [], org: "", emails: [], notes: [] };
      continue;
    }
    if (!card) continue;
    if (key === "END" && value.trim().toUpperCase() === "VCARD") {
      const entry = person(card);
      card = null;
      result.found++;
      if (entry.emails.length) result.people.push(entry);
      else result.withoutEmail++;
      continue;
    }
    if (!["FN", "N", "ORG", "EMAIL", "NOTE"].includes(key)) continue;
    if (params.some((p) => /^(ENCODING=)?QUOTED-PRINTABLE$/i.test(p))) {
      const charset = params.map((p) => /^CHARSET=(.+)$/i.exec(p)?.[1]).find(Boolean) ?? "utf-8";
      value = decodeQuotedPrintable(value, charset);
    }
    if (key === "FN") card.fn = unescapeText(value).trim();
    else if (key === "N") card.n = fields(value);
    else if (key === "ORG") card.org = fields(value).filter(Boolean).join(", ");
    else if (key === "EMAIL") card.emails.push(unescapeText(value));
    else if (value.trim()) card.notes.push(unescapeText(value).trim());
  }
  return result;
}
