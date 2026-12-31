import type { Page, Request } from '@playwright/test'
import { test, expect } from './fixtures'

/**
 * Phone-viewport smoke (v2.1003, improvement-plan item #5): the whole class of
 * "page pushes sideways on a phone" and "modal close button scrolls away"
 * bugs fixed across v2.980–v2.992 (Stages toolbar/tables, header collapse,
 * Additional Report ✕) was only ever caught by humans on phones. This spec
 * pins both invariants at iPhone size. READ-ONLY: navigation, section toggles,
 * and modal open/close only.
 */

const PHONE = { width: 375, height: 812 }

/**
 * Tablet band (v2.1357). Between the 640px hamburger breakpoint and a wide
 * desktop the header row is the thing that can overflow: the nav links plus the
 * right-hand icon strip need ~925px, and `useNavFitCollapse` is what folds them
 * into the hamburger when they don't fit. These widths pin that it actually
 * happens — the collapse used to depend on a ResizeObserver callback, which a
 * tab that never renders never receives.
 */
const TABLET_WIDTHS = [760, 900]

test.use({ viewport: PHONE })

async function expectNoSidewaysOverflow(page: Page, label: string) {
  // Layout viewport must not exceed the visual viewport: scrollWidth at the
  // document level is the exact regression signature of v2.980/v2.982.
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(metrics.scrollWidth, `${label}: page overflows sideways (${metrics.scrollWidth}px layout in ${metrics.clientWidth}px viewport)`).toBeLessThanOrEqual(metrics.clientWidth)
}

/**
 * Same invariant, asserted on the settled page. The header measures itself once
 * the role lands and folds to the hamburger if the row doesn't fit, so the
 * contract is that the page is not overflowing once it has settled — not that
 * it never overflows for a frame during boot.
 */
async function expectSettledNoSidewaysOverflow(page: Page, label: string) {
  await expect
    .poll(
      async () =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        ),
      { timeout: 15000, message: `${label}: page still overflows sideways after settling` }
    )
    .toBeLessThanOrEqual(0)
}

/**
 * Starts counting the page's requests; the returned wait resolves once none has been in flight for
 * `quietMs`. For a page whose marker shows before its late pulls land: the Bid Board's room chips
 * and GC recipients arrive about 2 s after its rows, and either can widen a card. Sockets and event
 * streams stay open by design, so they don't count. Start it before `goto`.
 */
function watchNetworkQuiet(page: Page) {
  const inflight = new Set<Request>()
  let lastChange = Date.now()
  const open = (r: Request) => {
    if (r.resourceType() === 'websocket' || r.resourceType() === 'eventsource') return
    inflight.add(r)
    lastChange = Date.now()
  }
  const close = (r: Request) => {
    if (inflight.delete(r)) lastChange = Date.now()
  }
  page.on('request', open)
  page.on('requestfinished', close)
  page.on('requestfailed', close)
  return async (quietMs = 1500) => {
    await expect
      .poll(() => (inflight.size === 0 ? Date.now() - lastChange : 0), {
        timeout: 30000,
        intervals: [100],
        message: `the network never stayed quiet for ${quietMs}ms`,
      })
      .toBeGreaterThanOrEqual(quietMs)
  }
}

/**
 * The Working header's count pill (`StagesSectionBandTitle`, v2.4512). It reads "…" until
 * the section's count lands, so a number here means the board has rendered with its data.
 * The phone board hides the header with CSS; the pill is still in the DOM.
 */
const STAGES_READY = { within: '#stages-working .stagesBandCount', marker: /^\d+$/ }

/**
 * `marker` is looked for in `within`, or anywhere in `main` when there is none. `settle` also waits for the
 * network to go quiet before measuring, for a page that keeps landing parts after its marker shows.
 */
type SmokePage = { path: string; marker: RegExp | string; within?: string; settle?: boolean }

