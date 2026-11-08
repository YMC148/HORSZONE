/**
 * Mirror of public.subcontracting_rank_error() for instant feedback in the form.
 * The database function remains the source of truth.
 */
export function subcontractingRankError(isAided: boolean, building: string, publisherRank: number): string | null {
  if (isAided && building === "maison_individuelle" && publisherRank >= 2) {
    return (
      `Publication refusée : tu es déjà sous-traitant de rang ${publisherRank}. Sur un chantier financé par une aide publique ` +
      `en maison individuelle, la loi limite la sous-traitance à 2 rangs : l'équipe qui prendrait ce chantier serait au rang ${publisherRank + 1}.`
    );
  }
  return null;
}
