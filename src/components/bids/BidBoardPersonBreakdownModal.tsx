import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { useBidPreview } from '../../contexts/BidPreviewModalContext'
import { useToastContext } from '../../contexts/ToastContext'
import { useIsMobile } from '../../hooks/useIsMobile'
import {
  buildPulsePersonBreakdown,
  type PulseBreakdownBid,
  type PulseBreakdownGroup,
  type PulseBreakdownGroupId,
  type PulseBreakdownRole,
} from '../../lib/bids/pulsePersonBreakdown'
import {
  PULSE_BREAKDOWN_ADDRESS_LINE,
  PULSE_BREAKDOWN_COPY_LINK,
  PULSE_BREAKDOWN_FOLLOWS,
  PULSE_BREAKDOWN_GROUPS_HEAD,
  PULSE_BREAKDOWN_GROUPS_HINT,
  PULSE_BREAKDOWN_LINK_COPIED,
  PULSE_BREAKDOWN_NUMBERS_HEAD,
  pulseBreakdownBidAge,
  pulseBreakdownBidSub,
  pulseBreakdownGroupCount,
  pulseBreakdownGroupLabel,
  pulseBreakdownHasRolePick,
  pulseBreakdownLinkByHand,
  pulseBreakdownLines,
  pulseBreakdownOpenGroup,
  pulseBreakdownRolePicks,
  pulseBreakdownTitle,
} from '../../lib/bids/pulseBreakdownWords'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import { Money } from '../Money'
import { BidBoardPersonBreakdownByGc } from './BidBoardPersonBreakdownByGc'
import { BidBoardPersonBreakdownBySize } from './BidBoardPersonBreakdownBySize'
import { BidBoardPersonBreakdownWeeks } from './BidBoardPersonBreakdownWeeks'
import { BidBoardWeeklySentCellModal } from './BidBoardWeeklySentCellModal'
import { ValueLine, ValueLines, ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

/**
 * A person's breakdown (punch list #509, PR 2): the window a People card's **Breakdown** press opens on the
 * Bid Board's Health section. The numbers of the card, each with the rule that produced it, then the bids
 * behind them in four groups, each bid a door to the Bid window. Beside those, the person's won rate against
 * the company's (PR 3). On a desk the two sit in two columns, and in one where the window is too narrow for two.
 *
 * It reads the board's own bids, so it follows the board's trade and filters, and every figure comes from
 * `buildPulsePersonBreakdown`. It sits under the Bid window, so a bid opened from a group closes back onto it.
 * On a phone it takes the whole screen.
 */

/** Under the Bid window (1000), level with the chip's list. */
const Z_INDEX = 900

const GROUP_CHIP: Record<PulseBreakdownGroupId, { mark: string; style: CSSProperties }> = {
  won: { mark: 'W', style: { background: 'var(--bg-green-100)', color: 'var(--text-green-600)', border: '1px solid var(--border-green)' } },
  lost: { mark: 'L', style: { background: 'var(--bg-red-100)', color: 'var(--text-red-700)', border: '1px solid var(--border)' } },
  waiting: { mark: '⏳', style: { background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)', border: '1px solid var(--border-amber-soft)' } },
  waitingOld: { mark: '⏳', style: { background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)', border: '1px solid var(--border-amber-soft)' } },
}

/** The narrowest a column may be. A window with no room for two of them draws one. */
const COLUMN_MIN_PX = 420

const headStyle: CSSProperties = { margin: '0 0 0.1rem', fontSize: '0.92rem', fontWeight: 600 }
const hintStyle: CSSProperties = { margin: '0 0 0.45rem', fontSize: '0.78rem', color: 'var(--text-muted)' }

export type BidBoardPersonBreakdownModalProps = {
  person: { userId: string; displayName: string }
  /** The board's bids: the list the People cards read. */
  bids: BidWithBuilder[]
  currentWeekStart: string
  windowWeeks: number
  onClose: () => void
  openBid?: (bid: BidWithBuilder) => void
}

function BidRow({ row, bid, gcLabel, tall, onOpen }: { row: PulseBreakdownBid; bid: BidWithBuilder | undefined; gcLabel: string | null; tall: boolean; onOpen?: (bid: BidWithBuilder) => void }) {
  const age = pulseBreakdownBidAge(row)
  const name = (bid?.project_name ?? '').trim() || 'Untitled bid'
  const body = (
    <>
      <span style={{ fontWeight: 600, fontSize: '0.86rem', color: bid && onOpen ? 'var(--text-link)' : 'var(--text-strong)', minWidth: 0 }}>{name}</span>
      <span style={{ fontWeight: 700, fontSize: '0.86rem', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
        <Money amount={row.usd} />
      </span>
      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', minWidth: 0 }}>{pulseBreakdownBidSub(row, gcLabel)}</span>
      <span
        style={{
          fontSize: '0.74rem',
          fontWeight: 600,
          textAlign: 'right',
          whiteSpace: 'nowrap',
          fontVariantNumeric: 'tabular-nums',
          color: row.lostShare >= 0.9 ? 'var(--text-red-700)' : row.lostShare > 0 ? 'var(--text-amber-800)' : 'var(--text-muted)',
        }}
      >
        {age ?? ''}
      </span>
    </>
  )
  const style: CSSProperties = {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto',
    gap: '0.1rem 0.75rem',
    alignItems: 'baseline',
    width: '100%',
    padding: tall ? '0.6rem 0.7rem' : '0.5rem 0.7rem',
    minHeight: tall ? 44 : undefined,
    border: 'none',
    borderTop: '1px solid var(--border)',
    background: 'transparent',
    color: 'var(--text-strong)',
    fontFamily: 'inherit',
    textAlign: 'left',
  }
  if (!bid || !onOpen) return <div data-breakdown-bid={row.bidId} style={style}>{body}</div>
  return (
    <button type="button" data-breakdown-bid={row.bidId} onClick={() => onOpen(bid)} style={{ ...style, cursor: 'pointer' }}>
      {body}
    </button>
  )
}

function Group({
  group,
  open,
  onToggle,
  bidsById,
  gcLabels,
  tall,
  openBid,
}: {
  group: PulseBreakdownGroup
  open: boolean
  onToggle: () => void
  bidsById: ReadonlyMap<string, BidWithBuilder>
  gcLabels: ReadonlyMap<string, string>
  tall: boolean
  openBid?: (bid: BidWithBuilder) => void
}) {
  const chip = GROUP_CHIP[group.id]
  const empty = group.count === 0
  return (
    <div data-breakdown-group={group.id} style={{ border: '1px solid var(--border)', borderRadius: 10, marginTop: '0.45rem', overflow: 'hidden' }}>
      <button
        type="button"
        disabled={empty}
        aria-expanded={empty ? undefined : open}
        onClick={onToggle}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.55rem',
          width: '100%',
          minHeight: 44,
          padding: '0.5rem 0.7rem',
          border: 'none',
          background: 'var(--bg-subtle)',
          color: 'var(--text-strong)',
          fontFamily: 'inherit',
          textAlign: 'left',
          cursor: empty ? 'default' : 'pointer',
          opacity: empty ? 0.55 : 1,
        }}
      >
        <span aria-hidden style={{ color: 'var(--text-muted)', fontSize: '0.75rem', width: '0.8rem' }}>{empty ? '' : open ? '▾' : '▸'}</span>
        <span aria-hidden style={{ fontSize: '0.68rem', fontWeight: 700, borderRadius: 999, padding: '0.08rem 0.45rem', ...chip.style }}>{chip.mark}</span>
        <b style={{ fontSize: '0.86rem' }}>{pulseBreakdownGroupLabel(group.id)}</b>
        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{pulseBreakdownGroupCount(group.count)}</span>
        <span style={{ marginLeft: 'auto', fontSize: '0.84rem', fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
          <Money amount={group.usd} />
        </span>
      </button>
      {open && !empty
        ? group.bids.map((row) => (
            <BidRow key={row.bidId} row={row} bid={bidsById.get(row.bidId)} gcLabel={gcLabels.get(row.gcKey) ?? null} tall={tall} onOpen={openBid} />
          ))
        : null}
    </div>
  )
}

export function BidBoardPersonBreakdownModal({ person, bids, currentWeekStart, windowWeeks, onClose, openBid }: BidBoardPersonBreakdownModalProps) {
  const titleId = useId()
  const isMobile = useIsMobile()
  // The Bids page hands in its own door. Anywhere else the Bid window's context opens the bid.
  const bidPreview = useBidPreview()
  const openTheBid = openBid ?? (bidPreview ? (b: BidWithBuilder) => bidPreview.openBidPreviewFromBid(b) : undefined)
  const [role, setRole] = useState<PulseBreakdownRole>('both')
  const todayYmd = useMemo(() => todayYmdInAppTz(), [])
  const breakdown = useMemo(
    () => buildPulsePersonBreakdown({ bids, userId: person.userId, role, todayYmd, currentWeekStart, windowWeeks }),
    [bids, person.userId, role, todayYmd, currentWeekStart, windowWeeks],
  )
  const bidsById = useMemo(() => new Map(bids.map((b) => [b.id, b])), [bids])
  const gcLabels = useMemo(() => new Map(breakdown.gcs.map((g) => [g.gcKey, g.label])), [breakdown.gcs])
  const lines = useMemo(() => pulseBreakdownLines(breakdown, person.displayName), [breakdown, person.displayName])

  // One group open at a time. Null until the person presses: the window then opens on the list to chase.
  const [pressedGroup, setPressedGroup] = useState<PulseBreakdownGroupId | 'none' | null>(null)
  const openGroup = pressedGroup === 'none' ? null : (pressedGroup ?? pulseBreakdownOpenGroup(breakdown.groups))

  // A list of bids over the window: a GC's or a week's. It closes by itself when a bid is opened from it.
  const [list, setList] = useState<{ label: string; bidIds: string[] } | null>(null)
  const listOpen = list != null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // With a list open, Escape closes the list and leaves the window.
      if (e.key === 'Escape' && !listOpen) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, listOpen])

  // The window's address is the page's, since opening it wrote `person` there.
  const { showToast } = useToastContext()
  const copyLink = async () => {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
      showToast(PULSE_BREAKDOWN_LINK_COPIED, 'success')
    } catch {
      // The browser refused the clipboard: show the link, to copy by hand.
      showToast(pulseBreakdownLinkByHand(url), 'info')
    }
  }

  const picks = pulseBreakdownHasRolePick(breakdown.roleCounts) ? pulseBreakdownRolePicks(breakdown.roleCounts) : []

  return (
    <>
      <div
        role="presentation"
        onClick={(e) => e.target === e.currentTarget && onClose()}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: Z_INDEX,
          background: 'rgba(0,0,0,0.45)',
          display: 'flex',
          alignItems: isMobile ? 'stretch' : 'center',
          justifyContent: 'center',
          padding: isMobile ? 'var(--app-top-chrome, 0px) 0 0' : 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem',
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          data-testid="person-breakdown"
          style={{
            background: 'var(--surface)',
            color: 'var(--text-strong)',
            border: isMobile ? 'none' : '1px solid var(--border)',
            borderRadius: isMobile ? 0 : 12,
            width: '100%',
            maxWidth: isMobile ? undefined : 1080,
            maxHeight: isMobile ? undefined : 'min(90vh, 100%)',
            overflow: 'auto',
            padding: isMobile ? '0.85rem 0.8rem calc(1rem + env(safe-area-inset-bottom, 0px))' : '1rem 1.15rem 1.1rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
            <div style={{ minWidth: 0 }}>
              <h3 id={titleId} style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
                {pulseBreakdownTitle(person.displayName)}
              </h3>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{PULSE_BREAKDOWN_FOLLOWS}</div>
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{
                flexShrink: 0,
                minHeight: isMobile ? 44 : undefined,
                border: '1px solid var(--border)',
                background: 'var(--bg-muted)',
                color: 'var(--text-strong)',
                borderRadius: 6,
                padding: '0.4rem 0.7rem',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '0.8125rem',
                fontWeight: 600,
              }}
            >
              Close
            </button>
          </div>

          {picks.length > 0 ? (
            <div role="group" aria-label="Which bids" style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', margin: '0.6rem 0 0.2rem' }}>
              {picks.map((p) => {
                const on = p.role === role
                return (
                  <button
                    key={p.role}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setRole(p.role)
                      setPressedGroup(null)
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      minHeight: isMobile ? 44 : undefined,
                      borderRadius: 999,
                      padding: '0.3rem 0.7rem',
                      border: on ? '1px solid #2563eb' : '1px solid var(--border)',
                      background: on ? '#2563eb' : 'var(--surface)',
                      color: on ? '#fff' : 'var(--text-700)',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                    }}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          ) : null}

          <div
            data-breakdown-columns
            style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(${COLUMN_MIN_PX}px, 100%), 1fr))`, gap: '1rem 1.4rem', alignItems: 'start', marginTop: '0.8rem' }}
          >
            <div style={{ minWidth: 0 }}>
              <section>
                <h4 style={headStyle}>{PULSE_BREAKDOWN_NUMBERS_HEAD}</h4>
                <div style={{ marginTop: '0.4rem', fontSize: '0.84rem' }}>
                  <ValueLines>
                    {lines.map((line) => (
                      <ValueLine key={line.key} label={line.label}>
                        <span data-breakdown-line={line.key} style={{ display: 'flex', gap: '0.2rem 0.75rem', alignItems: 'baseline', flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
                          <span style={{ flex: '0 0 auto', minWidth: isMobile ? undefined : '7.5rem', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                            <WorkedOutValue>{line.value}</WorkedOutValue>
                          </span>
                          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', lineHeight: 1.4, flex: isMobile ? '1 1 100%' : '1 1 auto', minWidth: 0 }}>
                            <ValueSentence text={line.why} />
                          </span>
                        </span>
                      </ValueLine>
                    ))}
                  </ValueLines>
                </div>
              </section>

              <section style={{ marginTop: '1rem' }}>
                <h4 style={headStyle}>{PULSE_BREAKDOWN_GROUPS_HEAD}</h4>
                <p style={hintStyle}>{PULSE_BREAKDOWN_GROUPS_HINT}</p>
                {breakdown.groups.map((g) => (
                  <Group
                    key={g.id}
                    group={g}
                    open={openGroup === g.id}
                    onToggle={() => setPressedGroup(openGroup === g.id ? 'none' : g.id)}
                    bidsById={bidsById}
                    gcLabels={gcLabels}
                    tall={isMobile}
                    openBid={openTheBid}
                  />
                ))}
              </section>
            </div>

            <div style={{ minWidth: 0 }}>
              <BidBoardPersonBreakdownBySize breakdown={breakdown} name={person.displayName} />
              <BidBoardPersonBreakdownByGc breakdown={breakdown} name={person.displayName} compact={isMobile} onList={setList} />
              <BidBoardPersonBreakdownWeeks breakdown={breakdown} windowWeeks={windowWeeks} compact={isMobile} onList={setList} />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.3rem 0.8rem', flexWrap: 'wrap', alignItems: 'center', marginTop: '1rem', paddingTop: '0.6rem', borderTop: '1px solid var(--border)', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            <span>{PULSE_BREAKDOWN_ADDRESS_LINE}</span>
            <button
              type="button"
              data-breakdown-copy-link
              onClick={() => void copyLink()}
              style={{ minHeight: isMobile ? 44 : undefined, padding: 0, border: 'none', background: 'transparent', color: 'var(--text-link)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit', fontWeight: 600 }}
            >
              {PULSE_BREAKDOWN_COPY_LINK}
            </button>
          </div>
        </div>
      </div>
      {/* After the window in the page, so it draws over it on the same layer. */}
      <BidBoardWeeklySentCellModal
        open={listOpen}
        onClose={() => setList(null)}
        estimatorDisplayName={person.displayName}
        weekLabel={list?.label ?? ''}
        bidIds={list?.bidIds ?? []}
        bids={bids}
        openBid={openTheBid}
      />
    </>
  )
}