const PAGES: SmokePage[] = [
  { path: '/dashboard', marker: 'My Schedule' },
  { path: '/jobs?tab=stages', ...STAGES_READY },
  { path: '/estimates', marker: 'Estimates' },
  { path: '/quickfill', marker: /Quickfill/i },
  { path: '/people', marker: /People|Users/ },
  { path: '/materials', marker: /Price Book|Supply|Templates|Purchase/i },
  { path: '/settings', marker: /Settings/ },
  // Bid Board phone cards: the header row (jump-icon cluster + inline due chip)
  // used to run past the card and scroll the whole page sideways. Its words show
  // seconds before the room chips and the Health band's names land, so it settles.
  { path: '/bids?tab=bid-board', marker: /Bid Board/, settle: true },
  // Bids → Labor with no bid picked still shows the labor book, whose column grew to the
  // entries table's widest row until v2.4453. The marker waits for real entries, since
  // "0 entries" shows before the book loads and would measure an empty table.
  { path: '/bids?tab=labor', marker: /[1-9]\d* entries/ },
  // Bids → Bid Costs: its four lens chips sat on one no-wrap row 418 px wide and pushed the
  // page to 434 px until v2.5979. The marker waits for clocked time, so the ledger has loaded.
  { path: '/bids?tab=bid-costs', marker: /[1-9]\d* bids? with time/ },
  // The Bridge (dev only): its Dial held a fixed 240 px spark column that collapsed the slider and ran 49 px past a
  // phone, and four panels sat on `minmax(380px, 1fr)` grids, until v2.6421. The marker is the line that names the
  // window it read, drawn only once the books have landed, and the desks' own reads follow, so it settles. Never its
  // tab's words: a phone's tab drops *The* (v2.9256). `src/pages/Bridge.render.test.tsx` holds this line to the page.
  { path: '/bridge', within: '[data-testid="bridge-window"]', marker: /\d+ weeks since/, settle: true },
]

for (const { path, marker, within, settle } of PAGES) {
  test(`no sideways overflow at 375px: ${path}`, async ({ page }) => {
    const networkQuiet = settle ? watchNetworkQuiet(page) : null
    await page.goto(path)
    await expect(page.locator(within ?? 'main')).toContainText(marker, { timeout: 20000 })
    if (networkQuiet) await networkQuiet()
    await expectNoSidewaysOverflow(page, path)
  })
}

/**
 * The narrowest phone (v2.6109). The Bid Board's tools row is the search, the development filter,
 * the ask to rate a GC and a group of presses. On a phone the search takes a line and the group
 * wraps its own presses when they are wider than the column (v2.7912), which the 288 px column of
 * a 320 screen shows first. A phone card's row of Links slots is seven wide since v2.8882, 308 px of
 * presses in a card with 293 to give: the row narrows with the card since v2.8909.
 */
const NARROW_PHONE = { width: 320, height: 740 }

test('no sideways overflow at 320px: /bids?tab=bid-board', async ({ page }) => {
  await page.setViewportSize(NARROW_PHONE)
  const networkQuiet = watchNetworkQuiet(page)
  await page.goto('/bids?tab=bid-board')
  await expect(page.locator('main')).toContainText(/Bid Board/, { timeout: 20000 })
  await networkQuiet()
  await expectNoSidewaysOverflow(page, '/bids?tab=bid-board @ 320px')
})

/**
 * A tablet held upright and a small laptop (v2.7927). Over 660 px the tools row drew on one line
 * that never wrapped: its worded presses left the search 18 px wide and ran 125 px past a 768
 * screen. The presses now fold to their icons, and take a second line before the row spills.
 */
