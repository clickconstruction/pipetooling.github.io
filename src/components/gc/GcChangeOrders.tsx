import { useEffect, useMemo, useRef, useState } from 'react'
import { Btn, Chip, input } from './gcUi'
import {
  CHANGE_ORDER_REASON_WORDS,
  changeOrderPct,
  changeOrderPrice,
  changeOrderScheduleWords,
  changeOrderWho,
  contractDaysAdded,
  daysWords,
  projectChangeOrders,
} from '../../lib/gc/ownerBilling'
import { changeOrderScheduleSentence } from '../../lib/gc/changeOrderSentence'
import {
  LET_IT_START_WORDS,
  REMIND_CUSTOMER_PRESS,
  canLetChangeOrderStart,
  canRemindOfChangeOrder,
  changeOrderHoldChoices,
  changeOrderHoldCount,
  changeOrderHoldLine,
  keepHoldsLabel,
  type HoldCountValue,
  type HoldLine,
  type HoldLineValue,
} from '../../lib/gc/changeOrderHolds'
import type { ChangeOrderDraft, ChangeRequestDraft } from '../../lib/gc/changeOrderRows'
import type { CompanyChangeReceipt } from '../../lib/gc/changesToTell'
import { partnerById } from '../../lib/gc/lookups'
import { openChangeRequests } from '../../lib/gc/portal'
import { substantialCompletionOn } from '../../lib/gc/schedule/schedule'
import { isTimeExtension, timeExtensionLines } from '../../lib/gc/timeExtension'
import { changeAskEmailKey } from '../../lib/gc/tradeEmail'
import type { ChangeOrder, ChangeOrderReason, GcProject, GcState, TradeChangeRequest } from '../../lib/gc/types'
import { money, shortDate, weekdayDate } from '../../lib/gc/words'
import { emailedTo, remindedWords } from '../../lib/gc/customerEmail'
import { EmptyState } from '../EmptyState'
import { GcCompaniesTold } from './GcCompaniesTold'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { VALUE_FIELD_WORDS, changeableValueName } from '../../lib/valuesInPlace'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

/**
 * GC mode, the real build, Owner Billing's O3-ui: change orders to the customer on real data, ported
 * from the prototype's `GcOwnerBillingChangeOrders.tsx` (branch spike/gc-mode). Draft one, send it,
 * record their answer, mark how much is done. The database's own functions check every step
 * (migration 20261008110000); the window only carries the press. Send's tick (O4b-2, off to start)
 * emails it to the customer to sign by reply; one sent without it shows the words to send from the
 * office's own email. A trade's ask for a change (the Portal's P4) is answered here (O3b, migration
 * 20261010014000): made a change order on its own trade and reason, or turned down with why, and the
 * company hears each step by email. Since punch list #507 a change order ticks the scope lines it holds
 * until the customer signs (migration 20261210062159): on the draft, and on its row while it is a draft
 * or sent. The rules are `changeOrderHolds.ts`'s.
 */

export interface ChangeOrderWrites {
  onDraft: (draft: ChangeOrderDraft) => void
  /** Send it for their signature; with `email`, email it to the customer too (O4b-2). */
  onSend: (changeOrderId: string, email: boolean) => void
  onAnswer: (changeOrderId: string, signed: boolean, on: string) => void
  onSetPct: (changeOrderId: string, pct: number) => void
  onDelete: (changeOrderId: string) => void
  /** Make a trade's ask a draft change order (O3b). */
  onDraftFromRequest: (requestId: string, draft: ChangeRequestDraft) => void
  /** Turn a trade's ask down with why, and email the company (O3b). */
  onTurnDown: (requestId: string, note: string) => void
  /** Email the company where its ask stands, when that email has not gone: sent to the customer, or the customer said no. */
  onTell: (requestId: string, stage: 'sent' | 'no') => void
  /** Price a draft in whole dollars: one drafted from a customer's message comes in at 0 (Messages cut 4b). */
  onPrice?: (changeOrderId: string, cost: number, price: number) => void
  /**
   * Keep the scope lines a draft or a sent change order holds (punch list #507): the lines given replace the ones it
   * held, and none clears them. The money team's. Unset: the row says what it holds with no press.
   */
  onSetHolds?: (changeOrderId: string, lineIds: string[]) => void
  /**
   * **Let it start** (punch list #507, PR 2): the work a draft or a sent change order holds may start before the
   * customer signs. The page asks why and keeps the reason. The money team's. Unset: no press.
   */
  onLetStart?: (changeOrderId: string) => void
  /**
   * **Remind the customer** of a sent change order (punch list #507, PR 2). The page shows who it goes to and asks
   * before it sends. Unset: no press.
   */
  onRemind?: (changeOrderId: string) => void
}

