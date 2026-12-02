/** The colours a card cover takes (and later a label), in the prototype's
 * order; each has a `.swatch-<key>` class in index.css and a name in i18n. */
export const PALETTE = [
  "indigo",
  "teal",
  "pink",
  "red",
  "amber",
  "slate",
  "green",
  "orange",
] as const;

export type PaletteKey = (typeof PALETTE)[number];

/** Whether the server's colour key is one this web app can paint; an
 * unknown key, from a newer release or the API, is shown as no colour. */
export function inPalette(key: string | null): key is PaletteKey {
  return key !== null && (PALETTE as readonly string[]).includes(key);
}
