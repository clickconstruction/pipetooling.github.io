import { useMemo, useState } from 'react'
import {
  OVERHEAD_PEOPLE_WINDOWS,
  buildOverheadPeopleTable,
  overheadPeopleShare,
  type OverheadPeoplePartsInput,
  type OverheadPeopleWindowKey,
} from '../../lib/overheadPeopleTable'
import type { OverheadSessionDetailLine } from '../../lib/overheadDailyLabor'
import type { OverheadPeopleCellColumn } from '../../lib/overheadPeopleCellModel'
import { OverheadPeopleCellModal } from './OverheadPeopleCellModal'
import { EmptyState } from '../EmptyState'
import { overheadPoolEmptyWords } from '../../lib/people/peopleEmptyWords'

/**
 * People → Overhead "who makes up overhead" table (v2.2675). Presentational:
 * the tab passes the 90-day labor detail lines and person-resolved parts
 * lines its KPI effect already holds; the window chips slice them client-side
 * (no refetch). Every cell shows the amount and its share of the column, and
 * every dollar cell opens the lines behind it (v2.3264, `OverheadPeopleCellModal`).
 */

const money = (v: number): string => `$${Math.round(v).toLocaleString('en-US')}`
const pct = (share: number | null): string => (share == null ? '—' : `${Math.round(share * 100)}%`)
const hrs = (h: number): string => `${(Math.round(h * 10) / 10).toLocaleString('en-US')}h`

const COLS = [
  { key: 'officeLaborUsd', label: 'Office labor', color: '#8b5cf6' },
  { key: 'bidLaborUsd', label: 'Bid labor', color: 'var(--text-blue-500)' },
  { key: 'officePartsUsd', label: 'Office parts', color: '#f59e0b' },
  { key: 'totalUsd', label: 'Total', color: 'var(--text-strong)' },
] as const

const cellStyle = {
  padding: '0.4rem 0.6rem',
  textAlign: 'right' as const,
  whiteSpace: 'nowrap' as const,
  fontVariantNumeric: 'tabular-nums' as const,
  borderBottom: '1px solid var(--border)',
}

type OpenCell = { person: string | null; unattributed: boolean; column: OverheadPeopleCellColumn }