/** A change order started from a customer's message: its line back, and the thread and line it opens. */
export interface FromMessageLink {
  line: string
  contactId: string
  messageId: string
}

interface Props {
  state: GcState
  /** The project as the board maps it, its change orders laid over it. */
  project: GcProject
  today: string
  writes: ChangeOrderWrites
  /** The change order a write is working on, or 'new' for a draft. */
  busy?: string | null
  problem?: string | null
  /** Who each was emailed to and when, by id, read from its sent copies (O4b-2). */
  emailed?: Record<string, { to: string; on: string }[]>
  /** The trade companies told of a change and which have seen it (punch list #494, PR 5c). None: no line. */
  changeReceipts?: readonly CompanyChangeReceipt[]
  /** The day each email about a trade's ask went to its company, by its key `<request id>:<stage>` (O3b). */
  askEmailed?: Record<string, string>
  /** Each change order started from a customer's message, by id (Messages cut 4b). */
  fromMessages?: Readonly<Record<string, FromMessageLink>>
  /** Opens the customer's thread at the message a change order came from. */
  onOpenMessage?: (contactId: string, messageId: string) => void
  /**
   * Why the work the change orders hold did not load (punch list #507). The rows then say nothing of what they hold and
   * offer no press, since a press would write over ticks nobody read. Unset or null: it was read.
   */
  holdsProblem?: string | null
  /**
   * The job's schedule, read beside the window (punch list #507): the lines to tick say when each starts, soonest
   * first, and work already done is left out. It is laid for the held lines alone, so nothing else in the window reads
   * it. Unset or null: the lines read by name, in the scope's order.
   */
  schedule?: GcProject['schedule'] | null
  onClose: () => void
}

const PCT_STEPS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]

const NO_RECEIPTS: readonly CompanyChangeReceipt[] = []

