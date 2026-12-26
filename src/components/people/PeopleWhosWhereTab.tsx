/**
 * People → Who's where (to-dos/whos-where, PR 1 + PR 2).
 *
 * Two views over one week of clock sessions and dispatch blocks, nothing typed and
 * nothing written. **The week** (the front door, PR 2): heads clustered by who was on
 * a job together, days-together under each head, the crew's lead read off the
 * schedule. **The day** (PR 1): one island per job with a head per person at the
 * minute under the scrubber — solid = clocked in, hollow = listed but not clocked in
 * anywhere — and the lanes underneath with the playhead. Tap a day in the strip to
 * open it; ▶ walks it.
 *
 * The URL carries the view and the day (`ww_view`, `ww_day`) so a link opens on the
 * same picture. Assistants see the same rolling window the Hours tab gives them.
 *
 * On a phone (punch list #519) a head and a lane's bar are presses: a desk reads who, when
 * and the note from a hover, which a phone has not got, so a press opens them in a sheet.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { CSSProperties } from 'react'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { useAssistantHoursWindow } from '../../hooks/useAssistantHoursWindow'
import { APP_CALENDAR_TZ, companyWeekStartSundayContaining, formatWorkDateYmdWeekdayShortFriendly, todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'
import { clampYmdToFloor } from '../../lib/people/assistantHoursWindow'
import { fetchWhosWhereWeek } from '../../lib/people/fetchWhosWhereWeek'
import { isSupervisor } from '../../lib/people/supervision'
import WhosWhereWeek from './WhosWhereWeek'
import { EmptyState } from '../EmptyState'
import { whosWhereDayEmptyWords, whosWhereWeekEmptyWords } from '../../lib/people/peopleEmptyWords'
import {
  WW_MINUTES_IN_DAY,
  WW_RING_LEGEND,
  dayHeadCounts,
  dayLanes,
  defaultMinute,
  formatMinuteLabel,
  formatMinuteWindow,
  islandsAt,
  roleRing,
  scrubberDomain,
  scrubberTicks,
  trackPercent,
  weekCrews,
  wwInitials,
  type WhosWhereData,
  type WwHead,
  type WwLane,
  type WwPerson,
} from '../../lib/people/whosWhere'
import { formatErrorMessage } from '../../utils/errorHandling'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { PhoneSheet } from '../PhoneSheet'
import { PHONE_PRESS_MIN_HEIGHT, thumbInLine } from '../../lib/phonePress'

type Props = {
  authRole: string | null
}

type LoadState = 'idle' | 'loading' | 'ready' | 'error'

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/

/** The current minute on the company wall clock. */
function nowMinuteInAppTz(): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: APP_CALENDAR_TZ, hour: 'numeric', minute: '2-digit', hour12: false }).formatToParts(new Date())
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
  return h * 60 + m
}

function weekOf(ymd: string): { start: string; end: string; days: string[] } {
  const start = companyWeekStartSundayContaining(ymd) ?? ymd
  const days: string[] = []
  for (let i = 0; i < 7; i++) days.push(ymdAddDays(start, i))
  return { start, end: days[6] ?? start, days }
}

const navButtonStyle: CSSProperties = {
  font: 'inherit',
  fontSize: '0.85rem',
  border: 'none',
  background: 'transparent',
  color: 'var(--text-muted)',
  padding: '0.1rem 0.4rem',
  cursor: 'pointer',
}

/** The steppers and words of the pager on a phone (punch list #519): a fingertip tall and wide. A desk drew ◀ at 24 px. */
const navButtonPhoneStyle: CSSProperties = { ...navButtonStyle, minHeight: PHONE_PRESS_MIN_HEIGHT, minWidth: PHONE_PRESS_MIN_HEIGHT }

/** The smallest letters this tab draws on a phone are 11 px: a desk's 0.55 to 0.65rem (8.8 to 10.4 px) could not be read there. */
const smallType = (phone: boolean, desk: string): string => (phone ? '0.6875rem' : desk)

const HEAD_SIZE = 40

/** What a hover says at a desk, for a phone's sheet: who or what, then one fact a line. */
type WwWords = { title: string; lines: string[] }

