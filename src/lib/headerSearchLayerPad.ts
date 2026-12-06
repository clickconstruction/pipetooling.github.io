/**
 * The padding of the header's search layer, the row that draws over the top bar while a search is typed.
 *
 * Top and bottom mirror `.appNav`, the iPhone's status-bar clamp included, so the field lands on the row it
 * replaces. Each side is the layer's own 0.25rem or the island's reach on a phone turned on its side
 * (`--app-safe-left`, `--app-safe-right` in `src/index.css`), whichever is more: the top bar under it was padded
 * that way by finding 966, and the layer over it still ran edge to edge, its field at one edge and **Back** at
 * the other (run 23, finding 967). 0px upright, in a browser tab and at a desk, where nothing moves.
 */
export const HEADER_SEARCH_LAYER_SIDE = '0.25rem'

const TOP = 'max(var(--app-nav-pad-y), var(--app-nav-safe-top, env(safe-area-inset-top, 0px)))'
const BOTTOM = 'var(--app-nav-pad-y)'

/** Top, right, bottom, left. */
export const HEADER_SEARCH_LAYER_PADDING = `${TOP} max(${HEADER_SEARCH_LAYER_SIDE}, var(--app-safe-right)) ${BOTTOM} max(${HEADER_SEARCH_LAYER_SIDE}, var(--app-safe-left))`
