/**
 * The Calendar's month grid on a phone (punch list #487): what a day's cell says, and the day's list under the grid.
 *
 * A cell is about 70 points wide, so it says a count in words, one tinted line a kind (`monthCellLines`). A tap on
 * the day lists it under the grid, each row whole, and **Open the day** opens the day window that a tap opens on a
 * desk, so recorded time, sessions and planned work stay one press away. A line wraps and is never cut.
 *
 * Widths, measured in the system font: with weekends hidden a cell is about 71 points and every line but
 * *2 follow-ups* stands on one line. With weekends shown a cell is about 50 points, so `tight` draws smaller letters
 * with no side padding: each word then fits whole and a line breaks after its number or at its hyphen, never inside
 * a word.
 */
import { Link } from 'react-router-dom'
import { EmptyState } from '../EmptyState'
import { CALENDAR_DAY_EMPTY } from '../../lib/calendarEmptyWords'
import { monthCellKindColor, monthDayCountWords, type MonthCellKind, type MonthCellLine } from '../../lib/calendarMonthCellWords'

/** The lines of one day's cell. Nothing for a day that holds nothing. `tight` is the grid with weekends shown. */
export function CalendarPhoneCellLines({ lines, tight = false }: { lines: readonly MonthCellLine[]; tight?: boolean }) {
  if (lines.length === 0) return null
  return (
    <div data-phone-cell-lines style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      {lines.map((l) => (
        <span
          key={l.kind}
          data-cell-line={l.kind}
          style={{
            display: 'block',
            borderRadius: 3,
            padding: tight ? 0 : '0 2px',
            fontSize: tight ? '0.59375rem' : '0.65625rem',
            fontWeight: 600,
            lineHeight: tight ? 1.3 : 1.45,
            background: l.background,
            color: l.color,
            overflowWrap: 'anywhere',
          }}
        >
          {l.words}
        </span>
      ))}
    </div>
  )
}

/** One thing on the picked day, drawn whole: a page to open, a press, or words alone. */
export type CalendarPhoneDayRow = {
  key: string
  kind: MonthCellKind
  name: string
  /** 'Bid due · Plumbing', 'Stage · Ridgeway Lofts'. */
  sub: string
  status?: { words: string; color: string }
  to?: string
  onPress?: () => void
}

/** A row's line above it sits on its wrapper, so a row that is a button can drop its own border whole. */
const ROW_WRAP_STYLE = { borderTop: '1px solid var(--border)' } as const

const ROW_STYLE = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 8,
  width: '100%',
  minHeight: 44,
  padding: '7px 0',
  color: 'var(--text-strong)',
  textDecoration: 'none',
  textAlign: 'left',
  boxSizing: 'border-box',
} as const

function RowBody({ row }: { row: CalendarPhoneDayRow }) {
  return (
    <>
      <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', marginTop: 6, background: monthCellKindColor(row.kind) }} />
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <b style={{ fontWeight: 600, fontSize: '0.84375rem', overflowWrap: 'anywhere' }}>{row.name}</b>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{row.sub}</span>
      </span>
      {row.status ? (
        <span data-row-status style={{ flex: 'none', fontSize: '0.75rem', fontWeight: 600, paddingTop: 2, whiteSpace: 'nowrap', color: row.status.color }}>
          {row.status.words}
        </span>
      ) : null}
    </>
  )
}

/**
 * The picked day under the grid: its rows, then the lines the list does not draw beside **Open the day**.
 * `lines` is the day's cell, so the list and the cell never disagree.
 */
export function CalendarPhoneDayList({
  dayWords,
  rows,
  lines,
  onOpenDay,
}: {
  /** 'Thu, Dec 10'. */
  dayWords: string
  rows: readonly CalendarPhoneDayRow[]
  lines: readonly MonthCellLine[]
  onOpenDay: () => void
}) {
  const alsoLines = lines.filter((l) => !l.listed)
  const empty = rows.length === 0 && lines.length === 0
  const countWords = monthDayCountWords(rows.length)
  return (
    <section
      data-testid="calendar-phone-day"
      aria-label={`${dayWords}, the day's list`}
      style={{ marginTop: 10, border: '1px solid var(--border)', borderRadius: 10, padding: '8px 10px', background: 'var(--surface)' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, paddingBottom: 4 }}>
        <h3 style={{ margin: 0, fontSize: '0.875rem', fontWeight: 600 }}>{dayWords}</h3>
        {countWords ? <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{countWords}</span> : null}
      </div>
      {empty ? (
        <EmptyState compact {...CALENDAR_DAY_EMPTY} />
      ) : (
        <>
          {rows.map((row) => (
            <div key={row.key} style={ROW_WRAP_STYLE}>
              {row.to ? (
                <Link to={row.to} data-day-row={row.kind} style={ROW_STYLE}>
                  <RowBody row={row} />
                </Link>
              ) : row.onPress ? (
                <button
                  type="button"
                  data-day-row={row.kind}
                  onClick={row.onPress}
                  style={{ ...ROW_STYLE, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit' }}
                >
                  <RowBody row={row} />
                </button>
              ) : (
                <div data-day-row={row.kind} style={ROW_STYLE}>
                  <RowBody row={row} />
                </div>
              )}
            </div>
          ))}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '6px 8px',
              borderTop: '1px solid var(--border)',
              paddingTop: 8,
              marginTop: rows.length ? 0 : 2,
            }}
          >
            {alsoLines.map((l) => (
              <span
                key={l.kind}
                data-day-also={l.kind}
                style={{ borderRadius: 3, padding: '1px 6px', fontSize: '0.75rem', fontWeight: 600, background: l.background, color: l.color }}
              >
                {l.words}
              </span>
            ))}
            <button
              type="button"
              onClick={onOpenDay}
              style={{
                marginLeft: 'auto',
                minHeight: 44,
                padding: '0.35rem 0.75rem',
                background: 'var(--bg-muted)',
                color: 'var(--text-strong)',
                border: '1px solid var(--border-strong)',
                borderRadius: 4,
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '0.875rem',
              }}
            >
              Open the day
            </button>
          </div>
        </>
      )}
    </section>
  )
}

/** Under the grid when no day is picked and today is out of view. */
export function CalendarPhoneDayHint() {
  return (
    <p data-testid="calendar-phone-day-hint" style={{ margin: '10px 2px 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
      Tap a day to list it here.
    </p>
  )
}
