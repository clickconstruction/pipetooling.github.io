/**
 * Materials → Deliveries (punch list #502, PR 2): every job's loads by the day each is due, the late one first.
 *
 * The sections, their order and every word on a row are the kernel's (`deliveriesByDay.ts`). This draws them: a
 * section's heading with its count, a load's name with its standing beside it, the job and what waits on it under
 * the name, and the row's press. **Call the rep** is a phone link with the rep's name beside it, or the words that
 * say no rep is on file with the door to Supply houses. The day a load is due is a value a person can change where
 * it sits, and **Set the day** is that same field on a load with no day yet (`CLAUDE.md` → Values in place).
 *
 * A load that came says its hour and who took it in, and one a person called short says when and what is missing
 * (PR 3b, `withArrivals`). **It's here** on a load that is not in opens the arrival sheet the Job Mode card opens,
 * for the office's own press: the truck may come a day early, so every load with a day and a job has it.
 *
 * The reads and the one write are `deliveryLoadsIo.ts`, handed in so a test draws made-up loads.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { inventoryChanged } from '../../lib/materials/deliveryInventoryUpdate'
import { DeliveryRecovery } from './DeliveryInventory'
import DeliveryArrivalSheet from './DeliveryArrivalSheet'
import { EmptyState } from '../EmptyState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { ChangeableValue, ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { useAuth } from '../../hooks/useAuth'
import { emptyWords } from '../../lib/emptyWords'
import { weekdayDate } from '../../lib/gc/words'
import { SET_THE_DAY, deliveriesByDay, repPress, type DeliveryLoad, type DeliveryRow } from '../../lib/materials/deliveriesByDay'
import { ITS_HERE, jobLoadOfDelivery, type JobLoad } from '../../lib/materials/deliveryArrival'
import { supabaseDeliveryArrivalIo, type DeliveryArrivalIo } from '../../lib/materials/deliveryArrivalIo'
import { supabaseDeliveryLoadsIo, type DeliveryLoadsIo } from '../../lib/materials/deliveryLoadsIo'
import { MATERIALS_TAB_LABELS } from '../../lib/materials/materialsGroups'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { todayYmdInAppTz } from '../../utils/dateUtils'

/** Where a load with no rep on file sends the person: the supply houses, where a rep is kept. */
export const DELIVERIES_REP_DOOR = '/materials?tab=supply-houses'
/** Where a wait that names no supplier sends the person: GC projects, whose Schedule window keeps the wait. */
export const DELIVERIES_SCHEDULE_DOOR = '/gc'
export const DELIVERIES_SCHEDULE_DOOR_WORDS = 'Open GC projects'
export const DELIVERIES_READING = 'Reading the deliveries…'
export const DELIVERIES_READ_FAILED = 'Could not read the deliveries.'

type Tone = 'red' | 'green' | 'amber' | 'blue' | 'grey'

/** The colour of a row's standing: late is red, in is green, short is amber whether in or not, shipped is blue. */
function toneOf(row: DeliveryRow): Tone {
  if (row.standing === 'call') return 'red'
  if (row.load.short) return 'amber'
  if (row.standing === 'in') return row.load.arrival?.answer === 'short' ? 'amber' : 'green'
  return row.load.shippedOn ? 'blue' : 'grey'
}

