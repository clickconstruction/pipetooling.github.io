/**
 * People → Subs gets the Pay view's reach (punch list #346, PR 5): the tiles over the roster. Owed, ready to pay
 * now, what sits on nobody's row, and a box that shows the rows and the shared sheets adding up to the total.
 *
 * The figures are `owedTiles` over the same sheets the rows open into, so a tile and a row cannot disagree.
 *
 * On a phone (punch list #521) every tile a desk draws is drawn, two to a row, and the box that adds up takes a row
 * of its own when the tiles before it fill their rows. *Open the pay run* stands a fingertip tall there, and its
 * margin gives the growth back, so the tile is as tall as it was.
 */
import type { CSSProperties } from 'react'
import { owedMoney, type OwedTiles } from '../../lib/people/subOwedBreakdown'
import type { TeamSheetRule } from '../../lib/subWorkOrders/teamSheetRule'
import { IN_LINE_PRESS_DRAWN, thumbInLine } from '../../lib/phonePress'
import { MoneyText } from '../Money'

const tile: CSSProperties = { flex: '1 1 150px', minWidth: 0, border: '1px solid var(--border)', borderRadius: 8, padding: '0.5rem 0.7rem', background: 'var(--surface)' }
const k: CSSProperties = { fontSize: '0.66rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-faint)' }
const v: CSSProperties = { fontSize: '1.15rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--text-strong)' }
const small: CSSProperties = { fontSize: '0.75rem', color: 'var(--text-muted)' }
const door: CSSProperties = { padding: 0, border: 'none', background: 'none', cursor: 'pointer', fontSize: 'inherit', color: 'var(--text-link)', fontFamily: 'inherit' }

/** A phone's tiles, two to a row. A desk keeps its one wrapping row. */
const phoneGrid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginBottom: '0.75rem' }
const deskRow: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: '0.75rem' }
const phoneDoor: CSSProperties = { ...door, ...thumbInLine(IN_LINE_PRESS_DRAWN), display: 'inline-flex', alignItems: 'center' }

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

export function PeopleSubsReach({ tiles, rule, narrow = false, onOpenPayRun }: { tiles: OwedTiles; rule: TeamSheetRule; narrow?: boolean; onOpenPayRun: () => void }) {
  const inNoFigure = rule === 'payroll' && tiles.payrollOpen > 0
  // Three tiles stand before the box that adds up, or four with In no figure. After three it fills the second row's
  // other half. After four it takes a row of its own, so no half row is left empty.
  const addsUpAlone = narrow && inNoFigure
  return (
    <div data-testid="subs-reach-tiles" data-reach-phone={narrow ? '' : undefined} style={narrow ? phoneGrid : deskRow}>
      <div style={tile}>
        <div style={k}>{rule === 'owed' && tiles.teamOpen > 0 ? 'Owed for sub labor' : 'Owed to subs'}</div>
        <div style={v}><MoneyText text={owedMoney(tiles.owed)} /></div>
        <div style={small}>
          {n(tiles.owedPeople, 'person', 'people')} · {n(tiles.owedSheets, 'sheet', 'sheets')}
          {rule === 'owed' && tiles.teamOpen > 0 ? <MoneyText text={` · ${owedMoney(tiles.teamOpen)} of it to teammates`} /> : ''}
        </div>
      </div>
      <div style={{ ...tile, borderColor: tiles.ready > 0 ? 'var(--border-green, var(--border))' : 'var(--border)' }}>
        <div style={k}>Ready to pay now</div>
        <div style={{ ...v, color: tiles.ready > 0 ? 'var(--text-green-700)' : 'var(--text-strong)' }}><MoneyText text={owedMoney(tiles.ready)} /></div>
        <div style={small}>
          {n(tiles.readySheets, 'sheet', 'sheets')}
          {/* A phone's tile is too narrow for both on one line, so the press takes the next one and no dot is left hanging. */}
          {narrow ? <br /> : ' · '}
          <button type="button" data-testid="subs-reach-pay-run" style={narrow ? phoneDoor : door} onClick={onOpenPayRun}>
            Open the pay run ›
          </button>
        </div>
      </div>
      <div data-testid="subs-reach-shared" style={tile}>
        <div style={k}>On nobody's row</div>
        <div style={v}><MoneyText text={owedMoney(tiles.shared)} /></div>
        <div style={small}>{tiles.sharedSheets > 0 ? `${n(tiles.sharedSheets, 'sheet', 'sheets')} with no one sub` : 'every sheet has one sub'}</div>
      </div>
      {inNoFigure ? (
        <div data-testid="subs-reach-in-no-figure" style={{ ...tile, borderColor: 'var(--border-amber)', background: 'var(--bg-amber-tint)' }}>
          <div style={{ ...k, color: 'var(--text-amber-900)' }}>In no figure</div>
          <div style={{ ...v, color: 'var(--text-amber-900)' }}><MoneyText text={owedMoney(tiles.payrollOpen)} /></div>
          <div style={{ ...small, color: 'var(--text-amber-800)' }}>open on {n(tiles.payrollSheets, 'sheet', 'sheets')} that name a teammate and no sub</div>
        </div>
      ) : null}
      <div data-testid="subs-reach-adds-up" style={{ ...tile, borderStyle: 'dashed', ...(addsUpAlone ? { gridColumn: '1 / -1' } : null) }}>
        <div style={k}>Adds up</div>
        <div style={{ ...small, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
          Rows <MoneyText text={owedMoney(tiles.rows)} />
          <br />+ on nobody's row <MoneyText text={owedMoney(tiles.shared)} />
          <br />
          <b style={{ color: tiles.addsUp ? 'var(--text-green-700)' : 'var(--text-red-700)' }}>
            = <MoneyText text={owedMoney(tiles.owed)} /> {tiles.addsUp ? '✓' : 'does not add up'}
          </b>
        </div>
      </div>
    </div>
  )
}

