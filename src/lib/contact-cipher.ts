/** Pure implementation; import from "@/lib/crypto" in app code (server-only guard). */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** Client contact details, stored encrypted. */
export type ClientContact = {
  name: string;
  phone: string;
  address: string;
  email?: string;
};

function key(): Buffer {
  const raw = process.env.CONTACTS_ENCRYPTION_KEY;
  const buf = raw ? Buffer.from(raw, "base64") : Buffer.alloc(0);
  if (buf.length !== 32) throw new Error("CONTACTS_ENCRYPTION_KEY must be 32 bytes, base64-encoded");
  return buf;
}

/** AES-256-GCM. Format: v1:<iv>:<tag>:<ciphertext>, base64 parts. */
export function encryptContact(contact: ClientContact): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(JSON.stringify(contact), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), ct.toString("base64")].join(":");
}

export function decryptContact(payload: string): ClientContact {
  const [version, iv, tag, ct] = payload.split(":");
  if (version !== "v1" || !iv || !tag || !ct) throw new Error("Unknown contact payload format");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const pt = Buffer.concat([decipher.update(Buffer.from(ct, "base64")), decipher.final()]);
  return JSON.parse(pt.toString("utf8")) as ClientContact;
}
