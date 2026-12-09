import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pageTabStyle } from '../pageTabStyle'
import { CLOCK_IN_ACCENT_TEXT, CLOCK_IN_ACCENT_UNDER_WORDS } from '../clock/clockColors'
import { BID_DETAIL_CARD_HEAD_PHONE_PAD_RIGHT, BID_DETAIL_CARD_PHONE_PAD_X, BID_DETAIL_CLOSE_FLOAT_WIDTH, HIGHLIGHTED_TABS, SAFETY_ORANGE_TEXT, SAFETY_ORANGE_UNDER_WORDS, TEXT_ON_SAFETY_ORANGE, bidDetailCardHeadStyle, bidDetailCardStyle, bidDetailCloseFloatMobileStyle, bidsTabStyle, tabStyle } from './bidStyles'

const SRC = resolve(__dirname, '../..')
const BIDS_COMPONENTS = resolve(SRC, 'components/bids')
const bidComponentSources = readdirSync(BIDS_COMPONENTS)
  .filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))
  .map((f) => ({ file: f, src: readFileSync(resolve(BIDS_COMPONENTS, f), 'utf8') }))

/** A CSS length in rem: '2rem' → 2, 0 → 0. Anything else fails the test that reads it. */
function remOf(v: string | number | undefined): number {
  if (v === 0 || v === '0') return 0
  const m = typeof v === 'string' ? /^(\d+(?:\.\d+)?)rem$/.exec(v.trim()) : null
  if (!m) throw new Error(`not a rem length: ${String(v)}`)
  return Number(m[1])
}

/** The right side of a padding shorthand: '1.5rem 2rem' → '2rem', '1rem' → '1rem'. */
function rightOf(padding: string): string {
  const parts = padding.trim().split(/\s+/)
  return parts.length === 1 ? parts[0]! : parts[1]!
}

const TABS = ['bid-board', 'counts', 'takeoffs', 'labor', 'pricing', 'cover-letter', 'submittals', 'rfi']

describe('Bids tab styles', () => {
  it('never set the background shorthand — it would reset the clip that keeps the pill slim', () => {
    for (const tab of TABS) {
      for (const active of [true, false]) {
        const style = bidsTabStyle(active, tab) as Record<string, unknown>
        expect('background' in style, `${tab} ${active ? 'open' : 'closed'}`).toBe(false)
        expect(style.backgroundClip).toBe('padding-box')
        expect(typeof style.backgroundColor).toBe('string')
      }
    }
    expect('background' in (tabStyle(true) as Record<string, unknown>)).toBe(false)
  })

  it("the three highlighted tabs fill safety orange's deep shade with white words when open (v2.6186) and read orange words when closed (v2.6063)", () => {
    expect([...HIGHLIGHTED_TABS]).toEqual(['counts', 'pricing', 'cover-letter'])
    for (const tab of HIGHLIGHTED_TABS) {
      const open = bidsTabStyle(true, tab) as Record<string, unknown>
      expect(open.backgroundColor).toBe(SAFETY_ORANGE_UNDER_WORDS)
      expect(open.color).toBe(TEXT_ON_SAFETY_ORANGE)
      const closed = bidsTabStyle(false, tab) as Record<string, unknown>
      expect(closed.backgroundColor).toBe('transparent')
      expect(closed.color).toBe(SAFETY_ORANGE_TEXT)
      expect(closed.fontWeight).toBe(600)
    }
  })

  it('the orange under words and the words on it are the Clock In bar\x27s pair, so the two cannot drift', () => {
    expect(SAFETY_ORANGE_UNDER_WORDS).toBe(CLOCK_IN_ACCENT_UNDER_WORDS)
    expect(TEXT_ON_SAFETY_ORANGE).toBe(CLOCK_IN_ACCENT_TEXT)
    expect(SAFETY_ORANGE_TEXT).toBe('var(--text-orange-700)')
  })

  it('every other tab is the plain Bids tab', () => {
    for (const tab of ['bid-board', 'takeoffs', 'labor', 'submittals']) {
      expect(bidsTabStyle(true, tab)).toEqual(tabStyle(true))
      expect(bidsTabStyle(false, tab)).toEqual(tabStyle(false))
    }
  })

  it('an open orange tab differs from an open blue one by its fill and the words on it alone', () => {
    const { backgroundColor: orange, color: orangeWords, ...restOrange } = bidsTabStyle(true, 'pricing') as Record<string, unknown>
    const { backgroundColor: blue, color: blueWords, ...restBlue } = tabStyle(true) as Record<string, unknown>
    expect(restOrange).toEqual(restBlue)
    expect(orange).not.toBe(blue)
    expect(orangeWords).toBe(TEXT_ON_SAFETY_ORANGE)
    expect(blueWords).toBe('white')
  })

  it('the Bids tab is the page tab, narrower', () => {
    expect(tabStyle(true)).toEqual({ ...pageTabStyle(true), padding: '0.5rem 0.6rem', fontSize: '0.9375rem' })
  })
})

