import { useEffect, useState, type CSSProperties } from 'react'
import { pipeDefaults, pipeOrder, pipeSale, stickLength, type PipeGroup } from '../../lib/bids/pricingRoundUp'
import { loadPipeGroups, savePipeRule, type PipeScope } from '../../lib/bids/pricingRoundUpIo'
import { ORDER_INCREMENT_UNITS, formatOrderIncrement, orderIncrementIsFeet, parseOrderIncrementUnit, type OrderIncrement } from '../../lib/materials/orderIncrement'
import { formatErrorMessage } from '../../utils/errorHandling'
import { Money } from '../Money'

type Props = PipeScope & {
  counts: ReadonlyMap<string, number>
  locked: boolean
  bookRate: number | null
  currentRate: number | null
  canPrice: boolean
  guard: () => boolean
  reload: () => Promise<void>
  applySale: (unit: number) => Promise<boolean>
  close: () => void
}

const field: CSSProperties = { fontSize: '1rem', color: 'var(--text-base)', background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 5, padding: '0.35rem', maxWidth: '100%' }
const action: CSSProperties = { ...field, fontSize: '0.82rem', color: 'var(--text-link)', padding: '0.4rem 0.65rem', cursor: 'pointer' }
const line: CSSProperties = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }
const ft = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 4 }) + ' ft'

export function PricingRoundUp(props: Props) {
  const { bidId, versionId, rowId, close } = props
  const [groups, setGroups] = useState<PipeGroup[] | null>(null)
  const [error, setError] = useState('')
  const [partId, setPartId] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    setError('')
    setGroups(null)
    loadPipeGroups({ bidId, versionId, rowId }).then(parts => {
      if (!active) return
      setGroups(parts)
      setPartId(parts.length === 1 ? parts[0]?.part.id ?? '' : '')
    }).catch(e => { if (active) setError(formatErrorMessage(e, 'Could not read the takeoff')) })
    return () => { active = false }
  }, [bidId, versionId, rowId, attempt])

  const group = groups?.find(g => g.part.id === partId) ?? null
  return (
    <tr><td colSpan={10} style={{ background: 'var(--bg-blue-tint)', borderBottom: '1px solid var(--border)' }}>
      <section aria-label="Round up pipe" style={{ display: 'grid', gap: '0.65rem', padding: '0.85rem', width: 'min(44rem, 85vw)', boxSizing: 'border-box', position: 'sticky', left: 0 }}>
        <div style={{ ...line, justifyContent: 'space-between' }}>
          <strong>Round up · {ft(props.counts.get(rowId) ?? 0)} on this row</strong>
          <button type="button" style={action} onClick={close} disabled={busy}>Close</button>
        </div>
        {notice && <span role="status" style={{ color: 'var(--text-green-700)' }}>{notice}</span>}
        {error ? <div role="alert">{error} <button type="button" style={action} onClick={() => setAttempt(n => n + 1)}>Retry</button></div>
          : !groups ? <span role="status">Checking Takeoffs…</span>
          : groups.length > 1 ? (
            <label>Part to round <select style={field} value={partId} disabled={busy} onChange={e => { setNotice(''); setPartId(e.target.value) }}>
              <option value="">Choose a part</option>
              {groups.map(g => <option key={g.part.id} value={g.part.id}>{g.part.name}</option>)}
            </select></label>
          ) : group ? <strong>{group.part.name}</strong> : null}
        {groups && (!groups.length || group) && <OrderEditor key={partId} {...props} canPrice={props.canPrice && groups.length <= 1} group={group} busy={busy} setBusy={setBusy} onSaved={rule => {
          setGroups(groups.map(g => g !== group ? g : { ...g, lines: g.lines.map(l => ({ ...l, order_increment: rule?.increment ?? null, order_increment_unit: rule?.unit ?? null })) }))
          setNotice(rule ? 'Sold in saved for this part.' : 'Rounding removed for this part.')
        }} />}
      </section>
    </td></tr>
  )
}

