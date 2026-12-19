export const DEFAULT_MERGE_DELTA_E = 2;

/** A number 0–10 in steps of 0.5. */
export function isMergeDeltaE(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10 && Number.isInteger(v * 2);
}