for (const size of [
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  test(`no sideways overflow at ${size.width}px: /bids?tab=bid-board`, async ({ page }) => {
    await page.setViewportSize(size)
    const networkQuiet = watchNetworkQuiet(page)
    await page.goto('/bids?tab=bid-board')
    await expect(page.locator('main')).toContainText(/Bid Board/, { timeout: 20000 })
    await networkQuiet()
    await expectNoSidewaysOverflow(page, `/bids?tab=bid-board @ ${size.width}px`)
  })
}

/**
 * The Projects board's cards hold a long job name (v2.7952). A card is a grid of one column, and left at
 * auto that column grew to the title's one line: an 88-character name drew 613 px of title in a 504 px card,
 * over the next card, and the page scrolled sideways by 160 px at 1024. Real names come and go, so the check
 * writes a made-up long name into every card's title on the page itself, then measures. Nothing is saved.
 */
for (const size of [NARROW_PHONE, PHONE, { width: 1024, height: 768 }, { width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
  test(`Projects board: a long job name stays inside its card at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.goto('/projects-board')
    // The count shows once the board has read its projects; a board with none has no card to measure.
    await expect(page.getByTestId('projects-board')).toContainText(/\d+ projects?/, { timeout: 20000 })
    const measured = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="project-card"]'))
      const titles = cards.map((card) => card.querySelector<HTMLElement>('button[aria-label^="Open "]'))
      for (const title of titles) if (title) title.textContent = `J0000 · ${'a made-up job name far too long for its card '.repeat(4)}`
      // Exercise the widest pace message even on days with no spending warning.
      const labels = cards.flatMap((card) => Array.from(card.querySelectorAll<HTMLElement>('[data-testid="pace-status"]')))
      for (const label of labels) label.textContent = 'money ahead'
      return {
        cards: cards.length,
        titles: titles.filter(Boolean).length,
        outsideTrack: labels.filter((label) => {
          const track = label.parentElement!.getBoundingClientRect()
          const box = label.getBoundingClientRect()
          return box.left < track.left || box.right > track.right
        }).length,
        pastEdge: Math.max(0, ...cards.map((card) => card.scrollWidth - card.clientWidth)),
        notCut: titles.filter((title) => title && title.scrollWidth <= title.clientWidth).length,
      }
    })
    expect(measured.titles, 'a card drew without its title press').toBe(measured.cards)
    expect(measured.pastEdge, `a card's rows run ${measured.pastEdge}px past its edge at ${size.width}px`).toBe(0)
    expect(measured.outsideTrack, `a pace label ran off its track at ${size.width}px`).toBe(0)
    expect(measured.notCut, `${measured.notCut} long titles drew whole instead of ending in an ellipsis`).toBe(0)
    await expectNoSidewaysOverflow(page, `/projects-board @ ${size.width}px`)
  })
}

/**
 * Job Parts Tally's three tabs share one row at the page's full width on every tab (v2.6117). The page
 * sat in Layout's column with auto side margins and no width, so its content sized it: a tab whose widest
 * line was shorter than the screen drew a narrower page, and the row grew and shrank as each tab loaded.
 * The row is measured as each tab lands and again once it has settled; at 375 the page's inset is 24 px a side.
 */
test('Job Parts Tally: the tab row is as wide on every tab', async ({ page }) => {
  await page.goto('/tally?tab=transactions')
  await expect(page.locator('main')).toContainText('Job Parts Tally', { timeout: 20000 })
  const rowWidth = () =>
    page
      .getByRole('button', { name: 'Transactions', exact: true })
      .evaluate((el) => el.parentElement?.getBoundingClientRect().width ?? 0)
  const widths: number[] = [await rowWidth()]
  for (const [name, tab] of [
    ['Materials Estimate', 'materials'],
    ['On site', 'on-site'],
  ] as const) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`tab=${tab}`))
    widths.push(await rowWidth())
    await page.waitForTimeout(1500)
    widths.push(await rowWidth())
  }
  const viewport = await page.evaluate(() => document.documentElement.clientWidth)
  const seen = widths.map((w) => Math.round(w))
  for (const w of seen) {
    expect(w, `tab row ${w}px wide in a ${viewport}px viewport (${seen.join(', ')})`).toBeGreaterThanOrEqual(viewport - 48)
  }
  expect(new Set(seen).size, `tab row changed width between tabs: ${seen.join(', ')}`).toBe(1)
})

// The header is global, so two pages are enough to pin it; both already have
// cold-load coverage above, which keeps the marker waits honest.
const TABLET_PAGES: SmokePage[] = [
  { path: '/dashboard', marker: 'My Schedule' },
  { path: '/jobs?tab=stages', ...STAGES_READY },
]

for (const width of TABLET_WIDTHS) {
  for (const { path, marker, within } of TABLET_PAGES) {
    test(`no sideways overflow at ${width}px: ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1024 })
      await page.goto(path)
      await expect(page.locator(within ?? 'main')).toContainText(marker, { timeout: 20000 })
      await expectSettledNoSidewaysOverflow(page, `${path} @ ${width}px`)
    })
  }
}

/**
 * The header is one line on a phone (v2.7781, the owner's ask of 2026-11-18). Until then `.appNav` wrapped at
 * 640 px and under, and a 375 px phone drew the wrench, the coloured presses and the gear on a second line.
 * The row is measured and what has no room becomes a row of the gear menu (`lib/navRowFit.ts`), so the count
 * of lines is 1 whatever the role's row holds. Counted once the row has settled: the role lands about half a
 * second in and brings most of the presses with it.
 */
for (const size of [PHONE, NARROW_PHONE]) {
  test(`the header is one line at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.goto('/dashboard')
    await expect(page.locator('main')).toContainText('My Schedule', { timeout: 20000 })
    await page.waitForTimeout(1500)
    const row = await page.evaluate(() => {
      const nav = document.querySelector('nav.appNav')
      if (!nav) return null
      const drawn = Array.from(nav.querySelectorAll('a, button')).filter((el) => {
        const box = el.getBoundingClientRect()
        return box.width > 0 && box.height > 0
      })
      // A new line starts where a press's middle sits more than 16 px under the one before it.
      const middles = drawn.map((el) => el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2).sort((x, y) => x - y)
      const lines = middles.reduce((n, mid, i) => (i > 0 && mid - (middles[i - 1] ?? mid) > 16 ? n + 1 : n), 1)
      const pastEdge = Math.max(...drawn.map((el) => el.getBoundingClientRect().right)) - document.documentElement.clientWidth
      return { presses: drawn.length, lines, pastEdge: Math.round(pastEdge) }
    })
    expect(row, 'the header was not found').not.toBeNull()
    expect(row?.presses ?? 0, 'the header drew no presses').toBeGreaterThan(2)
    expect(row?.lines, `the header is on ${row?.lines} lines at ${size.width}px`).toBe(1)
    expect(row?.pastEdge ?? 0, `a header press ends ${row?.pastEdge}px past the window's edge`).toBeLessThanOrEqual(0)
    await expectSettledNoSidewaysOverflow(page, `the header @ ${size.width}px`)
  })
}