describe('safety orange carries no words as a literal (v2.6063)', () => {
  /** Every file under src/ holding the literal; the four that may: the two constants and the three orange icons. */
  function filesWith(hex: RegExp, dir: string = SRC, out: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = resolve(dir, entry.name)
      if (entry.isDirectory()) filesWith(hex, p, out)
      else if (/\.(tsx?|css)$/.test(entry.name) && !entry.name.includes('.test.') && hex.test(readFileSync(p, 'utf8'))) out.push(p.slice(SRC.length + 1))
    }
    return out
  }

  it('its deep shade under words lives in lib/orangeUnderWords and the stage bar badge\x27s rule alone (v2.6186)', () => {
    expect(filesWith(/#c75000/i).sort()).toEqual(['index.css', 'lib/orangeUnderWords.ts'])
  })

  it('the fill lives in two constants and the orange icons; every word on or in it reads a token', () => {
    expect(filesWith(/#ff6600/i).sort()).toEqual([
      'components/jobs/StagesRowActionButtons.tsx',
      'components/jobs/StagesToolsMenuGlyph.tsx',
      'index.css',
      'lib/bids/bidStyles.ts',
      'lib/clock/clockColors.ts',
    ])
  })
})

describe('the open bid’s × on a phone (v2.4451)', () => {
  const HOSTS = bidComponentSources.filter(({ src }) => src.includes('style={bidDetailCloseFloatMobileStyle}'))

  it('sits in the card’s top-right corner, a fixed width with no shadow over the content', () => {
    const s = bidDetailCloseFloatMobileStyle as Record<string, unknown>
    expect(s.position).toBe('absolute')
    expect(s.top).toBe(0)
    expect(s.right).toBe(0)
    expect(s.width).toBe(BID_DETAIL_CLOSE_FLOAT_WIDTH)
    expect(s.padding).toBe(0)
    expect('boxShadow' in s).toBe(false)
  })

  it('is floated by the nine bid cards, and each keeps a right padding at least as wide as the ×', () => {
    expect(HOSTS.map((h) => h.file).sort()).toEqual([
      'BidChangeOrderTab.tsx',
      'BidLienReleaseTab.tsx',
      'BidRfiTab.tsx',
      'BidSubmissionFollowupTab.tsx',
      'BidsCountsTab.tsx',
      'BidsCoverLetterTab.tsx',
      'BidsLaborTab.tsx',
      'BidsPricingTab.tsx',
      'BidsTakeoffTab.tsx',
    ])
    for (const { file, src } of HOSTS) {
      const at = src.indexOf('style={bidDetailCloseFloatMobileStyle}')
      // v2.9613: a card on `bidDetailCardStyle` is slim on a phone, so its first block keeps the × clear
      // instead of the card's padding; the describe below holds that pair to the ×'s width.
      if (src.slice(Math.max(0, at - 1500), at).includes('style={bidDetailCardStyle(')) {
        expect(src, `${file}: the card's first block`).toContain('style={bidDetailCardHeadStyle(')
        continue
      }
      // The card's own style object is the nearest padding above its × (the × has none inline).
      const paddings = [...src.slice(Math.max(0, at - 1500), at).matchAll(/padding: '([^']+)'/g)]
      const card = paddings[paddings.length - 1]?.[1]
      expect(card, `${file}: the card's padding`).toBeDefined()
      expect(remOf(rightOf(card!)), `${file}: the card's right padding (${card})`).toBeGreaterThanOrEqual(remOf(BID_DETAIL_CLOSE_FLOAT_WIDTH))
    }
  })
})

describe('the open bid’s card on a phone (v2.9613)', () => {
  it('at a desk is the card every bid tab draws', () => {
    expect(bidDetailCardStyle(false)).toEqual({ border: '1px solid var(--border)', borderRadius: 8, padding: '1.5rem 2rem', background: 'var(--surface)', marginBottom: '1.5rem' })
    expect(bidDetailCardHeadStyle(false)).toBeUndefined()
  })

  it('on a phone runs to the screen’s edges: the page’s two gutters taken back, a hairline above and below, none at the sides', () => {
    const s = bidDetailCardStyle(true) as Record<string, unknown>
    expect(s.marginInline).toBe('calc(-1 * (var(--app-main-pad) + var(--page-wrap-pad)))')
    expect('border' in s).toBe(false)
    expect('borderLeft' in s || 'borderRight' in s).toBe(false)
    expect(s.borderTop).toBe('1px solid var(--border)')
    expect(s.borderBottom).toBe('1px solid var(--border)')
    expect(s.borderRadius).toBe(0)
    expect(s.padding).toBe(`0.75rem ${BID_DETAIL_CARD_PHONE_PAD_X}`)
    expect(s.background).toBe('var(--surface)')
    // The × is placed against the card.
    expect(s.position).toBe('relative')
    // Slimmer than the desk's 2rem, or the card has gained nothing.
    expect(remOf(BID_DETAIL_CARD_PHONE_PAD_X)).toBeLessThan(1)
  })

  it('its first block gives up what the slim padding no longer covers of the ×', () => {
    expect(bidDetailCardHeadStyle(true)).toEqual({ paddingRight: BID_DETAIL_CARD_HEAD_PHONE_PAD_RIGHT })
    expect(remOf(BID_DETAIL_CARD_PHONE_PAD_X) + remOf(BID_DETAIL_CARD_HEAD_PHONE_PAD_RIGHT)).toBeGreaterThanOrEqual(remOf(BID_DETAIL_CLOSE_FLOAT_WIDTH))
  })

  it('the Labor tab is the first on it, and hands its width down to the hours', () => {
    const labor = bidComponentSources.find((f) => f.file === 'BidsLaborTab.tsx')!.src
    expect(labor).toContain('<div style={bidDetailCardStyle(narrowViewport640)}>')
    expect(labor).toContain('<div style={bidDetailCardHeadStyle(narrowViewport640)}>')
    expect(labor).toContain('narrow={narrowViewport640}')
  })
})

describe('the bid title on a phone (v2.4451)', () => {
  it('may shrink and wrap on every tab: no host holds its h2 at full width', () => {
    const uses = bidComponentSources.flatMap(({ file, src }) =>
      [...src.matchAll(/<BidWorkflowTabTitleWithPreview[\s\S]*?\/>/g)].map((m) => ({ file, tag: m[0] })),
    )
    expect(uses.length).toBeGreaterThanOrEqual(10)
    for (const { file, tag } of uses) {
      expect(tag, file).not.toMatch(/flex: '0 0 auto'|flexShrink: 0|whiteSpace: 'nowrap'/)
    }
  })
})

