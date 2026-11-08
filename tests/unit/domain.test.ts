import { describe, expect, it } from "vitest";
import { isValidSiren, normalizeSiren } from "@/lib/domain/siren";
import { addMonths, computeExpiry, daysUntil, requiredDocumentTypes } from "@/lib/domain/documents";
import { DEPARTMENTS, isValidDepartment } from "@/lib/domain/departments";

describe("SIREN", () => {
  it("accepts valid numbers, with spaces", () => {
    expect(isValidSiren("999 990 013")).toBe(true);
    expect(normalizeSiren("999.990.013")).toBe("999990013");
  });
  it("rejects bad checksums and wrong lengths", () => {
    expect(isValidSiren("999990014")).toBe(false);
    expect(isValidSiren("12345678")).toBe(false);
    expect(isValidSiren("abcdefghi")).toBe(false);
  });
  it("accepts La Poste exception", () => {
    expect(isValidSiren("356000000")).toBe(true);
  });
});

describe("documents", () => {
  it("installers and crews need décennale + RGE", () => {
    expect(requiredDocumentTypes("installateur")).toContain("rge");
    expect(requiredDocumentTypes("equipe_pose")).toContain("decennale");
    expect(requiredDocumentTypes("regie")).toEqual(["kbis", "urssaf", "rc_pro"]);
  });
  it("Kbis is valid 3 months after issue, URSSAF 6 months", () => {
    expect(computeExpiry("kbis", "2026-01-15")).toBe("2026-04-15");
    expect(computeExpiry("urssaf", "2026-01-15")).toBe("2026-07-15");
    expect(computeExpiry("rc_pro", "2026-12-31")).toBe("2026-12-31");
  });
  it("clamps to end of month", () => {
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
  });
  it("counts days until expiry", () => {
    expect(daysUntil("2026-11-18", new Date(2026, 10, 8))).toBe(10);
    expect(daysUntil("2026-11-01", new Date(2026, 10, 8))).toBe(-7);
  });
});

describe("departments", () => {
  it("has 101 departments incl. Corsica and overseas", () => {
    expect(DEPARTMENTS).toHaveLength(101);
    expect(isValidDepartment("2A")).toBe(true);
    expect(isValidDepartment("974")).toBe(true);
    expect(isValidDepartment("20")).toBe(false);
    expect(isValidDepartment("96")).toBe(false);
  });
});

import { subcontractingRankError } from "@/lib/domain/subcontracting";

describe("subcontracting rank", () => {
  it("refuses rank 3 only on aided single-family homes", () => {
    expect(subcontractingRankError(true, "maison_individuelle", 2)).toMatch(/rang 3/);
    expect(subcontractingRankError(true, "maison_individuelle", 1)).toBeNull();
    expect(subcontractingRankError(false, "maison_individuelle", 2)).toBeNull();
    expect(subcontractingRankError(true, "autre", 2)).toBeNull();
  });
});