test('Stages tables scroll inside their own wrappers, not the page', async ({ page }) => {
  await page.goto('/jobs?tab=stages')
  await expect(page.locator(STAGES_READY.within)).toHaveText(STAGES_READY.marker, { timeout: 20000 })
  await expectNoSidewaysOverflow(page, 'stages after load')
  // Every board table's scroll container must clip to the viewport while the
  // table itself is wider (the v2.984 contract: wide tables scroll internally).
  const info = await page.evaluate(() => {
    const out: Array<{ containerW: number; tableW: number }> = []
    for (const table of Array.from(document.querySelectorAll('main table'))) {
      const container = table.parentElement
      if (!container) continue
      out.push({ containerW: container.clientWidth, tableW: table.scrollWidth })
    }
    return { viewport: document.documentElement.clientWidth, tables: out.slice(0, 6) }
  })
  for (const t of info.tables) {
    expect(t.containerW, 'table scroll container wider than the viewport').toBeLessThanOrEqual(info.viewport)
  }
})

test('sticky modal header: ✕ stays reachable at max scroll (v2.990 pin)', async ({ page }) => {
  // The contract under test is `stickyModalHeaderStyle.ts` — the panel is the
  // scroller and the title bar (with its ✕) must stay pinned inside it. It was
  // reported from the field on Additional Report (v2.990) and generalised to
  // New report / Report view / Edit report / Add inspection / Create trip
  // charge / Review hours in v2.992, so ANY consumer pins the same helper.
  //
  // Add inspection is the one reachable in a single click from a tab that
  // already has cold-load coverage. Reaching Additional Report instead now
  // costs three nested modals (v2.1052 repointed the Stages "N Reports" pill at
  // the full-screen activity view, leaving Job Detail → Reports → Add as the
  // only route) — depth that made this spec fail for reasons unrelated to the
  // invariant. Prefer the shallowest consumer.
  await page.goto('/jobs?tab=inspections')
  // exact: true — "Add inspection type" would otherwise match as a substring. first(): an empty list offers the
  // same press inside its sentence, and both open the one window.
  await page.getByRole('button', { name: 'Add Inspection', exact: true }).first().click({ timeout: 30000 })
  const heading = page.getByRole('heading', { name: 'Add inspection' })
  await expect(heading).toBeVisible()
  // Scroll the modal panel to its bottom; the sticky title bar (and its ✕)
  // must remain inside the panel's visible box.
  const result = await page.evaluate(() => {
    const closeBtn = Array.from(document.querySelectorAll('button[aria-label="Close"]')).find(
      (b) => b.textContent?.trim() === '×' && (b as HTMLElement).offsetParent !== null,
    ) as HTMLElement | undefined
    if (!closeBtn) return { ok: false, why: 'close button not found' }
    let panel: HTMLElement | null = closeBtn.parentElement as HTMLElement | null
    while (panel && panel.scrollHeight <= panel.clientHeight + 2) panel = panel.parentElement as HTMLElement | null
    if (!panel) return { ok: true, why: 'panel does not scroll at this height' }
    panel.scrollTop = panel.scrollHeight
    const pr = panel.getBoundingClientRect()
    const cr = closeBtn.getBoundingClientRect()
    return {
      ok: cr.bottom > pr.top && cr.top < pr.bottom,
      why: `close at ${Math.round(cr.top)}, panel ${Math.round(pr.top)}–${Math.round(pr.bottom)} after scrolling ${panel.scrollTop}px`,
    }
  })
  expect(result.ok, result.why).toBe(true)
  // Close (read-only: never save). Escape avoids the ambiguous
  // two-dialogs-both-named-Close click that flaked the first CI run.
  await page.keyboard.press('Escape')
})
