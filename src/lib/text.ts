// Kleine Helfer für deutsche Texte: Plural, Zahlen mit Einheit.
// Zahl und Wort werden mit geschütztem Leerzeichen verbunden, damit sie nicht getrennt umbrechen.

export const NBSP = ' ';

/** Wort passend zur Anzahl: plural(1, 'Tag', 'Tage') → „Tag“, plural(2, …) → „Tage“ */
export const plural = (n: number, one: string, many: string) => (Math.abs(n) === 1 ? one : many);

/** Zahl im deutschen Format (Tausenderpunkt, Dezimalkomma) */
export function num(n: number, maxFractionDigits = 0): string {
  if (!Number.isFinite(n)) return '–';
  return n.toLocaleString('de-DE', { maximumFractionDigits: maxFractionDigits });
}

/** Anzahl mit passendem Wort: count(3, 'Satz', 'Sätze') → „3 Sätze“ */
export const count = (n: number, one: string, many: string, maxFractionDigits = 0) =>
  `${num(n, maxFractionDigits)}${NBSP}${plural(n, one, many)}`;

/** Zahl mit Einheit: unitText(1200, 'kcal') → „1.200 kcal“ */
export const unitText = (n: number, unit: string, maxFractionDigits = 0) => `${num(n, maxFractionDigits)}${NBSP}${unit}`;