export function GcChangeOrdersWindow({ state, project, today, writes, busy, problem, emailed = {}, changeReceipts = NO_RECEIPTS, askEmailed = {}, fromMessages = {}, onOpenMessage, holdsProblem = null, schedule = null, onClose }: Props) {
  const [adding, setAdding] = useState(false)
  // The job as the held lines read it: with its schedule, when the page read one.
  const holdProject = useMemo(() => (schedule ? { ...project, schedule } : project), [project, schedule])
  const all = projectChangeOrders(project)
  const signed = all.filter((co) => co.status === 'signed').reduce((s, co) => s + co.price, 0)
  const waiting = all.filter((co) => co.status === 'sent').length
  const days = contractDaysAdded(project)
  const finish = substantialCompletionOn(project)
  // A trade's asks for a change (the Portal's P4): the ones we have not answered.
  const asks = openChangeRequests(project)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'calc(0.75rem + var(--app-top-chrome, 0px)) 0.75rem 0.75rem' }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${project.name}: change orders`}
        onClick={(e) => e.stopPropagation()}
        style={{ background: 'var(--surface)', color: 'var(--text-base)', borderRadius: 10, width: 'min(860px, 100%)', maxHeight: 'min(94vh, 100%)', display: 'flex', flexDirection: 'column', overflow: 'hidden', border: '1px solid var(--border-strong)' }}
      >
        <div style={{ padding: '0.7rem 1rem', borderBottom: '1px solid var(--border)', display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{project.name} · change orders</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
              When the work changes, write it up and send it to {project.owner || 'the customer'} to sign. A signed one changes their price.
            </div>
          </div>
          <span style={{ flex: 1 }} />
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: 'none', background: 'transparent', fontSize: '1.3rem', lineHeight: 1, cursor: 'pointer', color: 'var(--text-muted)', padding: '0.2rem 0.4rem' }}>
            ×
          </button>
        </div>

        <div style={{ padding: '0.8rem 1rem', overflowY: 'auto', display: 'grid', gap: '0.6rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            {signed !== 0 && <Chip tone="green">{`${signed > 0 ? '+' : '−'}${money(Math.abs(signed))} signed`}</Chip>}
            {days > 0 && <Chip tone="amber">{finish ? `+${daysWords(days)}: substantial completion ${shortDate(finish.on)}` : `+${daysWords(days)} to the job`}</Chip>}
            {waiting > 0 && <Chip tone="amber">{`${waiting} waiting on ${project.owner || 'the customer'}`}</Chip>}
            {asks.length > 0 && <Chip tone="red">{`${asks.length} asked by the trades`}</Chip>}
            <span style={{ flex: 1 }} />
            {!adding && (
              <Btn kind="primary" onClick={() => setAdding(true)}>
                New change order
              </Btn>
            )}
          </div>

          {problem && (
            <div role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.875rem' }}>
              {problem}
            </div>
          )}

          {holdsProblem && (
            <div data-change-order-holds-problem role="status" style={{ color: 'var(--text-amber-800)', fontSize: '0.875rem' }}>
              {holdsProblem} The change orders below are whole. None shows the work it holds until this reads again.
            </div>
          )}

          {asks.length > 0 && (
            <div style={{ display: 'grid', gap: '0.45rem' }}>
              {asks.map((r) => (
                <ChangeRequestRow key={r.id} state={state} project={project} request={r} writes={writes} busy={busy === r.id} />
              ))}
            </div>
          )}

          {adding && (
            <NewChangeOrder
              state={state}
              project={project}
              holdProject={holdProject}
              busy={busy === 'new'}
              onSave={(draft) => {
                writes.onDraft(draft)
                setAdding(false)
              }}
              onCancel={() => setAdding(false)}
            />
          )}

          {all.length === 0 && !adding && <EmptyState compact {...emptyWordsWithPress(emptyWords({ kind: 'make', noun: 'change orders', control: 'New change order' }), { onPress: () => setAdding(true) })} />}
          <div style={{ display: 'grid', gap: '0.45rem' }}>
            {all.map((co) => (
              <ChangeOrderRow
                key={co.id}
                state={state}
                project={project}
                co={co}
                today={today}
                writes={writes}
                emailed={emailed[co.id] ?? []}
                changeReceipts={changeReceipts}
                askEmailed={askEmailed}
                busy={busy === co.id}
                holdsRead={holdsProblem === null}
                holdProject={holdProject}
                fromMessage={fromMessages[co.id]}
                {...(onOpenMessage ? { onOpenMessage } : {})}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * A trade's ask for a change, waiting on us (O3b, the prototype's `ChangeRequestRow`): make it a change order (its words,
 * its amount as our cost, its days; the price starts at the cost plus our fee) or turn it down with why.
 */
function ChangeRequestRow({ state, project, request: r, writes, busy }: { state: GcState; project: GcProject; request: TradeChangeRequest; writes: ChangeOrderWrites; busy: boolean }) {
  const [open, setOpen] = useState<'make' | 'down' | null>(null)
  const [description, setDescription] = useState(r.description)
  const [cost, setCost] = useState(String(r.amount))
  const [price, setPrice] = useState('')
  const [days, setDays] = useState(String(r.days))
  const [note, setNote] = useState('')
  const company = partnerById(state, r.partnerId)?.company ?? 'A trade'
  const trade = project.packages.find((k) => k.id === r.packageId)?.trade ?? ''
  const costNum = Math.round(Number(cost) || 0)
  const daysNum = Math.max(0, Math.round(Number(days) || 0))
  const suggested = changeOrderPrice(project, costNum)
  // The press sends the price it shows: the one typed, else the cost plus our fee.
  const priceNum = price.trim() === '' ? suggested : Math.round(Number(price) || 0)
  const ready = description.trim() !== '' && costNum !== 0 && !busy
  const label = { display: 'grid', gap: '0.2rem', fontSize: '0.8rem', color: 'var(--text-muted)', minWidth: 0 } as const

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.55rem 0.65rem', display: 'grid', gap: '0.3rem', fontSize: '0.875rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <Chip tone="red">asked by the trade</Chip>
        <strong>{company}</strong>
        <span style={{ color: 'var(--text-muted)' }}>
          {trade} · asked {shortDate(r.askedOn)}
        </span>
        <span style={{ flex: 1 }} />
        <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{money(r.amount)}</strong>
      </div>
      <div>{r.description}</div>
      <div style={{ color: 'var(--text-muted)' }}>
        {CHANGE_ORDER_REASON_WORDS[r.reason]} · {r.days > 0 ? `adds ${daysWords(r.days)} to the job` : 'no days added'}
        {r.file ? (
          <>
            {' · '}
            <a href={r.file} target="_blank" rel="noreferrer">
              the file it sent
            </a>
          </>
        ) : null}
      </div>
      {open === null && (
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Btn kind="primary" disabled={busy} onClick={() => setOpen('make')}>
            Make a change order
          </Btn>
          <Btn disabled={busy} onClick={() => setOpen('down')}>
            Turn down
          </Btn>
        </div>
      )}
      {open === 'make' && (
        <div style={{ display: 'grid', gap: '0.5rem', borderTop: '1px solid var(--border)', paddingTop: '0.5rem' }}>
          <label style={label}>
            Description of change
            <input style={{ ...input, width: '100%', minWidth: 0 }} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label style={label}>
              What it costs us
              <input style={{ ...input, width: '8rem' }} type="number" value={cost} onChange={(e) => setCost(e.target.value)} />
            </label>
            <label style={label}>
              What it adds to their price
              <input
                style={{ ...input, width: '8rem' }}
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder={costNum === 0 ? '' : String(Math.abs(suggested))}
              />
            </label>
            <label style={label}>
              Days it adds to the job
              <input style={{ ...input, width: '6rem' }} type="number" min={0} value={days} onChange={(e) => setDays(e.target.value)} />
            </label>
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
            Their ask is our cost. The price starts at the cost plus our {project.feePct}% fee. {company} only ever sees the cost.
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Btn
              kind="primary"
              disabled={!ready}
              onClick={() => {
                writes.onDraftFromRequest(r.id, { description: description.trim(), cost: costNum, price: priceNum, days: daysNum })
                setOpen(null)
              }}
            >
              Save the draft
            </Btn>
            <Btn kind="quiet" onClick={() => setOpen(null)}>
              Cancel
            </Btn>
          </div>
        </div>
      )}
      {open === 'down' && (
        <div style={{ display: 'grid', gap: '0.35rem', borderTop: '1px solid var(--border)', paddingTop: '0.5rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <label style={{ ...label, flex: '1 1 16rem' }}>
              Why, for {company}
              <input style={{ ...input, width: '100%', minWidth: 0 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="It is in your scope, sheet S-201." />
            </label>
            <Btn
              kind="primary"
              disabled={note.trim() === '' || busy}
              onClick={() => {
                writes.onTurnDown(r.id, note.trim())
                setOpen(null)
              }}
            >
              Turn it down
            </Btn>
            <Btn kind="quiet" onClick={() => setOpen(null)}>
              Cancel
            </Btn>
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{company} gets an email with why.</div>
        </div>
      )}
    </div>
  )
}

/** What the office sends the customer from its own email when Send's tick was off: the change, its price and its days. */
function sendWords(project: GcProject, co: ChangeOrder): string {
  const price = isTimeExtension(co) ? 'No change to the price.' : `${co.price < 0 ? 'It takes' : 'It adds'} ${money(Math.abs(co.price))} ${co.price < 0 ? 'off' : 'to'} the price.`
  return `Change order ${co.number} for ${project.name}: ${co.description.trim().replace(/[.\s]+$/, '')}. ${price} ${changeOrderScheduleSentence(co)} Please sign it and send it back.`
}

function ChangeOrderRow({
  state,
  project,
  co,
  today,
  writes,
  emailed,
  changeReceipts,
  askEmailed,
  busy,
  holdsRead,
  holdProject,
  fromMessage,
  onOpenMessage,
}: {
  state: GcState
  project: GcProject
  co: ChangeOrder
  today: string
  writes: ChangeOrderWrites
  emailed: { to: string; on: string }[]
  changeReceipts: readonly CompanyChangeReceipt[]
  askEmailed: Record<string, string>
  busy: boolean
  /** The work the change orders hold was read. False: the row says nothing of it. */
  holdsRead: boolean
  /** The job with its schedule, for the held lines' names and starts. */
  holdProject: GcProject
  fromMessage?: FromMessageLink | undefined
  onOpenMessage?: (contactId: string, messageId: string) => void
}) {
  const [answerOn, setAnswerOn] = useState(today)
  // The money team's price on a draft (Messages cut 4b): open under the row, with what it costs us and adds to their price.
  const [pricing, setPricing] = useState<{ cost: string; price: string } | null>(null)
  const priceCost = Math.round(Number(pricing?.cost))
  const pricePrice = Math.round(Number(pricing?.price))
  const priceReady = pricing !== null && pricing.cost.trim() !== '' && pricing.price.trim() !== '' && Number.isFinite(priceCost) && Number.isFinite(pricePrice) && priceCost !== 0
  // Off to start, as Bill the customer's: Send emails no one until it is ticked (O4b-2).
  const [emailIt, setEmailIt] = useState(false)
  const emailedLine = emailedTo(emailed)
  // Every email after the first is a reminder (punch list #507, PR 2).
  const remindedLine = co.status === 'sent' ? remindedWords(emailed) : null
  const credit = co.price < 0
  // A time extension (G-141): days only, already on the chart. No price, no work, so no % done.
  const timeOnly = isTimeExtension(co)
  const pct = changeOrderPct(project, co)
  // Made of a trade's ask (O3b): who asked, and what the company has heard of it since.
  const asked = (project.changeRequests ?? []).find((r) => r.changeOrderId === co.id)
  const askedBy = asked ? (partnerById(state, asked.partnerId)?.company ?? 'the trade') : ''
  const tellStage = co.status === 'sent' ? 'sent' : co.status === 'declined' ? 'no' : null
  const toldOn = asked && tellStage ? askEmailed[changeAskEmailKey(asked.id, tellStage)] : undefined
  return (
    <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.45rem', display: 'grid', gap: '0.25rem', fontSize: '0.875rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <strong>Change order {co.number}</strong>
        <span style={{ minWidth: 0 }}>{co.description}</span>
        <span style={{ flex: 1 }} />
        {timeOnly ? (
          <span style={{ color: 'var(--text-muted)' }}>no change to the price</span>
        ) : (
          <strong style={{ fontVariantNumeric: 'tabular-nums' }}>{`${credit ? '−' : '+'}${money(Math.abs(co.price))}`}</strong>
        )}
      </div>
      {timeOnly ? (
        <>
          <div style={{ color: 'var(--text-muted)' }}>
            {CHANGE_ORDER_REASON_WORDS[co.reason]} · adds {daysWords(co.days ?? 0)} to the contract · its days are on the chart already
          </div>
          {timeExtensionLines(state, project, co).map((w) => (
            <div key={w}>{w}</div>
          ))}
        </>
      ) : (
        <div style={{ color: 'var(--text-muted)' }}>
          {CHANGE_ORDER_REASON_WORDS[co.reason]} · {changeOrderWho(state, project, co)} · {changeOrderScheduleWords(co)} ·{' '}
          {co.cost < 0 ? `saves us ${money(-co.cost)}` : `costs us ${money(co.cost)}`}
        </div>
      )}
      {asked && (
        <div style={{ color: 'var(--text-muted)' }}>
          Asked for by {askedBy} on {shortDate(asked.askedOn)}: {money(asked.amount)}.
        </div>
      )}
      {fromMessage && (
        <div data-from-message={fromMessage.messageId} style={{ color: 'var(--text-muted)' }}>
          {onOpenMessage ? (
            <button
              type="button"
              title="Opens their thread at the message this change order was started from."
              onClick={() => onOpenMessage(fromMessage.contactId, fromMessage.messageId)}
              style={{ border: 'none', background: 'transparent', color: 'var(--text-blue-700)', cursor: 'pointer', padding: 0, font: 'inherit' }}
            >
              {fromMessage.line}
            </button>
          ) : (
            fromMessage.line
          )}
        </div>
      )}
      {holdsRead && <ChangeOrderHoldsLine state={state} project={holdProject} co={co} busy={busy} {...(writes.onSetHolds ? { onSetHolds: writes.onSetHolds } : {})} />}
      {holdsRead && <ChangeOrderHoldCountLine state={state} project={holdProject} co={co} />}
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
        {co.status === 'draft' && (
          <>
            <Chip tone="grey">draft</Chip>
            <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <input type="checkbox" checked={emailIt} onChange={(e) => setEmailIt(e.target.checked)} />
              Email it to the customer now
            </label>
            {writes.onPrice && (
              <Btn disabled={busy} onClick={() => setPricing(pricing ? null : { cost: co.cost ? String(co.cost) : '', price: co.price ? String(co.price) : '' })}>
                {co.price === 0 && co.cost === 0 ? 'Price it' : 'Change the price'}
              </Btn>
            )}
            <Btn kind="primary" disabled={busy} onClick={() => writes.onSend(co.id, emailIt)}>
              Send for signature
            </Btn>
            <Btn kind="quiet" disabled={busy} onClick={() => writes.onDelete(co.id)}>
              Delete the draft
            </Btn>
            {asked && <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{`Deleting it puts ${askedBy}’s ask back on the list.`}</span>}
          </>
        )}
        {co.status === 'sent' && (
          <>
            <Chip tone="amber">{`waiting on them since ${shortDate(co.sentOn)}`}</Chip>
            <input aria-label={`The day they answered change order ${co.number}`} type="date" value={answerOn} max={today} onChange={(e) => setAnswerOn(e.target.value)} style={input} />
            <Btn kind="primary" disabled={busy || answerOn === ''} onClick={() => writes.onAnswer(co.id, true, answerOn)}>
              They signed
            </Btn>
            <Btn kind="quiet" disabled={busy || answerOn === ''} onClick={() => writes.onAnswer(co.id, false, answerOn)}>
              They declined
            </Btn>
          </>
        )}
        {canRemindOfChangeOrder(co) && writes.onRemind && (
          <Btn kind="quiet" disabled={busy} onClick={() => writes.onRemind?.(co.id)}>
            {REMIND_CUSTOMER_PRESS}
          </Btn>
        )}
        {holdsRead && canLetChangeOrderStart(co) && writes.onLetStart && (
          <Btn kind="quiet" disabled={busy} onClick={() => writes.onLetStart?.(co.id)}>
            {LET_IT_START_WORDS.press}
          </Btn>
        )}
        {co.status === 'declined' && <Chip tone="red">{`declined ${shortDate(co.answeredOn)}${co.answeredInPortal ? ' in their portal' : ''}`}</Chip>}
        {co.status === 'declined' && co.declinedNote && <span>{`Their reason: ${co.declinedNote}`}</span>}
        {co.status === 'signed' && <Chip tone="green">{`signed ${shortDate(co.answeredOn)}${co.answeredInPortal ? ' in their portal' : ''}`}</Chip>}
        {co.status === 'signed' && !timeOnly && pct.fromTrade && (
          <span>{`${changeOrderWho(state, project, co).replace(/ on .*$/, '')} reported ${pct.pct}% done in their portal. Its line on the bill follows their report.`}</span>
        )}
        {co.status === 'signed' && !timeOnly && !pct.fromTrade && (
          <>
            <select
              aria-label={`How much of change order ${co.number} is done`}
              value={co.pctDone}
              disabled={busy}
              onChange={(e) => writes.onSetPct(co.id, Number(e.target.value))}
              style={input}
            >
              {(PCT_STEPS.includes(co.pctDone) ? PCT_STEPS : [...PCT_STEPS, co.pctDone].sort((a, b) => a - b)).map((n) => (
                <option key={n} value={n}>
                  {n}% done
                </option>
              ))}
            </select>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Its line on the bill follows this.</span>
          </>
        )}
      </div>
      {co.status === 'draft' && pricing && writes.onPrice && (
        <div data-price-change-order={co.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label style={{ display: 'grid', gap: '0.15rem' }}>
            What it costs us
            <input type="number" inputMode="numeric" value={pricing.cost} onChange={(e) => setPricing({ ...pricing, cost: e.target.value })} style={{ ...input, width: '8rem' }} />
          </label>
          <label style={{ display: 'grid', gap: '0.15rem' }}>
            What it adds to their price
            <input type="number" inputMode="numeric" value={pricing.price} onChange={(e) => setPricing({ ...pricing, price: e.target.value })} style={{ ...input, width: '8rem' }} />
          </label>
          <Btn
            kind="primary"
            disabled={busy || !priceReady}
            onClick={() => {
              writes.onPrice?.(co.id, priceCost, pricePrice)
              setPricing(null)
            }}
          >
            Save the price
          </Btn>
          <Btn kind="quiet" disabled={busy} onClick={() => setPricing(null)}>
            Cancel
          </Btn>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Whole dollars. A credit is a cost below zero.</span>
        </div>
      )}
      {emailedLine && <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{emailedLine}</div>}
      {remindedLine && (
        <div data-change-order-reminded={co.id} style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          {remindedLine}
        </div>
      )}
      <GcCompaniesTold state={state} project={project} kind="change_order_signed" changeId={co.id} receipts={changeReceipts} />
      {asked && tellStage && toldOn && (
        <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          {tellStage === 'sent' ? `Told ${askedBy} ${shortDate(toldOn)}.` : `Told ${askedBy} the customer said no.`}
        </div>
      )}
      {asked && tellStage && !toldOn && (
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.85rem' }}>
          <span style={{ color: 'var(--text-muted)' }}>
            {tellStage === 'sent' ? `${askedBy} has not heard it went to ${project.owner || 'the customer'}.` : `${askedBy} has not heard the customer said no.`}
          </span>
          <Btn disabled={busy} onClick={() => writes.onTell(asked.id, tellStage)}>
            {`Tell ${askedBy}`}
          </Btn>
        </div>
      )}
      {co.status === 'sent' && !emailedLine && (
        <div style={{ background: 'var(--surface)', border: '1px dashed var(--border)', borderRadius: 6, padding: '0.45rem 0.6rem' }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>It went without an email. Send these words from your own email.</div>
          <div style={{ userSelect: 'all' }}>{sendWords(project, co)}</div>
        </div>
      )}
    </div>
  )
}

/**
 * The scope lines to tick (punch list #507), as the RFI form offers them: each line's name, with its start once it is
 * on the schedule. The draft form and a row's line both draw it.
 */
function HoldTicks({ legend, choices, ticked, disabled, onChange }: { legend: string; choices: HoldLine[]; ticked: string[]; disabled?: boolean; onChange: (lineIds: string[]) => void }) {
  return (
    <fieldset data-change-order-holds style={{ border: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.25rem', fontSize: '0.85rem', minWidth: 0, color: 'var(--text-base)' }}>
      <legend style={{ padding: 0, marginBottom: '0.2rem' }}>
        <strong>{legend}</strong>
      </legend>
      {choices.length === 0 && <EmptyState compact main="Nothing left on this job to hold." />}
      {choices.map((l) => (
        <label key={l.lineId} style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="checkbox" checked={ticked.includes(l.lineId)} disabled={disabled} onChange={(e) => onChange(e.target.checked ? [...ticked, l.lineId] : ticked.filter((x) => x !== l.lineId))} />
          {l.name}
          {l.start && <Chip tone="grey">starts {weekdayDate(l.start)}</Chip>}
        </label>
      ))}
    </fieldset>
  )
}

/**
 * What a change order's row says of the work it holds (punch list #507), values in place: the held lines are the
 * value. On a draft or a sent one the money team presses the value and it turns into its ticks right there, with a
 * press that says what it will hold and Cancel. Escape cancels. A signed, a declined or a let start one reads what it
 * held, with no press.
 */
function ChangeOrderHoldsLine({ state, project, co, busy, onSetHolds }: { state: GcState; project: GcProject; co: ChangeOrder; busy: boolean; onSetHolds?: (changeOrderId: string, lineIds: string[]) => void }) {
  const line = changeOrderHoldLine(state, project, co)
  // The ticks while the value is open. Null: closed.
  const [ticks, setTicks] = useState<string[] | null>(null)
  // The ticks take the focus when they open (finding 1090): the press that opened them is gone from the page, so the
  // focus fell to the body and the next Escape closed the whole window. The first tick takes it, or the field itself
  // when the job has no line left to tick.
  const fieldRef = useRef<HTMLDivElement>(null)
  // And the focus goes back onto the underlined line when the ticks close, by Escape, Cancel or the keep press (the
  // walker, 2026-12-10: it fell to the page). The line itself takes it while the value is busy and cannot.
  const lineRef = useRef<HTMLDivElement>(null)
  const wasOpen = useRef(false)
  const ticksOpen = ticks !== null
  useEffect(() => {
    if (ticksOpen) {
      wasOpen.current = true
      const field = fieldRef.current
      if (!field || field.contains(document.activeElement)) return
      ;(field.querySelector<HTMLInputElement>('input:not(:disabled)') ?? field).focus()
      return
    }
    if (!wasOpen.current) return
    wasOpen.current = false
    const shown = lineRef.current
    if (!shown) return
    ;(shown.querySelector<HTMLButtonElement>('button[data-value="changeable"]:not(:disabled)') ?? shown).focus()
  }, [ticksOpen])
  if (!line) return null
  const canChange = line.open && Boolean(onSetHolds)
  if (ticks !== null && canChange) {
    const same = ticks.length === line.ticked.length && ticks.every((id) => line.ticked.includes(id))
    return (
      <div
        ref={fieldRef}
        tabIndex={-1}
        data-change-order-holds-field={co.id}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          // The window keeps its own Escape for the next press: it checks `defaultPrevented`.
          e.preventDefault()
          e.stopPropagation()
          setTicks(null)
        }}
        style={{ display: 'grid', gap: '0.4rem', border: '1px solid var(--border)', borderRadius: 6, padding: '0.45rem 0.6rem' }}
      >
        <HoldTicks legend={`The work change order ${co.number} holds until the customer signs`} choices={changeOrderHoldChoices(state, project, line.ticked)} ticked={ticks} disabled={busy} onChange={setTicks} />
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="vipKeep"
            disabled={busy}
            onClick={() => {
              // The same ticks keep nothing, as a value kept unchanged does.
              if (!same) onSetHolds?.(co.id, ticks)
              setTicks(null)
            }}
          >
            {keepHoldsLabel(ticks.length)}
          </button>
          <button type="button" className="vipCancel" disabled={busy} onClick={() => setTicks(null)}>
            {VALUE_FIELD_WORDS.cancel}
          </button>
        </div>
      </div>
    )
  }
  return (
    <div ref={lineRef} tabIndex={-1} data-change-order-holds-line={co.id} style={{ color: 'var(--text-muted)', outline: 'none' }}>
      <ValueSentence<HoldLineValue>
        text={line.words}
        values={{
          held: (text) =>
            canChange ? (
              <button
                type="button"
                className="vipChange"
                data-value="changeable"
                aria-label={changeableValueName(`the work change order ${co.number} holds`, text)}
                title="Press to change the work it holds"
                disabled={busy}
                onClick={() => setTicks(line.ticked)}
                style={{ whiteSpace: 'normal', textAlign: 'left' }}
              >
                {text}
              </button>
            ) : (
              <WorkedOutValue>{text}</WorkedOutValue>
            ),
        }}
      />
    </div>
  )
}

/**
 * The days left before a change order's hold stops a crew (punch list #507, PR 2), values in place: the count is a
 * value the app works out. Red once it is three days or fewer away, as the Schedule counts it late.
 */
function ChangeOrderHoldCountLine({ state, project, co }: { state: GcState; project: GcProject; co: ChangeOrder }) {
  const count = changeOrderHoldCount(state, project, co)
  if (!count) return null
  return (
    <div data-change-order-hold-count={co.id} data-late={count.late ? 'true' : 'false'} style={{ color: count.late ? 'var(--text-red-700)' : 'var(--text-muted)' }}>
      <ValueSentence<HoldCountValue> text={count.words} values={{ count: (text) => <WorkedOutValue>{text}</WorkedOutValue> }} />
    </div>
  )
}

function NewChangeOrder({ state, project, holdProject, busy, onSave, onCancel }: { state: GcState; project: GcProject; holdProject: GcProject; busy: boolean; onSave: (draft: ChangeOrderDraft) => void; onCancel: () => void }) {
  const [description, setDescription] = useState('')
  // The scope lines it holds until the customer signs (punch list #507). None: a credit, or a change on paper.
  const [holds, setHolds] = useState<string[]>([])
  const [reason, setReason] = useState<ChangeOrderReason>('owner')
  const [days, setDays] = useState('')
  const [packageId, setPackageId] = useState<string>(project.packages[0]?.id ?? '')
  const [credit, setCredit] = useState(false)
  const [cost, setCost] = useState('')
  const [price, setPrice] = useState('')
  const costNum = Math.abs(Number(cost) || 0) * (credit ? -1 : 1)
  const suggested = changeOrderPrice(project, costNum)
  const priceNum = price.trim() === '' ? suggested : Math.abs(Number(price) || 0) * (credit ? -1 : 1)
  const ready = description.trim() !== '' && costNum !== 0 && !busy
  const daysNum = Math.max(0, Math.round(Number(days) || 0))
  const label = { display: 'grid', gap: '0.2rem', fontSize: '0.85rem', color: 'var(--text-muted)', minWidth: 0 } as const

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '0.7rem', display: 'grid', gap: '0.6rem' }}>
      <label style={label}>
        Description of change
        <input style={{ ...input, width: '100%', minWidth: 0 }} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is changing, with the sheet if there is one" />
      </label>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <label style={label}>
          Reason
          <select style={input} value={reason} onChange={(e) => setReason(e.target.value as ChangeOrderReason)}>
            {(Object.keys(CHANGE_ORDER_REASON_WORDS) as ChangeOrderReason[]).map((r) => (
              <option key={r} value={r}>
                {CHANGE_ORDER_REASON_WORDS[r]}
              </option>
            ))}
          </select>
        </label>
        <label style={label}>
          Whose work
          <select style={input} value={packageId} onChange={(e) => setPackageId(e.target.value)}>
            {project.packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.trade}
              </option>
            ))}
            <option value="">Our own work</option>
          </select>
        </label>
        <label style={label}>
          Days it adds to the job
          <input style={{ ...input, width: '6rem' }} type="number" min={0} value={days} onChange={(e) => setDays(e.target.value)} placeholder="0" />
        </label>
      </div>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
          <Btn kind={credit ? 'plain' : 'primary'} onClick={() => setCredit(false)}>
            Added work
          </Btn>
          <Btn kind={credit ? 'primary' : 'plain'} onClick={() => setCredit(true)}>
            Credit, work coming out
          </Btn>
        </div>
        <label style={label}>
          What it costs us
          <input style={{ ...input, width: '8rem' }} type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} />
        </label>
        <label style={label}>
          {credit ? 'What comes off their price' : 'What it adds to their price'}
          <input style={{ ...input, width: '8rem' }} type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} placeholder={costNum === 0 ? '' : String(Math.abs(suggested))} />
        </label>
      </div>
      <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>The price starts at the cost plus our {project.feePct}% fee. Type over it to change it.</div>
      <HoldTicks legend="Work it holds" choices={changeOrderHoldChoices(state, holdProject)} ticked={holds} onChange={setHolds} />
      <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
        The schedule holds each line you tick until the customer signs. Tick none for a credit or a change on paper. You can change the ticks until it is signed.
      </div>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <Btn
          kind="primary"
          disabled={!ready}
          onClick={() => onSave({ description: description.trim(), reason, schedule: '', packageId: packageId === '' ? null : packageId, cost: costNum, price: priceNum, days: daysNum, holds })}
        >
          Save the draft
        </Btn>
        <Btn kind="quiet" onClick={onCancel}>
          Cancel
        </Btn>
      </div>
    </div>
  )
}