const TONES: Record<Tone, CSSProperties> = {
  red: { background: 'var(--bg-red-100)', color: 'var(--text-red-800)' },
  green: { background: 'var(--bg-green-100)', color: 'var(--text-green-800)' },
  amber: { background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' },
  blue: { background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)' },
  grey: { background: 'var(--bg-muted)', color: 'var(--text-700)' },
}

const section: CSSProperties = { margin: '0 0 1.5rem' }
const heading: CSSProperties = { display: 'flex', alignItems: 'baseline', gap: '0.5rem', margin: '0 0 0.4rem', fontSize: '1rem', fontWeight: 700, color: 'var(--text-strong)' }
const count: CSSProperties = { fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)' }
const list: CSSProperties = { listStyle: 'none', margin: 0, padding: 0, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', overflow: 'hidden' }
const rowStyle = (first: boolean, late: boolean): CSSProperties => ({ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem 1rem', padding: '0.7rem 0.9rem', borderTop: first ? 'none' : '1px solid var(--border)', borderLeft: late ? '4px solid var(--text-red-700)' : '4px solid transparent' })
const chip = (tone: Tone): CSSProperties => ({ ...TONES[tone], display: 'inline-block', marginLeft: '0.5rem', padding: '0.05rem 0.5rem', borderRadius: 999, fontSize: '0.8rem', fontWeight: 600 })
const under: CSSProperties = { marginTop: 2, fontSize: '0.875rem', color: 'var(--text-muted)' }
const callPress: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 36, padding: '0 0.9rem', borderRadius: 8, background: '#2563eb', color: '#fff', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }
const herePress: CSSProperties = { minHeight: 36, padding: '0 0.9rem', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const beside: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem 0.6rem', fontSize: '0.875rem', color: 'var(--text-muted)' }

type Props = { io?: DeliveryLoadsIo; arrivalIo?: DeliveryArrivalIo }

export default function MaterialsDeliveriesTab(props: Props) {
  const { user, role, readOnly } = useAuth()
  // A mounted tab must never carry the previous viewer's loads or pending reads forward.
  return <ViewerDeliveries key={JSON.stringify([user?.id, role, readOnly])} {...props} />
}

function ViewerDeliveries({ io = supabaseDeliveryLoadsIo, arrivalIo }: Props) {
  const today = todayYmdInAppTz()
  const { user: authUser, profileName, readOnly } = useAuth()
  /** The load whose arrival sheet is open, with its job. */
  const [arriving, setArriving] = useState<{ jobId: string; load: JobLoad } | null>(null)
  const [loads, setLoads] = useState<DeliveryLoad[] | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [busy, setBusy] = useState(false)

  const revision = useRef(0)
  const read = useCallback(async () => {
    const own = ++revision.current
    setBusy(true)
    try {
      const latest = await io.read(today)
      if (own !== revision.current) return
      setLoads(latest)
      setFailure(null)
    } catch (e) {
      if (own === revision.current) setFailure(recoveryFailureFromError(e, DELIVERIES_READ_FAILED))
    } finally {
      if (own === revision.current) setBusy(false)
    }
  }, [io, today])

  useEffect(() => {
    void read()
    const refreshOrders = () => { void read() }
    inventoryChanged.addEventListener('refresh', refreshOrders)
    return () => inventoryChanged.removeEventListener('refresh', refreshOrders)
  }, [read])

  const sections = useMemo(() => (loads ? deliveriesByDay(loads, today) : []), [loads, today])

  /** Set the day: the write, then the list read again. A failure is thrown back to the field, which shows its reason. */
  const keepDay = async (load: DeliveryLoad, day: string) => {
    await io.setDay(load, day)
    await read()
  }

  /** The day a load is due, as a value a person can change where it sits. With no day yet its words are Set the day. */
  const dayValue = (load: DeliveryLoad) => (
    <ChangeableValue
      text={load.expectedOn ? weekdayDate(load.expectedOn) : SET_THE_DAY}
      label={`the day ${load.title} is due`}
      type="date"
      value={load.expectedOn ?? ''}
      hint="The day the supplier says it comes."
      onKeep={(day) => keepDay(load, day)}
    />
  )

  /** It's here, on a load that is not in and has a day and a job: the office's own press. */
  const here = (row: DeliveryRow) => {
    const jobId = row.load.jobId
    const load = row.standing === 'in' || row.standing === 'noDay' ? null : jobLoadOfDelivery(row.load)
    if (!load || !jobId) return null
    return (
      <button type="button" style={herePress} data-testid="delivery-its-here" aria-label={`${ITS_HERE}: ${row.load.title}`} onClick={() => setArriving({ jobId, load })}>
        {ITS_HERE}
      </button>
    )
  }

  const press = (row: DeliveryRow) => {
    if (row.press === 'setDay') return <span style={beside}>{dayValue(row.load)}</span>
    if (row.press !== 'callRep') return null
    const rep = repPress(row.load)
    if (rep.kind === 'none') {
      return (
        <span style={beside} data-testid="delivery-no-rep">
          <span>{rep.words}</span>
          <Link to={rep.door === 'schedule' ? DELIVERIES_SCHEDULE_DOOR : DELIVERIES_REP_DOOR} style={{ color: 'var(--text-link)', fontWeight: 600 }}>
            {rep.door === 'schedule' ? DELIVERIES_SCHEDULE_DOOR_WORDS : `Open ${MATERIALS_TAB_LABELS['supply-houses']}`}
          </Link>
        </span>
      )
    }
    return (
      <span style={beside}>
        <a href={rep.href} style={callPress}>
          {rep.label}
        </a>
        {rep.who ? <span>{rep.who}</span> : null}
      </span>
    )
  }

  return (
    <div data-testid="materials-deliveries-tab">
      {!arriving && authUser && !readOnly ? (
        <DeliveryRecovery onSettled={read} userId={authUser.id} io={arrivalIo ?? (io === supabaseDeliveryLoadsIo ? supabaseDeliveryArrivalIo : undefined)} />
      ) : null}
      {failure ? <OfflineRetryPanel failure={failure} onRetry={read} surface="materials-deliveries" idempotent busy={busy} style={{ margin: '0 0 0.75rem' }} /> : null}
      {loads === null ? (
        failure ? null : <p style={{ margin: 0, padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>{DELIVERIES_READING}</p>
      ) : sections.length === 0 ? (
        <EmptyState main={emptyWords({ kind: 'waiting', who: 'a delivery' }).main} tail="A load shows here once it is ordered." />
      ) : (
        sections.map((s) => (
          <section key={s.key} style={section} aria-label={s.heading} data-testid={`deliveries-section-${s.kind}`}>
            <h3 style={heading}>
              {s.heading}
              <span style={count} aria-label={`${s.rows.length} ${s.rows.length === 1 ? 'load' : 'loads'}`}>
                {s.rows.length}
              </span>
            </h3>
            <ul style={list}>
              {s.rows.map((row, i) => (
                <li key={row.load.id} style={rowStyle(i === 0, row.standing === 'call')} data-testid="delivery-row" data-standing={row.standing}>
                  <div style={{ flex: '1 1 16rem', minWidth: 0 }}>
                    <div>
                      <b style={{ color: 'var(--text-strong)' }} data-testid="delivery-title">{row.load.title}</b>
                      {row.status ? (
                        <span className="deliveryStanding" style={chip(toneOf(row))} data-testid="delivery-status">
                          <ValueSentence text={row.status} />
                        </span>
                      ) : null}
                    </div>
                    {row.detail ? (
                      <div style={under}>
                        <ValueSentence text={row.detail} />
                      </div>
                    ) : null}
                    {row.load.orderInfo?.visibleId && (busy || failure) ? (
                      <div style={under} data-testid="delivery-order">
                        {busy ? 'Checking the linked order…' : 'Could not read the linked order'}
                      </div>
                    ) : row.load.orderInfo ? (
                      <div style={{ ...under, overflowWrap: 'anywhere' }} data-testid="delivery-order">
                        <span style={{ color: row.load.orderInfo.conflict ? 'var(--text-amber-700)' : 'var(--text-base)', fontWeight: 600 }}>
                          {row.load.orderInfo.label}
                        </span>
                        {!busy && !failure && row.load.inventoryNote ? <div>{row.load.inventoryNote}</div> : null}
                      </div>
                    ) : null}
                    {row.standing !== 'in' && row.load.expectedOn ? <div style={under}>Due {dayValue(row.load)}</div> : null}
                  </div>
                  {press(row)}
                  {here(row)}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {arriving ? (
        <DeliveryArrivalSheet
          jobId={arriving.jobId}
          loads={[arriving.load]}
          userId={authUser?.id ?? null}
          byName={profileName ?? authUser?.email?.split('@')[0] ?? 'someone'}
          io={arrivalIo}
          onChanged={() => void read()}
          onClose={() => setArriving(null)}
        />
      ) : null}
    </div>
  )
}
