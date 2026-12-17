/**
 * Materials → Parts Book: What your materials cost (v2.4391). One card over the parts list: the
 * month-by-month number for the parts you bid with, how fresh the prices behind it are, and the
 * prices that moved lately. The math is `lib/materials/materialPriceIndex.ts`; the reads are
 * `useMaterialPriceIndex`. Its doors that write are Check 20 prices (v2.4392,
 * `CheckPricesWindow` over `lib/materials/priceCheckIo.ts`) and It's right on a price that looks
 * wrong (v2.4394); the card reads again after either, and after the page's Part Prices window
 * fires {@link MATERIAL_PRICES_CHANGED_EVENT}. A phone gets one line, one bar and one button for the
 * number and the freshness (`PhoneSummary`, v2.9853); the rest of the card is the same.
 */
import { useEffect, useId, useState, type CSSProperties } from 'react'
import { ChevronDown, CircleHelp } from 'lucide-react'
import { useMaterialPriceIndex, type MaterialPriceIndexState } from '../../hooks/useMaterialPriceIndex'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { helpGuideHref } from '../../lib/helpGuideAnchors'
import { changeText, monthName, oldPricesText, suspectChangeText, suspectWhereText, verdictText, type IndexMonth, type MaterialPriceIndex, type SuspectPrice } from '../../lib/materials/materialPriceIndex'
import { confirmPriceToday, savePriceToday, type PriceCheckResult } from '../../lib/materials/priceCheckIo'
import { supabase } from '../../lib/supabase'
import { formatWorkDateYmdMonthDayShort } from '../../utils/dateUtils'
import { CheckPricesWindow } from './CheckPricesWindow'
import { Money } from '../Money'

export const MATERIAL_PRICES_GUIDE = 'track-what-your-materials-cost'
/** Fired on `window` when a book price changed somewhere on the page (v2.4394: the Part Prices window); the card reads again. */
export const MATERIAL_PRICES_CHANGED_EVENT = 'material-prices-changed'

const label: CSSProperties = { fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const muted: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)' }
const FRESH_COLORS = { within30: '#15803d', within90: '#86efac', older: '#f59e0b' } as const

const pct = (share: number) => `${Math.round(share * 100)}%`

/** The small line: faint (dashed, grey) where too few of the parts had a price yet. */
export function MaterialPricesSparkline({ months, width = 260, height = 56 }: { months: IndexMonth[]; width?: number; height?: number }) {
  if (months.length < 2) return null
  const values = months.map((m) => m.index)
  const lo = Math.min(99, ...values)
  const hi = Math.max(101, ...values)
  const padX = 6
  const padY = 6
  const x = (i: number) => padX + (i * (width - 2 * padX)) / (months.length - 1)
  const y = (v: number) => padY + ((hi - v) * (height - 2 * padY)) / (hi - lo)
  const segments = months.slice(1).map((m, i) => ({ faint: m.faint, d: `M${x(i).toFixed(1)},${y(values[i]!).toFixed(1)} L${x(i + 1).toFixed(1)},${y(m.index).toFixed(1)}` }))
  const last = months[months.length - 1]!
  const first = months[0]!
  return (
    <svg
      width={width}
      height={height + 16}
      viewBox={`0 0 ${width} ${height + 16}`}
      role="img"
      aria-label={`From ${monthName(first.month)} to ${monthName(last.month)}: ${values.map((v) => v.toFixed(1)).join(', ')}`}
      style={{ display: 'block', maxWidth: '100%' }}
    >
      <line x1={padX} x2={width - padX} y1={y(100)} y2={y(100)} stroke="var(--border)" strokeDasharray="3 3" />
      {segments.map((s, i) => (
        <path key={i} d={s.d} fill="none" stroke={s.faint ? 'var(--text-faint)' : '#2563eb'} strokeWidth={s.faint ? 2 : 2.5} strokeDasharray={s.faint ? '4 4' : undefined} />
      ))}
      <circle cx={x(months.length - 1)} cy={y(last.index)} r={3.5} fill="#2563eb" />
      <text x={padX} y={height + 13} fontSize={11} fill="var(--text-muted)">{monthName(first.month).slice(0, 3)}</text>
      <text x={width - padX} y={height + 13} fontSize={11} fill="var(--text-muted)" textAnchor="end">{monthName(last.month).slice(0, 3)}</text>
    </svg>
  )
}

