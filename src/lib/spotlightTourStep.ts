/**
 * One stop of a spotlight walk (`SpotlightTour`): the control it points at and the words on its card.
 *
 * Its home is here, under `src/lib`, so a kernel that holds a page's stops can name the type without reading the
 * component (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/components/SpotlightTour.tsx` exports it again, so a component or a page may read it from either.
 */
export type SpotlightTourStep = {
  /** Matches a `data-tour="<anchor>"` attribute on the page. */
  anchor: string
  title: string
  body: string
  /**
   * v2.4067: when set, a step whose anchor is not on the page is still shown — the card
   * centers over the dimmed page and this line says what will appear and when. Without
   * it the caller should drop absent steps with `spotlightTourStepsPresent`.
   */
  missingBody?: string
  /**
   * A stop about no one control (2026-10-04): the card centers over the dimmed page, with no
   * hole and nothing "missing". The anchor is only its name.
   */
  center?: boolean
  /** Words and what they mean, listed under the body: a page of terms before the stops that use them. */
  terms?: ReadonlyArray<{ word: string; means: string }>
  /**
   * A framed example under the body (v2.5553, GC's Gaps stop): one line as a page draws it,
   * part by part, so the stop shows the thing instead of describing it. A part with `means` is
   * underlined and carries that label beneath it; a part without joins the labelled ones. `tone`
   * `'red'` draws the line in the page's warning red. `after` is the sentence under the panel.
   */
  example?: {
    /** Where the line is seen, in small capitals over the panel. */
    caption: string
    parts: ReadonlyArray<{ words: string; means?: string }>
    tone?: 'red' | 'plain'
    after?: string
  }
  /**
   * A guide of the stop's own (v2.5783, GC's Gaps stop): a link under the body, which closes the walk.
   * The footer's `guideHref` stays the whole page's guide; this is the one stop's.
   */
  guide?: { href: string; label: string }
}

/** The steps whose anchors are actually on the page right now, plus the ones that carry a `missingBody`. */
export function spotlightTourStepsPresent(steps: SpotlightTourStep[]): SpotlightTourStep[] {
  return steps.filter((s) => s.center === true || s.missingBody != null || document.querySelector(`[data-tour="${s.anchor}"]`) != null)
}
