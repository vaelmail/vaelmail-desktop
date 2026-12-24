import * as openpgp from "openpgp";
import { conversation, mail } from "./data";

const key = "7KQ2M4XWR9TD0B3HNZ6PJ5VCE8FGAY1S";
const passphrase = "mock-passphrase";

type Upload = { publicKey: string; privateKey: string; fingerprint: string };
type Reply = { status: number; value: unknown };

const vault: { state: "off" | "enabled"; unlocked: boolean; pgp: Upload | null } = {
  state: "off",
  unlocked: true,
  pgp: null,
};
const sources = new Map<string, string>();

const ok = (value: unknown): Reply => ({ status: 200, value });

export const mailboxLocked = () => vault.state === "enabled" && !vault.unlocked;

export const lockedReply: Reply = {
  status: 423,
  value: { code: "mailbox_locked", message: "The mailbox is locked." },
};

function status() {
  return {
    state: vault.state,
    unlocked: vault.unlocked,
    unlockRequired: mailboxLocked(),
    migrate: { total: mail.size, done: mail.size },
    pgp: vault.pgp && { fingerprint: vault.pgp.fingerprint, publicKey: vault.pgp.publicKey },
    backupRetentionDays: 7,
    imapClients: 0,
  };
}

async function deliverEncrypted(publicKey: string) {
  const inner = [
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Only your key opens this. The spare key is under the blue pot.",
  ].join("\r\n");
  const armored = await openpgp.encrypt({
    message: await openpgp.createMessage({ text: inner }),
    encryptionKeys: await openpgp.readKey({ armoredKey: publicKey }),
  });
  const id = "sealed";
  sources.set(
    `${id}-m1`,
    [
      'Content-Type: multipart/encrypted; protocol="application/pgp-encrypted"; boundary="seal"',
      "",
      "--seal",
      "Content-Type: application/pgp-encrypted",
      "",
      "Version: 1",
      "",
      "--seal",
      "Content-Type: application/octet-stream",
      "",
      String(armored),
      "--seal--",
      "",
    ].join("\r\n"),
  );
  mail.set(id, {
    seed: {
      id,
      from: { name: "Mara Ellis", email: "mara@example.org" },
      subject: "Where the spare key is",
      preview: "Encrypted message",
      minutes: 0,
      html: "",
      contentType: 'multipart/encrypted; protocol="application/pgp-encrypted"',
    },
    folder: "inbox",
    unread: true,
    starred: false,
    labelIds: [],
    snoozedUntil: null,
  });
}

export function encryptionRoutes(action: string, body: unknown): Reply {
  const input = (body ?? {}) as Record<string, unknown>;
  switch (action) {
    case "begin":
      return ok({ key, grant: "mock-grant", pgpPassphrase: passphrase });
    case "enable":
      vault.state = "enabled";
      vault.unlocked = true;
      vault.pgp = (input.pgp as Upload | undefined) ?? null;
      if (vault.pgp) void deliverEncrypted(vault.pgp.publicKey);
      return ok({ state: vault.state });
    case "unlock":
      if (input.key !== key) {
        return { status: 403, value: { code: "invalid_key", message: "That key does not fit." } };
      }
      vault.unlocked = true;
      return ok({ unlocked: true });
    case "lock":
      vault.unlocked = false;
      return ok({});
    case "disable":
      vault.state = "off";
      vault.unlocked = true;
      return ok({ state: vault.state });
    case "pgp-secret":
      if (mailboxLocked()) return lockedReply;
      return ok({ passphrase, privateKey: vault.pgp?.privateKey });
    default:
      return ok(status());
  }
}

export function sourceOf(messageId: string): string | null {
  const sealed = sources.get(messageId);
  if (sealed) return sealed;
  const message = conversation(messageId.replace(/-m\d+$/, ""))?.messages[0];
  return message
    ? `From: ${message.from.email}\r\nSubject: ${message.subject}\r\n\r\n${message.text}`
    : null;
}
