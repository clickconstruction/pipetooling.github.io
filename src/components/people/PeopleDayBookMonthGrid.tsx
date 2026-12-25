/**
 * People → Day book, the Month view (to-dos/day-book, PR 3): the rhythm grid.
 *
 * Rows are kinds of work, columns the days of the month, a cell the initials of who did
 * it. A run of empty working days turns amber only when the queue held work — the kernel
 * (`dayBookRhythm.ts`) decides; this file only draws. Tap a cell to open that day.
 *
 * On a phone (punch list #519) the month does not fit as one line: 31 days at 24 px each
 * are 840 px. Each kind of work draws its own month as weeks instead, seven days across
 * and Monday first as the Week view runs, so every day is a fingertip wide and tall and a
 * run of empty days still reads as a run. The cells, their states and their words are the
 * desk's own.
 */
import type { CSSProperties } from 'react'
import { dayBookDayLabel } from '../../lib/people/dayBook'
import { rhythmRowSentence, type RhythmCell, type RhythmGrid } from '../../lib/people/dayBookRhythm'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

type Props = {
  grid: RhythmGrid
  today: string
  onOpenDay: (day: string) => void
}

const CELL: Record<RhythmCell['state'], CSSProperties> = {
  done: { background: 'var(--bg-blue-tint)', color: 'var(--text-link)', fontWeight: 600 },
  none: { background: 'var(--surface)', color: 'var(--text-muted)' },
  gap: { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-700)', fontWeight: 600 },
  closed: { background: 'var(--bg-subtle)', color: 'var(--text-muted)' },
  today: { background: 'var(--surface)', color: 'var(--text-muted)', outline: '2px solid var(--text-strong)', outlineOffset: -2 },
  future: { background: 'var(--surface)', color: 'transparent' },
}

function cellTitle(cell: RhythmCell, rowLabel: string): string {
  const day = dayBookDayLabel(cell.day)
  if (cell.state === 'closed') return `${day} — nobody clocked in`
  if (cell.state === 'future') return day
  if (cell.who.length === 0) return cell.state === 'gap' ? `${day} — nothing on ${rowLabel} while work was waiting` : `${day} — nothing on ${rowLabel}`
  return `${day} — ${cell.who.map((w) => `${w.name} · ${w.count}`).join(', ')}`
}