/** A press that draws as the thing it wraps: no frame, no ground, the page's own letters. */
const BARE_PRESS: CSSProperties = { border: 'none', background: 'transparent', padding: 0, margin: 0, fontFamily: 'inherit', color: 'inherit', cursor: 'pointer' }

const UNSUPERVISED_WORDS = 'Nobody listed or clocked on this job today can run it — no master, and no helper or sub with “needs supervision” switched off'

function Head({ head, size = HEAD_SIZE, onWords }: { head: WwHead; size?: number; onWords?: (w: WwWords) => void }) {
  const ring = roleRing(head.person.role)
  const hollow = head.state === 'listed'
  const when = hollow ? `listed ${formatMinuteWindow(head.startMin, head.endMin)}` : `in ${formatMinuteLabel(head.startMin)}${head.endMin == null ? '' : ` · out ${formatMinuteLabel(head.endMin)}`}`
  const title = [head.person.name, ring.label, when, head.listedAt ? `listed at ${head.listedAt}` : null].filter(Boolean).join(' · ')
  const frame: CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', width: size + 16, position: 'relative' }
  const body = (
    <>
      <span
        aria-hidden
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          fontSize: size >= 36 ? '0.85rem' : '0.7rem',
          fontWeight: 700,
          color: hollow ? 'var(--text-faint)' : 'var(--text-700)',
          background: hollow ? 'transparent' : 'var(--bg-muted)',
          border: `3px ${hollow ? 'dotted' : 'solid'} ${ring.color}`,
          boxSizing: 'border-box',
        }}
      >
        {wwInitials(head.person.name)}
      </span>
      {isSupervisor(head.person) && (
        <span aria-label="can run a job" style={{ position: 'absolute', top: -6, right: 2, fontSize: 8, fontWeight: 800, letterSpacing: '0.04em', background: '#15803d', color: 'white', borderRadius: 999, padding: '1px 4px', lineHeight: 1.3 }}>
          SUP
        </span>
      )}
      <span style={{ fontSize: '0.7rem', marginTop: 3, whiteSpace: 'nowrap', maxWidth: size + 16, overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text-700)' }}>{head.person.name.split(/\s+/)[0]}</span>
      <span style={{ fontSize: smallType(!!onWords, '0.62rem'), color: 'var(--text-faint)', fontStyle: hollow ? 'italic' : 'normal', whiteSpace: 'nowrap' }}>
        {hollow ? `listed ${formatMinuteLabel(head.startMin)}` : `in ${formatMinuteLabel(head.startMin)}`}
      </span>
      {head.listedAt && <span style={{ fontSize: smallType(!!onWords, '0.6rem'), color: 'var(--text-amber-700)', whiteSpace: 'nowrap' }}>listed elsewhere</span>}
    </>
  )
  if (!onWords) return <div title={title} style={frame}>{body}</div>
  const lines = [ring.label, when, head.listedAt ? `listed at ${head.listedAt}` : null].filter((l): l is string => !!l)
  return (
    <button type="button" data-ww-head aria-label={title} onClick={() => onWords({ title: head.person.name, lines })} style={{ ...BARE_PRESS, ...frame, minHeight: PHONE_PRESS_MIN_HEIGHT }}>
      {body}
    </button>
  )
}

