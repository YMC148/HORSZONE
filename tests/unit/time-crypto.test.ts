import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { parisLocalToUtc, utcToParisParts } from "@/lib/domain/time";



describe("Paris time", () => {
  it("converts winter and summer local times", () => {
    expect(parisLocalToUtc("2026-12-01", "14:30").toISOString()).toBe("2026-12-01T13:30:00.000Z");
    expect(parisLocalToUtc("2026-07-01", "14:30").toISOString()).toBe("2026-07-01T12:30:00.000Z");
  });
  it("round-trips", () => {
    expect(utcToParisParts(new Date("2026-07-01T12:30:00Z"))).toEqual({ date: "2026-07-01", time: "14:30" });
  });
});

describe("contact encryption", () => {
  it("round-trips and cannot be read with another key", async () => {
    process.env.CONTACTS_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    const { encryptContact, decryptContact } = await import("@/lib/contact-cipher");
    const c = { name: "Mme Dupont", phone: "0612345678", address: "1 rue des Lilas 33000 Bordeaux" };
    const enc = encryptContact(c);
    expect(enc.startsWith("v1:")).toBe(true);
    expect(enc).not.toContain("Dupont");
    expect(decryptContact(enc)).toEqual(c);
    process.env.CONTACTS_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    expect(() => decryptContact(enc)).toThrow();
  });
});
