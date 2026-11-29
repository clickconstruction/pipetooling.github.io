/**
 * The event a changed work order raises, and the call that raises it: every mounted reader of work orders reads again on it.
 * Their home is here, under `src/lib`, so the lowest layer can name them without reading the hook
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/hooks/useJobWorkOrderCoverage.ts` exports them again.
 */

export const WORK_ORDER_CHANGED_EVENT = 'work-order-changed'

/** Tell every mounted coverage reader that a work order changed. */
export function emitWorkOrderChanged(): void {
  window.dispatchEvent(new Event(WORK_ORDER_CHANGED_EVENT))
}
