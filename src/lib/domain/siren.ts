/** Normalises user input ("123 456 789") to 9 digits, or null if impossible. */
export function normalizeSiren(input: string): string | null {
  const digits = input.replace(/[\s.-]/g, "");
  return /^\d{9}$/.test(digits) ? digits : null;
}

/** SIREN numbers carry a Luhn checksum. La Poste (356000000) is the documented exception. */
export function isValidSiren(input: string): boolean {
  const siren = normalizeSiren(input);
  if (!siren) return false;
  if (siren === "356000000") return true;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let d = Number(siren[8 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}