export default function PeopleDayBookMonthGrid({ grid, today, onOpenDay }: Props) {
  const dayNum = (ymd: string) => String(Number(ymd.slice(8, 10)))
  const dow = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'narrow', timeZone: 'UTC' })
  const narrow = useNarrowViewport640()
  const labelCol = 'minmax(92px, 120px)'
  const cols = `${labelCol} repeat(${grid.days.length}, minmax(24px, 1fr))`
  return (
    <div style={{ display: 'grid', gap: '0.5rem' }}>
      {narrow ? (
        <div role="table" aria-label="Month rhythm" data-layout="weeks" style={{ display: 'grid', gap: '1rem', fontSize: '0.7rem' }}>
          {grid.rows.map((row) => (
            <div key={row.chip} role="row" style={{ display: 'grid', gap: 4, minWidth: 0 }}>
              <RowHead row={row} workingDays={grid.workingDays} />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 2 }}>
                {WEEK_HEADS.map((w, i) => (
                  <div key={i} aria-hidden="true" style={{ textAlign: 'center', fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                    {w}
                  </div>
                ))}
                {Array.from({ length: daysBeforeFirst(grid.days[0]) }, (_, i) => (
                  <span key={`lead-${i}`} aria-hidden="true" />
                ))}
                {row.cells.map((c) => (
                  <DayCell key={c.day} cell={c} rowLabel={row.label} onOpenDay={onOpenDay} dayNumber={dayNum(c.day)} isToday={c.day === today} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
      <div style={{ overflowX: 'auto' }}>
        <div role="table" aria-label="Month rhythm" style={{ display: 'grid', gridTemplateColumns: cols, gap: 2, fontSize: '0.7rem', minWidth: 560 }}>
          <div role="columnheader" style={{ ...eyebrow, alignSelf: 'end' }}>
            Kind of work
          </div>
          {grid.days.map((d) => (
            <div key={d} role="columnheader" style={{ textAlign: 'center', color: d === today ? 'var(--text-strong)' : 'var(--text-muted)', fontWeight: d === today ? 700 : 400, lineHeight: 1.1 }}>
              <div style={{ fontSize: '0.6rem' }}>{dow(d)}</div>
              <div style={{ fontVariantNumeric: 'tabular-nums' }}>{dayNum(d)}</div>
            </div>
          ))}
          {grid.rows.map((row) => (
            <RowCells key={row.chip} row={row} onOpenDay={onOpenDay} workingDays={grid.workingDays} />
          ))}
        </div>
      </div>
      )}
      <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: '0.4rem 0.9rem' }}>
        {grid.legend.map((l) => (
          <span key={l.initials}>
            <b style={{ color: 'var(--text-700)' }}>{l.initials}</b> {l.name}
          </span>
        ))}
        <span>
          <span style={{ display: 'inline-block', width: 10, height: 10, background: 'var(--bg-amber-tint)', border: '1px solid var(--text-amber-700)', verticalAlign: '-1px', marginRight: 4 }} />
          three working days with nothing while work was waiting
        </span>
        <span>
          <span style={{ display: 'inline-block', width: 10, height: 10, background: 'var(--bg-subtle)', border: '1px solid var(--border)', verticalAlign: '-1px', marginRight: 4 }} />
          nobody clocked in
        </span>
      </p>
    </div>
  )
}

/** Monday first, as the Week view runs. */
const WEEK_HEADS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const

/** How many days of the week stand before the first one drawn, with Monday first. */
function daysBeforeFirst(firstDay: string | undefined): number {
  if (!firstDay) return 0
  return (new Date(`${firstDay}T12:00:00Z`).getUTCDay() + 6) % 7
}

function RowHead({ row, workingDays }: { row: RhythmGrid['rows'][number]; workingDays: number }) {
  return (
    <div role="rowheader" style={{ alignSelf: 'center', paddingRight: 6, minWidth: 0 }}>
      <div style={{ fontWeight: 600, color: 'var(--text-strong)', fontSize: '0.78rem' }}>{row.label}</div>
      <div style={{ color: 'var(--text-muted)', fontSize: '0.66rem', lineHeight: 1.2 }}>{rhythmRowSentence(row, workingDays)}</div>
    </div>
  )
}

function RowCells({ row, onOpenDay, workingDays }: { row: RhythmGrid['rows'][number]; onOpenDay: (day: string) => void; workingDays: number }) {
  return (
    <>
      <RowHead row={row} workingDays={workingDays} />
      {row.cells.map((c) => (
        <DayCell key={c.day} cell={c} rowLabel={row.label} onOpenDay={onOpenDay} />
      ))}
    </>
  )
}

/**
 * One day of one kind of work. With `dayNumber` it is a phone's cell: a fingertip tall, with the
 * day of the month over the initials, since a week-wide month has no head row to carry the date.
 */
function DayCell({
  cell: c,
  rowLabel,
  onOpenDay,
  dayNumber,
  isToday,
}: {
  cell: RhythmCell
  rowLabel: string
  onOpenDay: (day: string) => void
  dayNumber?: string
  isToday?: boolean
}) {
  const clickable = c.state !== 'future'
  const label = c.who.map((w) => w.initials).join(' ')
  const mark = label || (c.state === 'closed' ? '·' : c.state === 'gap' ? '—' : '')
  return (
    <button
      type="button"
      role="cell"
      disabled={!clickable}
      title={cellTitle(c, rowLabel)}
      aria-label={cellTitle(c, rowLabel)}
      data-state={c.state}
      onClick={() => clickable && onOpenDay(c.day)}
      style={{
        font: 'inherit',
        fontSize: '0.66rem',
        lineHeight: 1.1,
        padding: '0.35rem 0.1rem',
        minHeight: dayNumber ? PHONE_PRESS_MIN_HEIGHT : 30,
        border: '1px solid var(--border)',
        borderRadius: 4,
        cursor: clickable ? 'pointer' : 'default',
        whiteSpace: 'normal',
        wordBreak: 'break-word',
        ...CELL[c.state],
      }}
    >
      {dayNumber ? (
        <>
          <span data-day-number style={{ display: 'block', fontSize: '0.6rem', fontWeight: isToday ? 700 : 400, color: isToday ? 'var(--text-strong)' : 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
            {dayNumber}
          </span>
          <span style={{ display: 'block', minHeight: '1.1em' }}>{mark}</span>
        </>
      ) : (
        mark
      )}
    </button>
  )
}

const eyebrow: CSSProperties = { fontSize: '0.62rem', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }
