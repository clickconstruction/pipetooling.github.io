import type { SpotlightTourStep } from '../spotlightTourStep'

/**
 * GC mode, Tour GC projects on real data (v2.4838; the plan is `to-dos/gc-mode/mockups/new-here-real.md` on
 * branch spike/gc-mode). The walk of the GC projects page as it is on main: the switch, New
 * project, a project's card and its windows, the gaps and the scope book. The prototype's board
 * stops come back with the board (door 2).
 *
 * Anchors are named for the thing, not the place, so a move of the cards onto a project's own page
 * carries them. `tour.test.ts` reads the page's source and fails when an anchor or a label a stop
 * names is gone. The words follow `src/lib/plainWords.ts`.
 */
/** The guide the Gaps stop and the card's red gap line open (v2.5783). `tour.test.ts` checks the file exists. */
export const GC_GAPS_GUIDE_SLUG = 'fill-the-gaps-between-trades-on-a-gc-project'

export const GC_NEW_HERE_STEPS: SpotlightTourStep[] = [
  {
    anchor: 'gc-mode-switch',
    title: 'GC mode',
    body: 'In GC mode we are the general contractor. We hire a company for each trade, and they quote to us. Press Trades to go back to the Bids page.',
  },
  {
    anchor: 'gc-new-project',
    title: 'Start a project',
    body: 'A GC project starts the day its plans come in. Press New project. The window has four steps: the project, the plans, the trades and each scope. Press Create the project at the end.',
  },
  {
    anchor: 'gc-project-card',
    title: "A project's card",
    body: 'Each project gets a card like this one. It says how many sets of plans came in and how many sheets the newest has. The trades are listed below, each with its budget and its scope lines.',
    missingBody: 'No GC project yet. Its card shows here once you press New project.',
  },
  {
    anchor: 'gc-drive',
    title: 'The plans in Drive',
    body: 'The plans live in Google Drive. Press Make the Drive folder once for each project. The words beside the plans link say who can open them. Fix the sharing in Drive, then press Check again.',
    missingBody: 'No GC project yet. Each project keeps its plans in a Drive folder.',
  },
  {
    anchor: 'gc-plans',
    title: 'Read the plans',
    body: 'Press The plans to see every sheet and section. Pick a set to see the plans as they stood then. A sheet a set took out stays in the list, crossed out.',
    missingBody: "No GC project yet. The plans open from a project's card.",
  },
  {
    anchor: 'gc-new-set',
    title: 'A new set came in',
    body: 'An addendum or a whole new set can come in while we bid. Press A new set of plans came in. Paste its sheet list. The window shows what changed and which scope lines it touches.',
    missingBody: "No GC project yet. A new set goes on from a project's card.",
  },
  {
    anchor: 'gc-questions',
    title: 'Questions about the plans',
    body: 'A company quoting a trade may ask about the plans. Press Questions about the plans to record it. Send it to the architect from there. Record the answer when it comes back. The next set of plans carries it.',
    missingBody: "No GC project yet. Questions open from a project's card.",
  },
  {
    // The stop shows a gap instead of describing one (v2.5553, the owner's ask of 2026-10-15): the
    // card's own red line, taken apart. Its words are the kernel's: Plumbing's usual leave-out Gas
    // piping, left to HVAC (`usualExcludes` in `plans.ts`), in the page's `leaves out … for …` shape.
    anchor: 'gc-gaps',
    title: 'Gaps',
    body: 'A gap is work one trade leaves out that no other trade on the job covers. The card says it in red:',
    example: {
      caption: "On a project's card",
      tone: 'red',
      parts: [
        { words: 'Plumbing', means: 'leaves it out' },
        { words: 'leaves out' },
        { words: 'Gas piping', means: 'the work' },
        { words: 'for' },
        { words: 'HVAC.', means: 'it is left to' },
      ],
      after: "HVAC's scope does not list gas piping yet. Settle it before our bid goes out. A quote can leave work out too. Compare quotes lists each one with a box for our cost to cover it.",
    },
    missingBody: 'This project has none.',
    // The stop's own guide (v2.5783): the walk of both kinds of gap, from the owner's gaps walk of 2026-10-23.
    guide: { href: `/help?g=${GC_GAPS_GUIDE_SLUG}`, label: 'Read how to fill a gap →' },
  },
  {
    // The stop names only the control inside its hole (v2.5554, the owner's words of 2026-10-15): the
    // two doors it used to name, step 4 of New project and Save as a set on a trade, are not on
    // screen while the walk is open, and the guide the last stop links to has both.
    anchor: 'gc-scope-book',
    title: 'The scope book',
    body: 'The scope book keeps every scope line we use, trade by trade. Press Open the scope book to read or change them. Projects can have many different scopes covered by many different trades.',
  },
  {
    anchor: 'gc-new-here',
    title: 'See this again',
    body: 'Press Tour GC projects to walk the page again. The guide below says each step in full.',
  },
]

export const GC_NEW_HERE_GUIDE = {
  href: '/help?g=start-a-gc-project',
  label: 'Read the full guide: start a GC project →',
} as const

/** Set once Tour GC projects has opened itself, so it does so on a first visit only (per browser). */
export const GC_NEW_HERE_SEEN_KEY = 'gc-new-here-seen-v1'

/**
 * Whether Tour GC projects opens by itself (finding 423): on a first visit, and only where the page stands on its first
 * view. An address that names one thing, a view, a thread, a card, was sent to someone for that thing, and the
 * walk's ten stops are about the first view and would cover it. So over such an address the walk stays shut, and
 * the caller does not set the seen mark: it opens on the person's next plain visit. The button opens it anywhere.
 */
export function gcNewHereOpensItself(input: { seen: boolean; search: string; hash: string }): boolean {
  if (input.seen) return false
  if ([...new URLSearchParams(input.search).keys()].length > 0) return false
  return input.hash.replace(/^#/, '') === ''
}

/**
 * `ui_nav_clicks.control` for the walk: one row when it opens and one when it closes, so the
 * testers' morning triage can read who walked it and how far they got. No table of its own.
 */
export const GC_NEW_HERE_CONTROL = 'gc_new_here'

/**
 * Pure: the `ui_nav_clicks.target` for one event. `opened?by=first-visit|button&of=<n>` and
 * `closed?stop=<last stop reached, from 1>&of=<n>`.
 */
export function gcNewHereTarget(
  event: { kind: 'opened'; by: 'first-visit' | 'button'; of: number } | { kind: 'closed'; furthest: number; of: number },
): string {
  if (event.kind === 'opened') return `opened?by=${event.by}&of=${event.of}`
  const stop = Math.min(Math.max(Math.floor(event.furthest) + 1, 1), Math.max(event.of, 1))
  return `closed?stop=${stop}&of=${event.of}`
}