export function OverheadPeopleTable({
  labor,
  parts,
  endYmd,
  loading,
}: {
  labor: ReadonlyArray<OverheadSessionDetailLine>
  parts: ReadonlyArray<OverheadPeoplePartsInput>
  endYmd: string | null
  loading: boolean
}) {
  const [windowKey, setWindowKey] = useState<OverheadPeopleWindowKey>('week')
  const [openCell, setOpenCell] = useState<OpenCell | null>(null)
  const win = OVERHEAD_PEOPLE_WINDOWS.find((w) => w.key === windowKey) ?? OVERHEAD_PEOPLE_WINDOWS[1]
  const days = win?.days ?? 7
  const table = useMemo(
    () => (endYmd ? buildOverheadPeopleTable({ labor, parts, endYmd, days }) : null),
    [labor, parts, endYmd, days],
  )

  const cell = (value: number, columnTotal: number, strong: boolean, who: OpenCell, label: string) => {
    // On a phone the total ends the row's first line and each other figure follows with its column's name.
    const says = strong ? { 'data-cell': 'end' } : { 'data-label': label[0]!.toUpperCase() + label.slice(1) }
    const share = overheadPeopleShare(value, columnTotal)
    if (!(value > 0)) {
      return (
        <td {...says} data-blank="" style={cellStyle}>
          <span style={{ fontWeight: strong ? 700 : 500, color: 'var(--text-faint)' }}>—</span>
        </td>
      )
    }
    return (
      <td {...says} style={cellStyle}>
        <button
          type="button"
          onClick={() => setOpenCell(who)}
          title="Open the sessions and purchases that add up to this"
          aria-label={`${who.person ?? 'Everyone'}, ${label}, ${money(value)}${share != null ? `, ${pct(share)} of the column` : ''} — open the lines behind it`}
          style={{ border: 'none', background: 'transparent', padding: '0.1rem 0.25rem', margin: '-0.1rem -0.25rem', borderRadius: 4, cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit', color: 'var(--text-strong)', fontWeight: strong ? 700 : 500, fontVariantNumeric: 'tabular-nums', textDecoration: 'underline', textDecorationColor: 'var(--border-strong)', textUnderlineOffset: 3 }}
        >
          {money(value)}
          <span style={{ marginLeft: '0.4rem', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>{pct(share)}</span>
        </button>
      </td>
    )
  }

  return (
    <div style={{ marginBottom: '1rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-page)', padding: '0.6rem 0.75rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <strong style={{ color: 'var(--text-strong)', fontSize: '0.9375rem' }}>Who makes up overhead</strong>
        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
          {table ? (table.days === 1 ? table.endYmd : `${table.startYmd} → ${table.endYmd}`) : ''}
        </span>
        <div role="group" aria-label="Window" style={{ marginLeft: 'auto', display: 'flex', border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
          {OVERHEAD_PEOPLE_WINDOWS.map((w) => (
            <button
              key={w.key}
              type="button"
              aria-pressed={w.key === windowKey}
              onClick={() => setWindowKey(w.key)}
              style={{
                border: 0,
                borderRight: '1px solid var(--border)',
                background: w.key === windowKey ? 'var(--bg-blue-tint)' : 'transparent',
                color: w.key === windowKey ? 'var(--text-blue-800)' : 'var(--text-muted)',
                fontWeight: w.key === windowKey ? 700 : 500,
                // fontFamily, not the `font` shorthand: mixing the shorthand with fontWeight/fontSize
                // makes React reset the longhands on re-render (the v2.770 tab-pill bug).
                fontFamily: 'inherit',
                fontSize: '0.8125rem',
                padding: '0.25rem 0.6rem',
                cursor: 'pointer',
              }}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {loading || !table ? (
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>{loading ? 'Loading…' : '—'}</div>
      ) : table.rows.length === 0 ? (
        <EmptyState compact {...overheadPoolEmptyWords(windowKey, setWindowKey)} />
      ) : (
        <div style={{ overflowX: 'auto', marginTop: '0.5rem' }}>
          <table data-phone-stack style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '0.3rem 0.6rem', fontSize: '0.7rem', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>
                  Person
                </th>
                {COLS.map((c) => (
                  <th
                    key={c.key}
                    style={{ textAlign: 'right', padding: '0.3rem 0.6rem', fontSize: '0.7rem', letterSpacing: '0.06em', textTransform: 'uppercase', color: c.color, borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r) => (
                <tr key={r.name}>
                  <td data-cell="title" style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid var(--border)', color: r.unattributed ? 'var(--text-muted)' : 'var(--text-strong)', fontStyle: r.unattributed ? 'italic' : 'normal' }}>
                    {r.name}
                    {r.hours > 0 && <span style={{ marginLeft: '0.4rem', fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'normal' }}>{hrs(r.hours)}</span>}
                  </td>
                  {cell(r.officeLaborUsd, table.totals.officeLaborUsd, false, { person: r.name, unattributed: r.unattributed, column: 'officeLaborUsd' }, 'office labor')}
                  {cell(r.bidLaborUsd, table.totals.bidLaborUsd, false, { person: r.name, unattributed: r.unattributed, column: 'bidLaborUsd' }, 'bid labor')}
                  {cell(r.officePartsUsd, table.totals.officePartsUsd, false, { person: r.name, unattributed: r.unattributed, column: 'officePartsUsd' }, 'office parts')}
                  {cell(r.totalUsd, table.totals.totalUsd, true, { person: r.name, unattributed: r.unattributed, column: 'totalUsd' }, 'total')}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td data-cell="title" style={{ padding: '0.4rem 0.6rem', fontWeight: 700, color: 'var(--text-strong)' }}>
                  Pool
                  {table.totals.hours > 0 && <span style={{ marginLeft: '0.4rem', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>{hrs(table.totals.hours)}</span>}
                </td>
                {COLS.map((c) => (
                  <td key={c.key} {...(c.key === 'totalUsd' ? { 'data-cell': 'end' } : { 'data-label': c.label })} data-blank={table.totals[c.key] > 0 ? undefined : ''} style={{ ...cellStyle, borderBottom: 0, fontWeight: 700, color: 'var(--text-strong)' }}>
                    {table.totals[c.key] > 0 ? (
                      <button
                        type="button"
                        onClick={() => setOpenCell({ person: null, unattributed: false, column: c.key })}
                        title="Open every line in this column, grouped by person"
                        aria-label={`Everyone, ${c.label.toLowerCase()}, ${money(table.totals[c.key])} — open the lines behind it`}
                        style={{ border: 'none', background: 'transparent', padding: '0.1rem 0.25rem', margin: '-0.1rem -0.25rem', borderRadius: 4, cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit', color: 'var(--text-strong)', fontWeight: 700, fontVariantNumeric: 'tabular-nums', textDecoration: 'underline', textDecorationColor: 'var(--border-strong)', textUnderlineOffset: 3 }}
                      >
                        {money(table.totals[c.key])}
                        <span style={{ marginLeft: '0.4rem', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                          {c.key === 'totalUsd' ? '100%' : pct(overheadPeopleShare(table.totals[c.key], table.totals.totalUsd))}
                        </span>
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p style={{ margin: '0.4rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-faint)' }}>
        Percentages are each person's share of that column; the Pool row shows each column's share of the whole. Card purchases attribute by card
        nickname; supply invoices, ACH/wire, and tally lines have no person and sit on the last row so the columns still sum to the pool. Click any
        dollar to see the sessions and purchases behind it.
      </p>
      {openCell && table ? (
        <OverheadPeopleCellModal
          table={table}
          person={openCell.person}
          unattributed={openCell.unattributed}
          column={openCell.column}
          labor={labor}
          parts={parts}
          onColumnChange={(column) => setOpenCell({ ...openCell, column })}
          onClose={() => setOpenCell(null)}
        />
      ) : null}
    </div>
  )
}
