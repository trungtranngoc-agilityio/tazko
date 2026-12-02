/** `ids` with `id` put in, smallest first, or taken out. */
export function toggled(ids: number[], id: number, on: boolean): number[] {
  const rest = ids.filter((other) => other !== id);
  return on ? [...rest, id].sort((a, b) => a - b) : rest;
}
