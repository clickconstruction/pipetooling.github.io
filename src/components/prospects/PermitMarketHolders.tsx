import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useBuilderNames } from '../../hooks/useBuilderNames'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { withAnsweredBids } from '../../lib/research/builderAnswers'
import type { BuilderAnswersGround } from '../../lib/research/builderAnswersIo'
import { holderBarPercent, holderBarsLabel, holdersBoard, holdersLongest, holdersWords } from '../../lib/research/builderHolders'
import { builderShares, everyCityWords, shareWords } from '../../lib/research/builderShare'
import type { BuilderRow } from '../../lib/research/permitBuilders'
import { RESEARCH_CITIES } from '../../lib/research/permitResearch'
import { foldBuilderRows } from '../../lib/research/builderNames'
import { loadBuildersOf } from '../../lib/research/permitResearchIo'
import { formatErrorMessage } from '../../utils/errorHandling'

/**
 * Permits, Market: who holds the work, by company (punch list #465, step 5). The plumbers' box beside the
 * clock says who holds a city's work among plumbers. This says it for the builders that hire them: the
 * names with the most dollars declared, each with its two bars, and a note of what part is ours.
 *
 * It reads Builders' own rows over every city, once when Market opens, and takes its shares and *ours*
 * from `builderShares`, so a name reads the same here, on Builders and on its page. A share over one
 * city is not counted anywhere yet, so the box says the cities it covers and does not follow the picker.
 * The dollars' bar is the dark one and the permits' the light one, green for a name that is ours and grey
 * for one that is not, as Builders draws them. A name opens the builder's sheet, as every name on Market
 * does. Every value here is worked out, so none is a press.
 */
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.78rem', lineHeight: 1.45 }
const heading: CSSProperties = { margin: 0, fontSize: '0.9375rem', fontWeight: 600 }
const box: CSSProperties = { borderTop: '1px solid var(--border)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }
const smallPress: CSSProperties = { background: 'var(--surface)', color: 'var(--text-base)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: '0.8125rem', minHeight: 34, cursor: 'pointer', fontFamily: 'inherit' }
// A name is a press 32 px tall. The underline alone marks it, in the words' own colour, as Market's other names are.
const namePress: CSSProperties = { background: 'none', border: 0, padding: 0, fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', cursor: 'pointer', textAlign: 'left', minWidth: 0, maxWidth: '100%', minHeight: 32, display: 'inline-flex', alignItems: 'center' }
const nameWords: CSSProperties = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: 'underline dotted', textUnderlineOffset: 2 }
// No track behind a bar, as on Builders: the theme's greys for a name not ours sit too near a track's in the dark.
const track: CSSProperties = { display: 'block', borderRadius: 4, overflow: 'hidden' }

export function WhoHoldsByCompany({
  ground,
  todayYmd,
  isMobile,
  onOpenBuilder,
}: {
  /** The answers on names: a name tied to a customer is ours, and counts that customer's bids. Null while they read. */
  ground: BuilderAnswersGround | null
  todayYmd: string
  isMobile: boolean
  /** A name was pressed: Market opens the builder's sheet. */
  onOpenBuilder: (builderKey: string) => void
}) {
  const [rows, setRows] = useState<BuilderRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [asked, setAsked] = useState(0)

  useEffect(() => {
    let live = true
    loadBuildersOf(RESEARCH_CITIES)
      .then((read) => {
        if (!live) return
        setRows(read ?? [])
        setError(null)
      })
      .catch((e) => {
        if (live) setError(formatErrorMessage(e))
      })
    return () => {
      live = false
    }
  }, [asked])

  // The names a person said are one company (punch list #465, step 6) hold the work as one, as on Builders.
  const names = useBuilderNames()
  const board = useMemo(() => {
    const companies = foldBuilderRows(rows ?? [], names.book)
    const all = ground ? withAnsweredBids(companies, ground.book, ground.bids, todayYmd) : companies
    const tied = new Set(ground ? ground.book.tied.keys() : [])
    for (const r of all) if (r.keys?.some((k) => tied.has(k))) tied.add(r.key)
    return holdersBoard(all, builderShares(all, tied))
  }, [rows, ground, todayYmd, names.book])
  const longest = holdersLongest(board)
  const cities = everyCityWords(RESEARCH_CITIES.length).toLowerCase()

  const head = (
    <h3 style={heading}>
      Who holds the work, by company <span style={{ ...muted, fontWeight: 400 }}>· {cities}</span>
    </h3>
  )
  if (error && rows == null) {
    return (
      <div data-market-holders="error" style={box}>
        {head}
        <div style={{ ...muted, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{error}</span>
          <button type="button" onClick={() => setAsked((n) => n + 1)} style={smallPress}>
            Retry
          </button>
        </div>
      </div>
    )
  }
  // Nothing to place by dollars: no box, as the plumbers' box is drawn only where the permits name plumbers.
  if (rows == null || board.top.length === 0) return null

  return (
    <div data-market-holders="read" style={box}>
      <div>
        {head}
        <div style={muted}>The companies with the most dollars declared on the commercial permits we hold. The dark bar is a company’s share of the dollars, and the light bar its share of the permits. Green is ours: a job we priced for it in two years, or a name tied to a customer.</div>
      </div>
      <div data-market-holders-note style={{ fontSize: '0.8125rem', lineHeight: 1.5 }}>
        <ValueSentence text={holdersWords(board)} />
      </div>
      {/* On a phone a name takes a line of its own over its bars, so a long one is read whole. */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr) 52px' : 'minmax(0, 220px) minmax(0, 1fr) 56px', gap: isMobile ? '0 10px' : '2px 10px', alignItems: 'center', fontSize: '0.8125rem' }}>
        {board.top.map((h) => (
          <div key={h.key} data-market-holder={h.key} data-ours={h.ours ? 'yes' : 'no'} style={{ display: 'contents' }}>
            <span style={{ minWidth: 0, display: 'flex', ...(isMobile ? { gridColumn: '1 / -1', marginTop: 4 } : null) }}>
              <button type="button" onClick={() => onOpenBuilder(h.key)} title={`${h.name}. Opens the builder.`} style={namePress}>
                <span style={nameWords}>{h.name}</span>
              </button>
            </span>
            <span role="img" aria-label={holderBarsLabel(h)} style={{ display: 'grid', gap: 2, minWidth: 0 }}>
              <span style={{ ...track, height: 12 }}>
                <span data-holder-bar="dollars" style={{ display: 'block', height: '100%', borderRadius: 4, width: `${holderBarPercent(h.dollarsShare, longest)}%`, background: h.ours ? '#15803d' : 'var(--text-faint)' }} />
              </span>
              <span style={{ ...track, height: 8 }}>
                <span data-holder-bar="permits" style={{ display: 'block', height: '100%', borderRadius: 4, width: `${holderBarPercent(h.permitsShare, longest)}%`, background: h.ours ? '#86efac' : 'var(--border-strong)' }} />
              </span>
            </span>
            <span aria-hidden="true" style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', lineHeight: 1.25 }}>
              <strong style={{ display: 'block', fontWeight: 600 }}>{shareWords(h.dollarsShare)}</strong>
              <span style={{ display: 'block', color: 'var(--text-muted)', fontSize: '0.75rem' }}>{shareWords(h.permitsShare)}</span>
            </span>
          </div>
        ))}
      </div>
      <div style={muted}>Each count covers a year at most. A share is a part of the permits we hold, not of the market. A declared value is the filer’s own number, and some permits declare none.</div>
    </div>
  )
}