function OrderEditor(props: Props & { group: PipeGroup | null; onSaved: (rule: OrderIncrement | null) => void; busy: boolean; setBusy: (busy: boolean) => void }) {
  const { group, counts, rowId, busy, setBusy, locked, bookRate, currentRate } = props
  const defaults = group && pipeDefaults(group)
  const [size, setSize] = useState(String(defaults?.rule?.increment ?? 20))
  const [unit, setUnit] = useState(defaults?.rule?.unit ?? 'ft_stick')
  const [rate, setRate] = useState(bookRate && bookRate > 0 ? String(bookRate) : '')
  const [error, setError] = useState('')
  const [pricing, setPricing] = useState(false)
  const increment = stickLength(size)
  const rule = increment ? { increment, unit } : null
  const order = rule && pipeOrder(group, counts, rowId, rule)
  const sale = order && pipeSale(rate, order.ordered, order.needed)
  const saved = group?.lines.some(l => l.order_increment != null)
  const changed = !saved || defaults?.mixed || defaults?.rule?.increment !== increment || defaults?.rule?.unit !== unit
  async function apply(next: OrderIncrement | null) {
    if (!group || busy || !props.guard()) return
    setBusy(true)
    setError('')
    try {
      await savePipeRule(props, group, next)
      props.onSaved(next)
      await props.reload()
    } catch (e) {
      setError(formatErrorMessage(e, 'Check the Sold in rule in Takeoffs'))
    } finally { setBusy(false) }
  }
  async function price() {
    if (!sale || busy || !props.guard()) return
    setBusy(true)
    setError('')
    try {
      if (await props.applySale(sale.unit)) props.close()
      else setError('The sale price did not save. Check the row and try again.')
    } catch (e) {
      setError(formatErrorMessage(e, 'Check the sale price'))
    } finally { setBusy(false) }
  }

  if (defaults?.pieces) return <span>This part is sold by the piece. Check its Sold in rule in Takeoffs.</span>
  return (
    <>
      {group ? <span>
        {defaults?.mixed ? 'Lines have different rules.' : saved && defaults?.rule ? 'Saved here · ' + formatOrderIncrement(defaults.rule) : defaults?.rule ? 'Catalog · ' + formatOrderIncrement(defaults.rule) : 'Check the supplier length.'}
        {' '}Saving changes every line for this part in this bid version only.
      </span> : <span>Footage preview only. Link a part in Takeoffs to save a purchase rule and include its cost.</span>}
      <div style={line}>
        <label>Sold in <input aria-label="Sold in feet" style={{ ...field, width: '6rem' }} inputMode="decimal" value={size} disabled={busy} onChange={e => setSize(e.target.value)} /></label>
        <select aria-label="How the pipe is sold" style={field} value={unit} disabled={busy} onChange={e => setUnit(parseOrderIncrementUnit(e.target.value))}>
          {ORDER_INCREMENT_UNITS.filter(u => orderIncrementIsFeet(u.key)).map(u => <option key={u.key} value={u.key}>{u.label}</option>)}
        </select>
      </div>
      {!rule ? <span role="alert">Enter a positive length with up to four decimal places.</span>
        : !order ? <span role="alert">Check the quantities for this part in Counts and Takeoffs.</span>
        : <>
          <div aria-live="polite" style={line}>
            <span>{ft(order.needed)} needed{order.rows > 1 ? ' across ' + order.rows + ' rows' : ''}</span>
            <strong style={{ fontSize: '1.05rem', color: 'var(--text-blue-700)' }}>Buy {ft(order.ordered)}</strong>
            <span>{order.packs} {unit === 'ft_coil' ? 'coil' : 'stick'}{order.packs === 1 ? '' : 's'} × {ft(rule.increment)}</span>
            <span style={{ color: 'var(--text-amber-700)' }}>{ft(order.extra)} extra</span>
          </div>
          <div aria-hidden="true" style={{ display: 'flex', gap: 4 }}>
            {Array.from({ length: order.packs <= 24 ? order.packs : 1 }, (_, i) => {
              const used = order.packs <= 24 ? order.needed / rule.increment - i : order.needed / order.ordered
              return <div key={i} style={{ flex: 1, height: 10, borderRadius: 3, overflow: 'hidden', background: 'var(--text-amber-700)' }}>
                <div style={{ width: Math.min(100, Math.max(0, used * 100)) + '%', height: '100%', background: 'var(--text-blue-700)' }} />
              </div>
            })}
          </div>
          {group && <div style={line}>
            {order.unitPrice > 0 ? <span>{changed ? 'Takeoff change before tax' : 'Extra material before tax'} <strong>{changed && order.costChange > 0 ? '+' : ''}<Money amount={changed ? order.costChange : order.extraCost} /></strong></span> : <span>Enter a cost per foot in Takeoffs to price this part.</span>}
            {!locked && changed && <button type="button" disabled={busy} style={action} onClick={() => void apply(rule)}>Save Sold in</button>}
            {!locked && saved && <button type="button" disabled={busy} style={action} onClick={() => void apply(null)}>Remove rounding</button>}
          </div>}
          {locked ? <span>Choose Revise to change a sent bid.</span> : <>
            <span>Counts, labor and the customer price stay the same when you round materials.</span>
            {order.singleRun && order.extra > 0 && props.canPrice && (!group || !changed) && <>
              <label style={line}><input type="checkbox" checked={pricing} disabled={busy} onChange={e => setPricing(e.target.checked)} />Price the full order for the customer</label>
              {pricing && <>
                <div style={line}>
                  <label>Original sale price per ft <input inputMode="decimal" value={rate} style={{ ...field, width: '6rem' }} disabled={busy} onChange={e => setRate(e.target.value)} /></label>
                  {sale ? <button type="button" style={action} disabled={busy || sale.unit === currentRate} onClick={() => void price()}>Set sale to <Money amount={sale.total} /></button> : <span>Enter the rate before rounding.</span>}
                </div>
                {sale && <span>This sets the sale price to <Money amount={sale.unit} /> per installed foot, rounded to cents. Review the price if footage changes.</span>}
              </>}
            </>}
          </>}
        </>}
      {error && <span role="alert">{error}</span>}
    </>
  )
}