function PersonChip({ person }: { person: WwPerson }) {
  const ring = roleRing(person.role)
  return (
    <span title={`${person.name} · ${ring.label}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
      <span aria-hidden style={{ width: 10, height: 10, borderRadius: '50%', border: `2px solid ${ring.color}`, boxSizing: 'border-box' }} />
      {person.name}
    </span>
  )
}

export default function PeopleWhosWhereTab({ authRole }: Props) {
  const [searchParams, setSearchParams] = useSearchParams()
  const prefixMap = useLedgerPrefixMap()
  const today = useMemo(() => todayYmdInAppTz(), [])
  const isAssistant = authRole === 'assistant'
  // A phone has no hover: a head, a bar and the unsupervised mark open their words in a sheet.
  const narrow = useNarrowViewport640()
  const [words, setWords] = useState<WwWords | null>(null)
  const onWords = narrow ? setWords : undefined
  const navStyle = narrow ? navButtonPhoneStyle : navButtonStyle

  const { floorYmd } = useAssistantHoursWindow(isAssistant)

  const [day, setDay] = useState<string>(() => {
    const fromUrl = searchParams.get('ww_day')
    return fromUrl && YMD_RE.test(fromUrl) ? fromUrl : today
  })
  const [view, setView] = useState<'week' | 'day'>(() => (searchParams.get('ww_view') === 'day' ? 'day' : 'week'))
  useEffect(() => {
    if (floorYmd && day < floorYmd) setDay(floorYmd)
  }, [floorYmd, day])

  // Keep the URL shareable.
  useEffect(() => {
    setSearchParams(
      (p) => {
        const next = new URLSearchParams(p)
        next.set('tab', 'whos_where')
        next.set('ww_view', view)
        next.set('ww_day', day)
        return next
      },
      { replace: true },
    )
  }, [day, view, setSearchParams])

  const week = useMemo(() => weekOf(day), [day])
  const [data, setData] = useState<WhosWhereData | null>(null)
  const [loadedWeek, setLoadedWeek] = useState<string | null>(null)
  const [state, setState] = useState<LoadState>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    setState('loading')
    setErrorMessage(null)
    try {
      const d = await fetchWhosWhereWeek(week.start, week.end, prefixMap)
      setData(d)
      setLoadedWeek(week.start)
      setState('ready')
    } catch (e) {
      setErrorMessage(formatErrorMessage(e))
      setState('error')
    }
  }, [week.start, week.end, prefixMap])

  useEffect(() => {
    if (loadedWeek === week.start && state === 'ready') return
    void load()
    // `state` is read only to skip a reload of the same week.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, week.start])

  const domain = useMemo(() => (data ? scrubberDomain(data, day) : { startMin: 5 * 60, endMin: 19 * 60 }), [data, day])
  const [minute, setMinute] = useState<number>(() => (day === today ? nowMinuteInAppTz() : 10 * 60))
  const minuteTouched = useRef(false)
  // A new day lands on "now" for today while someone is on a job, else on the day's busiest
  // minute — until the user scrubs. Re-evaluated once the week's data is in.
  useEffect(() => {
    minuteTouched.current = false
  }, [day])
  useEffect(() => {
    if (minuteTouched.current) return
    if (!data) {
      setMinute(day === today ? nowMinuteInAppTz() : 10 * 60)
      return
    }
    setMinute(defaultMinute(data, day, day === today ? nowMinuteInAppTz() : null))
  }, [data, day, today])
  const clampedMinute = Math.max(domain.startMin, Math.min(domain.endMin, minute))

  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => {
      setMinute((m) => {
        const next = Math.max(domain.startMin, m) + 5
        if (next >= domain.endMin) {
          setPlaying(false)
          return domain.endMin
        }
        return next
      })
    }, 350)
    return () => window.clearInterval(id)
  }, [playing, domain.startMin, domain.endMin])

  const moment = useMemo(() => (data ? islandsAt(data, day, clampedMinute) : null), [data, day, clampedMinute])
  const lanes = useMemo<WwLane[]>(() => (data ? dayLanes(data, day) : []), [data, day])
  const counts = useMemo(() => (data ? dayHeadCounts(data, week.days) : {}), [data, week.days])
  const crews = useMemo(() => (data && view === 'week' ? weekCrews(data, week.days) : null), [data, view, week.days])
  const openDay = (d: string) => {
    setDay(d)
    setView('day')
  }
  const ticks = useMemo(() => scrubberTicks(domain), [domain])

  const canGoEarlier = !floorYmd || day > floorYmd
  // The pager's steps back, shared by its ◀ buttons and the empty week's and day's press (punch list #184, sweep C).
  const earlierWeek = () => {
    if (canGoEarlier) setDay((d) => clampYmdToFloor(ymdAddDays(weekOf(d).start, -7), floorYmd))
  }
  const earlierDay = () => {
    if (canGoEarlier) setDay((d) => clampYmdToFloor(ymdAddDays(d, -1), floorYmd))
  }
  const [notInOpen, setNotInOpen] = useState(false)

  const trackRef = useRef<HTMLDivElement | null>(null)
  const minuteFromTrackEvent = (e: React.MouseEvent<HTMLDivElement>): number | null => {
    const el = trackRef.current
    if (!el) return null
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return null
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    return Math.round((domain.startMin + pct * (domain.endMin - domain.startMin)) / 5) * 5
  }

  return (
    <div style={{ display: 'grid', gap: '0.8rem' }}>
      {/* Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', alignItems: 'center', fontSize: '0.8rem' }}>
        {view === 'week' ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', border: '1px solid var(--border)', borderRadius: 8, padding: '0.2rem 0.35rem' }} role="group" aria-label="Week">
            <button
              type="button"
              style={{ ...navStyle, opacity: canGoEarlier ? 1 : 0.35 }}
              onClick={earlierWeek}
              aria-label="Earlier week"
              disabled={!canGoEarlier}
            >
              ◀
            </button>
            <b style={{ padding: '0 0.3rem', whiteSpace: 'nowrap', fontSize: '0.95rem' }}>Week of {formatWorkDateYmdWeekdayShortFriendly(week.start).replace(/^\w+,\s*/, '')}</b>
            <button type="button" style={navStyle} onClick={() => setDay((d) => ymdAddDays(weekOf(d).start, 7))} aria-label="Later week">
              ▶
            </button>
            {week.start !== weekOf(today).start && (
              <button type="button" style={navStyle} onClick={() => setDay(today)}>
                This week
              </button>
            )}
          </span>
        ) : (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', border: '1px solid var(--border)', borderRadius: 8, padding: '0.2rem 0.35rem' }} role="group" aria-label="Day">
            <button type="button" style={navStyle} onClick={() => setView('week')} title="Back to the week" aria-label="Back to the week">
              ⇱ Week
            </button>
            <button type="button" style={{ ...navStyle, opacity: canGoEarlier ? 1 : 0.35 }} onClick={earlierDay} aria-label="Earlier day" disabled={!canGoEarlier}>
              ◀
            </button>
            <b style={{ padding: '0 0.3rem', whiteSpace: 'nowrap', fontSize: '0.95rem' }}>{formatWorkDateYmdWeekdayShortFriendly(day)}</b>
            <button type="button" style={navStyle} onClick={() => setDay((d) => ymdAddDays(d, 1))} aria-label="Later day">
              ▶
            </button>
            {day !== today && (
              <button type="button" style={navStyle} onClick={() => setDay(today)}>
                Today
              </button>
            )}
          </span>
        )}
        <span style={{ display: 'inline-flex', gap: '0.25rem' }} role="group" aria-label="Days">
          {week.days.map((d) => {
            const on = view === 'day' && d === day
            const blocked = !!floorYmd && d < floorYmd
            const weekend = d === week.days[0] || d === week.days[6]
            return (
              <button
                key={d}
                type="button"
                onClick={() => !blocked && openDay(d)}
                disabled={blocked}
                aria-pressed={on}
                title={`${formatWorkDateYmdWeekdayShortFriendly(d)} — open the day`}
                style={{
                  font: 'inherit',
                  width: 44,
                  minHeight: narrow ? PHONE_PRESS_MIN_HEIGHT : undefined,
                  padding: '0.15rem 0',
                  textAlign: 'center',
                  border: `1px solid ${on ? 'var(--text-link)' : 'var(--border)'}`,
                  borderRadius: 6,
                  background: on ? 'var(--bg-blue-tint)' : 'var(--surface)',
                  color: on ? 'var(--text-link)' : 'var(--text-muted)',
                  fontSize: narrow ? '0.75rem' : '0.62rem',
                  cursor: blocked ? 'default' : 'pointer',
                  opacity: blocked ? 0.35 : weekend ? 0.7 : 1,
                  lineHeight: 1.2,
                }}
              >
                {new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })}
                <br />
                <b style={{ fontSize: narrow ? '0.9375rem' : '0.8rem', color: on ? 'var(--text-link)' : 'var(--text-700)' }}>{counts[d] ?? 0}</b>
                {crews && (crews.unsupervisedByDay[d] ?? 0) > 0 && (
                  <>
                    <br />
                    <span data-ww-day-unsup style={{ fontSize: smallType(narrow, '0.55rem'), color: 'var(--text-red-600)', fontWeight: 700 }}>{crews.unsupervisedByDay[d]} unsup.</span>
                  </>
                )}
              </button>
            )
          })}
        </span>
        {view === 'day' && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', flex: '1 1 320px', minWidth: 260 }}>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause' : 'Play the day'}
              title={playing ? 'Pause' : 'Walk the day'}
              style={{ width: narrow ? PHONE_PRESS_MIN_HEIGHT : 30, height: narrow ? PHONE_PRESS_MIN_HEIGHT : 30, flex: 'none', borderRadius: '50%', border: 'none', background: '#2563eb', color: 'white', cursor: 'pointer', font: 'inherit', fontSize: '0.8rem' }}
            >
              {playing ? '❚❚' : '▶'}
            </button>
            <div style={{ flex: 1, position: 'relative', paddingTop: 14, paddingBottom: 14 }}>
              <input
                type="range"
                aria-label="Time of day"
                min={domain.startMin}
                max={domain.endMin}
                step={5}
                value={clampedMinute}
                onChange={(e) => {
                  minuteTouched.current = true
                  setPlaying(false)
                  setMinute(Number(e.target.value))
                }}
                style={{ width: '100%', margin: 0 }}
              />
              <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: 0, display: 'flex', justifyContent: 'space-between', fontSize: smallType(narrow, '0.6rem'), color: 'var(--text-faint)', pointerEvents: 'none' }}>
                {ticks.map((t) => (
                  <span key={t}>{formatMinuteLabel(t)}</span>
                ))}
              </div>
            </div>
            <b style={{ fontSize: '1.05rem', minWidth: 62, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{formatMinuteLabel(clampedMinute)}</b>
          </span>
        )}
      </div>

      {state === 'error' && (
        <p style={{ color: 'var(--text-red-600)', fontSize: '0.85rem' }}>
          Could not load the week{errorMessage ? ` — ${errorMessage}` : ''}.{' '}
          <button type="button" onClick={() => void load()} style={{ ...navButtonStyle, color: 'var(--text-link)', textDecoration: 'underline', ...(narrow ? thumbInLine(18) : null) }}>
            Try again
          </button>
        </p>
      )}
      {state === 'loading' && !data && <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Loading the week…</p>}

      {view === 'week' && crews && (
        <WhosWhereWeek
          week={crews}
          loading={state === 'loading'}
          whenEmpty={whosWhereWeekEmptyWords({ isThisWeek: week.start === weekOf(today).start, canGoEarlier, showThisWeek: () => setDay(today), earlierWeek })}
          onWords={onWords}
        />
      )}

      {view === 'day' && moment && (
        <>
          {/* Islands */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '0.7rem', alignItems: 'start', opacity: state === 'loading' ? 0.6 : 1 }}>
            {moment.islands.length === 0 && moment.noJob.length === 0 && (
              <div style={{ gridColumn: '1 / -1' }}>
                <EmptyState
                  compact
                  {...whosWhereDayEmptyWords({ time: formatMinuteLabel(clampedMinute), peopleThatDay: counts[day] ?? 0, isToday: day === today, canGoEarlier, showToday: () => setDay(today), earlierDay })}
                />
              </div>
            )}
            {moment.islands.map((island) => (
              <section
                key={island.target.key}
                aria-label={island.target.label}
                style={{
                  background: 'var(--surface)',
                  border: `1px ${island.coverage === 'unsupervised' ? 'dashed #dc2626' : island.target.isOffice ? 'dashed var(--border)' : 'solid var(--border-strong)'}`,
                  borderRadius: 16,
                  padding: '0.6rem 0.75rem 0.7rem',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.85rem', lineHeight: 1.25 }}>
                  {island.target.label}
                  {island.target.detail && <span style={{ fontWeight: 400, color: 'var(--text-muted)', marginLeft: 6 }}>{island.target.detail}</span>}
                  {island.coverage === 'unsupervised' &&
                    (onWords ? (
                      <button
                        type="button"
                        data-ww-unsupervised
                        onClick={() => onWords({ title: `${island.target.label} is unsupervised`, lines: [UNSUPERVISED_WORDS] })}
                        style={{ ...BARE_PRESS, fontWeight: 700, fontSize: '0.6875rem', color: 'var(--text-red-600)', marginLeft: 6, textTransform: 'uppercase', letterSpacing: '0.04em', textDecoration: 'underline', ...thumbInLine(18) }}
                      >
                        unsupervised
                      </button>
                    ) : (
                      <span title={UNSUPERVISED_WORDS} style={{ fontWeight: 700, fontSize: '0.65rem', color: 'var(--text-red-600)', marginLeft: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        unsupervised
                      </span>
                    ))}
                </div>
                {island.target.address && <div style={{ fontSize: '0.7rem', color: 'var(--text-faint)', marginBottom: 6 }}>{island.target.address}</div>}
                {!island.target.address && <div style={{ height: 6 }} />}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.2rem' }}>
                  {island.heads.map((h) => (
                    <Head key={`${h.person.id}:${h.state}`} head={h} onWords={onWords} />
                  ))}
                </div>
              </section>
            ))}
            {(moment.noJob.length > 0 || moment.notIn.length > 0) && (
              <aside style={{ background: 'var(--bg-subtle)', border: '1px dashed var(--border)', borderRadius: 16, padding: '0.6rem 0.75rem 0.7rem', fontSize: '0.75rem' }}>
                {moment.noJob.length > 0 && (
                  <>
                    <div style={{ fontSize: smallType(narrow, '0.65rem'), fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>Clocked in, no job</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.2rem', marginBottom: moment.notIn.length > 0 ? 8 : 0 }}>
                      {moment.noJob.map((h) => (
                        <Head key={h.person.id} head={h} size={34} onWords={onWords} />
                      ))}
                    </div>
                  </>
                )}
                {moment.notIn.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setNotInOpen((o) => !o)}
                      aria-expanded={notInOpen}
                      style={{ ...navButtonStyle, padding: 0, fontSize: smallType(narrow, '0.65rem'), fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)', minHeight: narrow ? PHONE_PRESS_MIN_HEIGHT : undefined }}
                    >
                      Not in that day · {moment.notIn.length} {notInOpen ? '▾' : '▸'}
                    </button>
                    {notInOpen && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.8rem', marginTop: 4, opacity: 0.75 }}>
                        {moment.notIn.map((p) => (
                          <PersonChip key={p.id} person={p} />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </aside>
            )}
          </div>

          {/* Legend */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 1rem', fontSize: '0.7rem', color: 'var(--text-muted)', alignItems: 'center' }}>
            {WW_RING_LEGEND.map((r) => (
              <span key={r.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <i aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', border: `2.5px solid ${r.color}`, boxSizing: 'border-box' }} />
                {r.label}
              </span>
            ))}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <i aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', border: '2.5px dotted var(--text-faint)', boxSizing: 'border-box' }} />
              listed, not clocked in
            </span>
            <span>{moment.present} on the clock or listed at {formatMinuteLabel(clampedMinute)}</span>
          </div>

          {/* Lanes */}
          {lanes.length > 0 && (
            <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '0.6rem 0.75rem', background: 'var(--surface)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(96px, 150px) 1fr', rowGap: 6, columnGap: 8, fontSize: '0.7rem', position: 'relative' }}>
                {lanes.map((lane) => (
                  <LaneRow key={lane.target.key} lane={lane} domain={domain} onWords={onWords} />
                ))}
                <div />
                <div ref={trackRef} onClick={(e) => { const m = minuteFromTrackEvent(e); if (m != null) { minuteTouched.current = true; setPlaying(false); setMinute(m) } }} style={{ position: 'relative', height: 16, cursor: 'pointer' }} aria-hidden>
                  {ticks.map((t) => (
                    <span key={t} style={{ position: 'absolute', left: `${trackPercent(t, domain)}%`, transform: 'translateX(-50%)', color: 'var(--text-faint)', fontSize: smallType(narrow, '0.6rem'), top: 0 }}>
                      {formatMinuteLabel(t)}
                    </span>
                  ))}
                </div>
                {/* Playhead: sits over the track column only */}
                <div aria-hidden style={{ position: 'absolute', top: 0, bottom: 16, left: `calc(min(150px, max(96px, 25%)) + 8px + (100% - min(150px, max(96px, 25%)) - 8px) * ${trackPercent(clampedMinute, domain) / 100})`, width: 2, background: '#2563eb', pointerEvents: 'none', opacity: 0.85 }}>
                  <span style={{ position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)', fontSize: smallType(narrow, '0.6rem'), fontWeight: 700, color: 'var(--text-link)', whiteSpace: 'nowrap' }}>{formatMinuteLabel(clampedMinute)}</span>
                </div>
              </div>
            </div>
          )}
        </>
      )}
      {words && (
        <PhoneSheet label={words.title} title={words.title} width={420} onClose={() => setWords(null)} dataAttrs={{ 'data-ww-words': '' }}>
          <div style={{ padding: '0.6rem 1rem 1rem', display: 'grid', gap: 6, fontSize: '0.9rem', overflowY: 'auto' }}>
            {words.lines.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
        </PhoneSheet>
      )}
    </div>
  )
}

/** A bar's hover, as a sheet's lines: the job, the time, and the note if one was left. */
function barWords(bar: WwLane['bars'][number], job: string): WwWords {
  return { title: bar.person.name, lines: [job, formatMinuteWindow(bar.startMin, bar.endMin), bar.kind === 'listed' ? 'listed, not clocked in' : null, bar.note || null].filter((l): l is string => !!l) }
}

function LaneRow({ lane, domain, onWords }: { lane: WwLane; domain: { startMin: number; endMin: number }; onWords?: (w: WwWords) => void }) {
  // On a phone a bar's whole line is the press, a fingertip tall: an hour's bar is 9 px wide at 375 px, too thin to
  // tap by itself. The job's name wraps where a desk cuts it short under a hover.
  const trackHeight = onWords ? PHONE_PRESS_MIN_HEIGHT : 20
  return (
    <>
      <div
        style={onWords ? { color: 'var(--text-muted)', fontWeight: 600, paddingTop: 4, overflowWrap: 'anywhere' } : { color: 'var(--text-muted)', fontWeight: 600, paddingTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
        title={onWords ? undefined : lane.target.label}
      >
        {lane.target.label}
      </div>
      <div style={{ display: 'grid', gap: 3 }}>
        {lane.bars.map((bar, i) => {
          const ring = roleRing(bar.person.role)
          const left = trackPercent(bar.startMin, domain)
          const right = trackPercent(bar.endMin ?? WW_MINUTES_IN_DAY, domain)
          const width = Math.max(right - left, 1.5)
          const hollow = bar.kind === 'listed'
          const label = `${bar.person.name.split(/\s+/)[0]} ${formatMinuteWindow(bar.startMin, bar.endMin)}${bar.note ? ` · ${bar.note}` : ''}`
          return (
            <div
              key={`${bar.person.id}:${bar.kind}:${i}`}
              style={{ position: 'relative', height: trackHeight, background: 'var(--bg-subtle)', borderRadius: 6, cursor: onWords ? 'pointer' : undefined }}
              {...(onWords
                  ? {
                      role: 'button',
                      tabIndex: 0,
                      'data-ww-bar': '',
                      'aria-label': `${bar.person.name} · ${formatMinuteWindow(bar.startMin, bar.endMin)}${bar.note ? ` · ${bar.note}` : ''}`,
                      onClick: () => onWords(barWords(bar, lane.target.label)),
                      onKeyDown: (e: React.KeyboardEvent) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onWords(barWords(bar, lane.target.label))
                        }
                      },
                    }
                  : null)}
            >
              <div
                title={onWords ? undefined : `${bar.person.name} · ${formatMinuteWindow(bar.startMin, bar.endMin)}${bar.note ? ` · ${bar.note}` : ''}`}
                style={{
                  position: 'absolute',
                  left: `${left}%`,
                  width: `${width}%`,
                  top: 1,
                  height: trackHeight - 2,
                  borderRadius: 9,
                  background: hollow ? 'transparent' : 'var(--bg-muted)',
                  border: hollow ? '1.5px dashed var(--text-faint)' : `1.5px solid ${ring.color}`,
                  boxSizing: 'border-box',
                  color: hollow ? 'var(--text-faint)' : 'var(--text-700)',
                  fontSize: onWords ? '0.75rem' : '0.62rem',
                  lineHeight: `${trackHeight - 5}px`,
                  paddingLeft: 6,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  fontStyle: hollow ? 'italic' : 'normal',
                }}
              >
                {label}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
