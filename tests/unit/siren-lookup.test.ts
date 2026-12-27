import { describe, expect, it } from "vitest";
import { lookupSiren, parseSirenResponse } from "@/lib/verification/siren-lookup";

const sample = {
  results: [
    {
      siren: "552081317",
      nom_complet: "ELECTRICITE DE FRANCE (EDF)",
      nom_raison_sociale: "ELECTRICITE DE FRANCE",
      etat_administratif: "A",
      activite_principale: "35.11Z",
      siege: { adresse: "22-30 AVENUE DE WAGRAM 75008 PARIS" },
    },
  ],
};

describe("SIREN lookup (API Recherche d'entreprises)", () => {
  it("parses an active company in a relevant activity", () => {
    expect(parseSirenResponse(sample, "552081317")).toEqual({
      found: true, name: "ELECTRICITE DE FRANCE", active: true, naf: "35.11Z",
      address: "22-30 AVENUE DE WAGRAM 75008 PARIS", relevantActivity: true,
    });
  });

  it("flags closed companies and unrelated activities", () => {
    const closed = { results: [{ ...sample.results[0], etat_administratif: "C", activite_principale: "56.10A" }] };
    const r = parseSirenResponse(closed, "552081317");
    expect(r.active).toBe(false);
    expect(r.relevantActivity).toBe(false);
  });

  it("ignores results for another SIREN", () => {
    expect(parseSirenResponse(sample, "123456789")).toEqual({ found: false });
  });

  it("never throws when the API is down", async () => {
    const failing = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
    expect(await lookupSiren("552081317", failing)).toBeNull();
    const notOk = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
    expect(await lookupSiren("552081317", notOk)).toBeNull();
    const ok = (async () => Response.json(sample)) as unknown as typeof fetch;
    expect((await lookupSiren("552081317", ok))?.name).toBe("ELECTRICITE DE FRANCE");
  });
});
