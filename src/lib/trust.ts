/**
 * True only for events the user actually produced. Page scripts can dispatch synthetic
 * events at our UI; those must never drive the screenshot picker. Isolated in its own
 * module so tests (whose synthetic events are untrusted) can mock it.
 */
export function isTrusted(e: Event): boolean {
  return e.isTrusted === true;
}
