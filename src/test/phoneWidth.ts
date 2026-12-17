/**
 * A render smoke's width: makes `window.matchMedia` answer the phone query `(max-width: 640px)` as `narrow` says, the
 * query `useNarrowViewport640` asks. Call it before the render, and put `stubPhoneWidth(false)` in `afterEach` so the
 * next test reads a desk again.
 */
export function stubPhoneWidth(narrow: boolean): void {
  answerMedia((query) => narrow && query.includes('max-width: 640px'))
}

/** A window this many pixels wide, for a screen that asks its own widths. Every `max-width` and `min-width` is answered. */
export function stubWindowWidth(px: number): void {
  const ask = (query: string, edge: string) => Number(query.match(new RegExp(`${edge}-width: (\\d+)px`))?.[1] ?? px)
  answerMedia((query) => /(max|min)-width/.test(query) && px <= ask(query, 'max') && px >= ask(query, 'min'))
}

function answerMedia(matches: (query: string) => boolean): void {
  const answer = (query: string) => ({
    matches: matches(query),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: answer })
}