function FreshnessBar({ freshness }: { freshness: MaterialPriceIndex['freshness'] }) {
  const parts = [
    { key: 'within30', share: freshness.within30, text: `${pct(freshness.within30)} checked in the last 30 days` },
    { key: 'within90', share: freshness.within90, text: `${pct(freshness.within90)} checked 31 to 90 days ago` },
    { key: 'older', share: freshness.older, text: `${pct(freshness.older)} older than 90 days` },
  ] as const
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <div role="img" aria-label={parts.map((p) => p.text).join(', ')} style={{ display: 'flex', height: 12, borderRadius: 999, overflow: 'hidden', background: 'var(--bg-muted)' }}>
        {parts.map((p) => (
          <span key={p.key} style={{ width: `${p.share * 100}%`, background: FRESH_COLORS[p.key] }} />
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem', fontSize: '0.75rem' }}>
        {parts.map((p) => (
          <span key={p.key} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <span aria-hidden style={{ width: 10, height: 10, borderRadius: 2, background: FRESH_COLORS[p.key], flex: '0 0 auto' }} />
            {p.text}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Check 20 prices on the card (v2.4392): the reminder when it is due, the button, what the 20 cover. */
function CheckPricesDoor({ checks, onOpen }: { checks: MaterialPriceIndex['checks']; onOpen: () => void }) {
  const n = checks.items.length
  if (n === 0) return null
  const btn: CSSProperties = { minHeight: 40, padding: '0 0.9rem', borderRadius: 8, font: 'inherit', fontSize: '0.875rem', cursor: 'pointer', alignSelf: 'flex-start' }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.25rem' }}>
      {checks.due ? (
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-amber-800)' }}>
          {checks.oldestDay ? `The oldest of your top ${n} was last checked ${formatWorkDateYmdMonthDayShort(checks.oldestDay)}.` : `Some of your top ${n} have no check on record.`}
        </div>
      ) : (
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>All of your top {n} were checked in the last 30 days.</div>
      )}
      <button
        type="button"
        onClick={onOpen}
        style={checks.due ? { ...btn, border: '1px solid #2563eb', background: '#2563eb', color: '#fff', fontWeight: 600 } : { ...btn, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)' }}
      >
        Check {n} prices
      </button>
      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{n} parts are {pct(checks.spendShare)} of what you bid. About ten minutes.</span>
    </div>
  )
}

/**
 * A phone's number and freshness (v2.9853): the headline, a two-color bar and Check 20 prices. The
 * headline is the share on old prices until enough are fresh, then the change since the base month with
 * that share under it. A blue button is the reminder that a check is due. The guide says what old means.
 */
function PhoneSummary({ index, onOpenCheck }: { index: MaterialPriceIndex; onOpenCheck?: () => void }) {
  const old = oldPricesText(index.freshness)
  const n = index.checks.items.length
  const due = index.checks.due
  return (
    <div style={{ flex: '1 1 100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        <div style={{ fontSize: '1.125rem', fontWeight: 700, lineHeight: 1.25, color: 'var(--text-strong)' }}>{index.showNumber ? verdictText(index) : old}</div>
        <a
          href={helpGuideHref(MATERIAL_PRICES_GUIDE)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="How this works"
          style={{ flex: '0 0 auto', width: 44, height: 44, margin: '-0.65rem -0.75rem -0.65rem 0', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}
        >
          <CircleHelp size={20} aria-hidden />
        </a>
      </div>
      <div
        role="img"
        aria-label={`${pct(1 - index.freshness.older)} checked in the last 90 days, ${pct(index.freshness.older)} older`}
        style={{ display: 'flex', height: 8, borderRadius: 999, overflow: 'hidden', background: FRESH_COLORS.within30 }}
      >
        <span style={{ marginLeft: 'auto', width: `${index.freshness.older * 100}%`, background: FRESH_COLORS.older }} />
      </div>
      {index.showNumber ? <div style={muted}>{old}</div> : null}
      {onOpenCheck && n > 0 ? (
        <button
          type="button"
          onClick={onOpenCheck}
          style={{ width: '100%', minHeight: 44, borderRadius: 8, fontFamily: 'inherit', fontSize: '0.9375rem', cursor: 'pointer', ...(due ? { border: '1px solid #2563eb', background: '#2563eb', color: '#fff', fontWeight: 600 } : { border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)' }) }}
        >
          Check {n} prices
        </button>
      ) : null}
    </div>
  )
}

/** How many prices that look wrong show before *Show more*. */
const SUSPECTS_SHOWN = 3

/**
 * "1 price looks wrong" (v2.4394): each stand-in or unconfirmed big jump, a way to fix or confirm it.
 * Since v2.9857 a price reads as was → now with how far off it is, then its house, day and open bids.
 * On a phone the box is its heading until it is pressed.
 */
function SuspectPrices({
  suspects,
  phone,
  onFixPrice,
  onConfirmPrice,
}: {
  suspects: SuspectPrice[]
  phone: boolean
  onFixPrice?: (partId: string) => void
  onConfirmPrice?: (priceId: string) => Promise<PriceCheckResult>
}) {
  const [busy, setBusy] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [unfolded, setUnfolded] = useState(false)
  const [all, setAll] = useState(false)
  const listId = useId()
  if (suspects.length === 0) return null
  const open = !phone || unfolded
  const shown = all ? suspects : suspects.slice(0, SUSPECTS_SHOWN)
  const heading = suspects.length === 1 ? '1 price looks wrong' : `${suspects.length} prices look wrong`
  const btn: CSSProperties = { minHeight: phone ? 44 : 36, flex: phone ? '1 1 0' : undefined, padding: '0 0.75rem', borderRadius: 8, border: '1px solid var(--border-amber)', background: 'var(--surface)', color: 'var(--text-amber-900)', fontFamily: 'inherit', fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer' }
  const bare: CSSProperties = { border: 'none', background: 'transparent', color: 'var(--text-amber-900)', fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left' }
  return (
    <div style={{ flex: '1 1 260px', minWidth: 0, border: '1px solid var(--border-amber)', background: 'var(--bg-amber-tint)', borderRadius: 10, color: 'var(--text-amber-900)' }}>
      {phone ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => setUnfolded((v) => !v)}
          style={{ ...bare, width: '100%', minHeight: 44, padding: '0 0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', fontSize: '0.9375rem', fontWeight: 700 }}
        >
          {heading}
          <ChevronDown size={18} aria-hidden style={{ flex: '0 0 auto', transform: open ? 'rotate(180deg)' : undefined }} />
        </button>
      ) : (
        <strong style={{ display: 'block', padding: '0.75rem 0.85rem 0.6rem' }}>{heading}</strong>
      )}
      {open ? (
        <div id={listId} style={{ padding: '0 0.85rem 0.75rem' }}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {shown.map((x) => {
              const change = suspectChangeText(x)
              return (
                <li key={x.priceId} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', padding: '0.6rem 0', borderTop: '1px solid var(--border-amber)', fontSize: '0.8125rem' }}>
                  <strong style={{ overflowWrap: 'anywhere' }}>{x.partName}</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 0.4rem', fontSize: '0.9375rem' }}>
                    {x.previousPrice != null ? (
                      <>
                        <span><Money amount={x.previousPrice} /></span>
                        <span role="img" aria-label="to">→</span>
                      </>
                    ) : null}
                    <strong><Money amount={x.price} /></strong>
                    {change ? <span style={{ fontSize: '0.8125rem', fontWeight: 600 }}>{change}</span> : null}
                  </div>
                  <div style={{ fontSize: '0.75rem', overflowWrap: 'anywhere' }}>{suspectWhereText(x, x.day ? formatWorkDateYmdMonthDayShort(x.day) : null)}</div>
                  {onFixPrice || (onConfirmPrice && x.reason === 'jump') ? (
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.3rem' }}>
                      {onFixPrice ? <button type="button" style={btn} onClick={() => onFixPrice(x.partId)}>Fix price</button> : null}
                      {onConfirmPrice && x.reason === 'jump' ? (
                        <button
                          type="button"
                          style={btn}
                          disabled={busy === x.priceId}
                          onClick={async () => {
                            setBusy(x.priceId)
                            const result = await onConfirmPrice(x.priceId)
                            setBusy(null)
                            setErrors((prev) => {
                              const next = { ...prev }
                              if (result.ok) delete next[x.priceId]
                              else next[x.priceId] = `Couldn’t save: ${result.message}`
                              return next
                            })
                          }}
                        >
                          {busy === x.priceId ? 'Saving…' : 'It’s right'}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  {errors[x.priceId] ? <div style={{ color: 'var(--text-red-700)' }}>{errors[x.priceId]}</div> : null}
                </li>
              )
            })}
          </ul>
          {suspects.length > SUSPECTS_SHOWN ? (
            <button type="button" onClick={() => setAll((v) => !v)} style={{ ...bare, minHeight: phone ? 44 : 32, padding: 0, fontSize: '0.8125rem', fontWeight: 600, textDecoration: 'underline' }}>
              {all ? 'Show fewer' : `Show ${suspects.length - SUSPECTS_SHOWN} more`}
            </button>
          ) : null}
          <div style={{ fontSize: '0.75rem' }}>Not counted until fixed or confirmed.</div>
        </div>
      ) : null}
    </div>
  )
}

/** The card for a computed index; the loading and error states are one quiet line. */
export function MaterialPricesCardView({
  state,
  onOpenCheck,
  onFixPrice,
  onConfirmPrice,
  phone = false,
}: {
  state: MaterialPriceIndexState
  onOpenCheck?: () => void
  /** Open the part's prices to fix one that looks wrong (v2.4394). */
  onFixPrice?: (partId: string) => void
  /** "It's right": confirm a big jump today (v2.4394). */
  onConfirmPrice?: (priceId: string) => Promise<PriceCheckResult>
  /** One line, one bar and one button in place of the number and the freshness (v2.9853). */
  phone?: boolean
}) {
  if (state.status === 'loading') return <div style={{ ...muted, marginBottom: '1rem' }}>Reading your material prices…</div>
  if (state.status === 'error') return <div style={{ ...muted, marginBottom: '1rem' }}>Couldn’t read your material prices just now.</div>
  const index = state.index
  if (!index) return null
  const base = monthName(index.baseMonth)
  const anyFaint = index.months.some((m) => m.faint)
  return (
    <section
      aria-label="What your materials cost"
      style={{ border: '1px solid var(--border)', borderRadius: 12, background: 'var(--bg-subtle)', padding: '1rem 1.1rem', marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem 2rem', alignItems: 'flex-start' }}>
        {phone ? (
          <PhoneSummary index={index} onOpenCheck={onOpenCheck} />
        ) : (
          <>
            <div style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '0.75rem' }}>
                <span style={label}>What your materials cost</span>
                <a href={helpGuideHref(MATERIAL_PRICES_GUIDE)} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.75rem', color: 'var(--text-link)' }}>How this works</a>
              </div>
              {index.showNumber ? (
                <>
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, lineHeight: 1.2, color: 'var(--text-strong)' }}>{verdictText(index)}</div>
                  <div style={muted}>{index.latest.toFixed(1)} against 100 in {base}. These are the parts you bid with, each counted by what you spend on it.</div>
                  <MaterialPricesSparkline months={index.months} />
                  {anyFaint ? <div style={{ ...muted, fontSize: '0.75rem' }}>The line is faint where too few of these parts had a price yet.</div> : null}
                  {index.last3 != null ? (
                    <div style={{ fontSize: '0.8125rem' }}>
                      Last 3 months: <strong>{changeText(index.last3)}</strong>
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, lineHeight: 1.2, color: 'var(--text-strong)' }}>Not enough fresh prices to say</div>
                  <div style={muted}>Less than half of your bid dollars sit on a price checked in the last 90 days.</div>
                </>
              )}
            </div>
            <div style={{ flex: '1 1 260px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <span style={label}>How fresh</span>
              <FreshnessBar freshness={index.freshness} />
              <div style={{ fontSize: '0.8125rem' }}>{pct(index.freshness.older)} of your bid dollars sit on a price older than 90 days.</div>
              {onOpenCheck ? <CheckPricesDoor checks={index.checks} onOpen={onOpenCheck} /> : null}
            </div>
          </>
        )}
        <SuspectPrices suspects={index.suspects} phone={phone} onFixPrice={onFixPrice} onConfirmPrice={onConfirmPrice} />
      </div>
      {index.moved.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={label}>Moved lately</span>
          {index.moved.map((m) => {
            const up = m.change > 0
            return (
              <div key={`${m.partId}|${m.houseId}`} style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', padding: '0.45rem 0', borderTop: '1px solid var(--border)', fontSize: '0.8125rem', flexWrap: 'wrap' }}>
                <span style={{ width: '4.75rem', fontWeight: 700, color: up ? 'var(--text-orange-700)' : 'var(--text-blue-700)', fontVariantNumeric: 'tabular-nums' }}>
                  {up ? '▲' : '▼'} {(Math.abs(m.change) * 100).toFixed(1)}%
                </span>
                <span style={{ flex: '1 1 14rem', minWidth: 0 }}>
                  <strong style={{ overflowWrap: 'anywhere' }}>{m.partName}</strong>
                  <span style={{ color: 'var(--text-muted)' }}> · {m.houseName} · {formatWorkDateYmdMonthDayShort(m.day)}</span>
                </span>
                {m.openBidCount > 0 ? <span style={{ color: 'var(--text-muted)' }}>on {m.openBidCount} open bid{m.openBidCount === 1 ? '' : 's'}</span> : null}
              </div>
            )
          })}
        </div>
      ) : null}
    </section>
  )
}

/** The Parts Book's card for the trade on screen, with Check 20 prices behind its button. */
export function MaterialPricesCard({ serviceTypeId, onFixPrice }: { serviceTypeId: string | null; onFixPrice?: (partId: string) => void }) {
  const [reloadKey, setReloadKey] = useState(0)
  const [checking, setChecking] = useState(false)
  const phone = useNarrowViewport640()
  const state = useMaterialPriceIndex(serviceTypeId, reloadKey)
  const ready = state.status === 'ready' && state.index ? state : null
  useEffect(() => {
    const reread = () => setReloadKey((k) => k + 1)
    window.addEventListener(MATERIAL_PRICES_CHANGED_EVENT, reread)
    return () => window.removeEventListener(MATERIAL_PRICES_CHANGED_EVENT, reread)
  }, [])
  return (
    <>
      <MaterialPricesCardView
        state={state}
        phone={phone}
        onOpenCheck={() => setChecking(true)}
        onFixPrice={onFixPrice}
        onConfirmPrice={
          ready
            ? async (priceId) => {
                const result = await confirmPriceToday(supabase, priceId, ready.today)
                if (result.ok) setReloadKey((k) => k + 1)
                return result
              }
            : undefined
        }
      />
      {checking && ready?.index ? (
        <CheckPricesWindow
          items={ready.index.checks.items}
          covers={phone ? ready.index.checks.spendShare : undefined}
          onConfirm={(priceId) => confirmPriceToday(supabase, priceId, ready.today)}
          onSave={(priceId, price) => savePriceToday(supabase, priceId, price, ready.today)}
          onClose={(changed) => {
            setChecking(false)
            if (changed) setReloadKey((k) => k + 1)
          }}
        />
      ) : null}
    </>
  )
}
