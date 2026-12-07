import { useEffect, useRef, useState, type ReactNode } from 'react'
import { groupNeedsYouItems, needsYouFoldSummary, needsYouHeaderWords, needsYouWalkItems, type NeedsYouActor } from '../../lib/needsYouActor'
import type { UserRole } from '../../hooks/useAuth'
import {
  needsYouClickTarget,
  readStoredNeedsYouMode,
  writeNeedsYouMode,
  type NeedsYouItem,
  type NeedsYouMode,
} from '../../lib/dashboardNeedsYou'
import { recordNavClick } from '../../lib/navClickTelemetry'
import { useIsMobile } from '../../hooks/useIsMobile'
import { useNewPhoneLayout } from '../../hooks/useNewPhoneLayout'
import { needsYouInitialMode, needsYouTrailChips, pushNeedsYouHandled, type NeedsYouHandled } from '../../lib/dashboard/phoneOffice'
import { needsYouDashName, needsYouDeckEnter, needsYouDeckIndex, needsYouDeckSkip, needsYouDeckStep, needsYouDeckUpNext, type NeedsYouDeckView } from '../../lib/dashboard/needsYouDeck'
import { NEEDS_YOU_ACTION_BG, NEEDS_YOU_ACTION_FG, NEEDS_YOU_RAIL, NEEDS_YOU_WALK_TINT } from '../../lib/dashboard/needsYouPalette'
import { NEEDS_YOU_PRESS_MIN_HEIGHT, NEEDS_YOU_PRESS_TOUCH_PAD_PX, needsYouPhoneFigure } from '../../lib/dashboard/needsYouRow'
import { FILL_IN_ACTION_LABEL, fillInKindOfItem, fillInOtherLinesHeading, type FillInKind } from '../../lib/needsYou/fillIn'
import { EmptyState } from '../EmptyState'
import { NEEDS_YOU_EMPTY } from '../../lib/dashboard/dashboardEmptyWords'
import LienLeaderSignCardView from './LienLeaderSignCardView'
import { NeedsYouRowWords } from './NeedsYouRowWords'
import { DashboardCardHead, DashboardCardTitle } from './DashboardCardTitle'
import { NeedsYouSwipeDeck, type NeedsYouDeckEnter } from './NeedsYouSwipeDeck'

/**
 * The dashboard "Needs you" card (v2.2339, CX-audit Phase 3 — owner-approved
 * mockup): the hook-driven attention banners consolidated into one card with
 * two views — Cards (severity-railed rows, one action each) and Walk the list
 * (one item at a time with Skip, call-mode style). The Cards/Walk toggle sits
 * bottom-right and remembers per user per device. Renders nothing when the
 * list is empty, exactly like the banners it replaces.
 *
 * On a phone (v2.3881, punch list #30 PR 4a) Walk is the deck: an office role
 * with no saved choice opens on it, a skipped item goes to the back of the
 * round, and a *handled this visit* trail under the card lists what was acted
 * on or skipped since the card mounted — a tap brings that card back.
 * A swipe looks through the cards and writes nothing (`NeedsYouSwipeDeck`, `needsYouDeck.ts`): left
 * is the next card and right the one before, the dashes and the count follow the card in view, a
 * dash can be pressed, and at a desk two chevrons and the arrow keys make the same move.
 * Under the new phone layout (`useNewPhoneLayout`) every role with no saved choice opens on it.
 *
 * On Quickfill the Fill them in deck is the station's body since v2.5907 (punch list #178, D's
 * PR 1): the host passes `fillIn.opensFirst` from `needsYouStationOpening`, the card opens on the
 * deck, draws the viewer's lines the deck cannot fill under it with the folds, and keeps Cards
 * and Walk the list behind their chips. The deck closes by itself only when its first read ends
 * with nothing to fill; a viewer who pressed anything keeps what they chose for the visit.
 */

const RAIL = NEEDS_YOU_RAIL
const ACTION_BG = NEEDS_YOU_ACTION_BG
const ACTION_FG = NEEDS_YOU_ACTION_FG
const WALK_TINT = NEEDS_YOU_WALK_TINT

export function DashboardNeedsYouCard({
  userId,
  role,
  items,
  onAction,
  onSecondary,
  fillIn,
}: {
  userId: string | undefined
  role: UserRole | null
  items: NeedsYouItem[]
  /** Parent owns what each item's action does (navigate / open modal). */
  onAction: (item: NeedsYouItem) => void
  /** Dispatch for an item's secondary links (v2.2491) — keyed by item.secondary[].key. */
  onSecondary?: (item: NeedsYouItem, key: string) => void
  /**
   * Fill them in (v2.5774, punch list #146): the third view, when the host has rows the deck can
   * fill. A line whose rows the deck handles gets **Fill them in** for its button and opens the
   * deck on its kind; the chip beside Cards and Walk the list opens it on the first row. A visit's
   * state, never a stored preference: the deck ends on Cards.
   * `opensFirst` (v2.5907, punch list #178): the deck is the station's body, so the card opens on it
   * and draws the other lines under it.
   */
  fillIn?: { rowCount: number; opensFirst?: boolean; render: (opts: { startKind: FillInKind | null; onExit: () => void }) => ReactNode }
}) {
  const isPhone = useIsMobile()
  // The new phone layout: with no saved choice the card opens on Walk the list for every role, Cards one chip away.
  const newPhoneLayout = useNewPhoneLayout().on
  const [mode, setMode] = useState<NeedsYouMode>(() => needsYouInitialMode({ stored: readStoredNeedsYouMode(userId), isPhone, role, newPhoneLayout }))
  // The round (v2.3881): skipped keys in the order they were skipped, the card brought into view (by a swipe, a dash, a chevron or the trail), and the trail itself — this visit only.
  const [skippedKeys, setSkippedKeys] = useState<string[]>([])
  const [view, setView] = useState<NeedsYouDeckView | null>(null)
  // How the card in view arrived, for the deck to draw once.
  const [enter, setEnter] = useState<NeedsYouDeckEnter | null>(null)
  const [handled, setHandled] = useState<NeedsYouHandled[]>([])
  const opensFirst = fillIn?.opensFirst ?? false
  const fillRowCount = fillIn?.rowCount ?? 0
  const [fill, setFill] = useState<{ startKind: FillInKind | null; auto?: boolean } | null>(() => (opensFirst ? { startKind: null, auto: true } : null))
  // The deck as the body (v2.5907): opened by the host's rule until the viewer presses anything this visit; closed by
  // the rule only when the first read ends with no rows, never once rows were there, so the deck's end card stays.
  const touched = useRef(false)
  const hadRows = useRef(fillRowCount > 0)
  // Whose line it is (v2.5843, punch list #176, change 3): the viewer's lines, then a fold per other actor, opened this visit only.
  const [openFolds, setOpenFolds] = useState<ReadonlySet<NeedsYouActor>>(() => new Set())
  const groups = groupNeedsYouItems(items, role)
  const walkItems = needsYouWalkItems(groups)
  const headerWords = needsYouHeaderWords(groups)
  const fillOn = fillIn != null && fillIn.rowCount > 0
  const fillKindOf = (item: NeedsYouItem): FillInKind | null => (fillOn ? fillInKindOfItem(item.key) : null)
  const actionLabelOf = (item: NeedsYouItem): string => (fillKindOf(item) ? FILL_IN_ACTION_LABEL : item.actionLabel)
  /** The viewer's lines the deck cannot fill, drawn under it when the deck is the body (v2.5907). */
  const otherYours = groups.yours.filter((it) => fillKindOf(it) === null)

  // Re-read the stored preference once the user id arrives (auth loads async).
  useEffect(() => {
    setMode(needsYouInitialMode({ stored: readStoredNeedsYouMode(userId), isPhone, role, newPhoneLayout }))
  }, [userId, isPhone, role, newPhoneLayout])

  useEffect(() => {
    if (fillRowCount > 0) hadRows.current = true
    if (opensFirst && fill === null && !touched.current) setFill({ startKind: null, auto: true })
    else if (!opensFirst && fill?.auto && !hadRows.current) setFill(null)
  }, [opensFirst, fillRowCount, fill])

  if (items.length === 0) return null

  const pickMode = (next: NeedsYouMode) => {
    touched.current = true
    setFill(null)
    setMode(next)
    writeNeedsYouMode(userId, next)
    recordNavClick(userId, role, 'needs-you', `#mode-${next}`)
  }

  const act = (item: NeedsYouItem) => {
    touched.current = true
    const kind = fillKindOf(item)
    if (kind) {
      // The deck, opened on this line's rows (v2.5774).
      recordNavClick(userId, role, 'needs-you', `#fill-${item.key}`)
      setFill({ startKind: kind })
      return
    }
    recordNavClick(userId, role, 'needs-you', needsYouClickTarget(item))
    setHandled((t) => pushNeedsYouHandled(t, item, 'acted'))
    onAction(item)
  }

  // A press on the leader's lien card (v2.7435): the line's own door, opened at the notice the press names.
  const openLienNotice = (item: NeedsYouItem, href: string, press: 'sign' | 'row' | 'more') => {
    touched.current = true
    recordNavClick(userId, role, 'needs-you', `#${item.key}-${press}`)
    setHandled((t) => pushNeedsYouHandled(t, item, 'acted'))
    onAction({ ...item, openHref: href })
  }

  const openFill = () => {
    touched.current = true
    recordNavClick(userId, role, 'needs-you', '#mode-fill')
    setFill({ startKind: null })
  }

  const exitFill = () => {
    touched.current = true
    setFill(null)
  }

  const currentIndex = needsYouDeckIndex(walkItems, skippedKeys, view)
  const current = walkItems[currentIndex] as NeedsYouItem

  /** Bring a card into view. A look and nothing more: it writes nothing and marks nothing handled. */
  const bring = (to: number) => {
    const item = walkItems[to]
    if (!item) return
    const how = needsYouDeckEnter(currentIndex, to)
    setView({ key: item.key, index: to })
    if (how) setEnter((was) => ({ id: (was?.id ?? 0) + 1, ...how }))
  }
  const step = (way: -1 | 1) => {
    const to = needsYouDeckStep(currentIndex, walkItems.length, way)
    if (to !== null) bring(to)
  }

  const skip = (item: NeedsYouItem) => {
    recordNavClick(userId, role, 'needs-you', '#skip')
    setHandled((t) => pushNeedsYouHandled(t, item, 'skipped'))
    // The card goes to the back of the round, and the deck moves on to the next one not skipped.
    const after = needsYouDeckSkip(walkItems, skippedKeys, walkItems.indexOf(item))
    setSkippedKeys(after.skippedKeys)
    bring(after.index)
  }

  const secondaryLinks = (item: NeedsYouItem) =>
    item.secondary && item.secondary.length > 0 ? (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem 0.75rem', marginTop: '0.35rem' }}>
        {item.secondary.map((sec) => (
          <button
            key={sec.key}
            type="button"
            onClick={() => {
              recordNavClick(userId, role, 'needs-you', `#${item.key}-${sec.key}`)
              onSecondary?.(item, sec.key)
            }}
            style={{
              padding: 0,
              border: 'none',
              background: 'none',
              color: 'var(--text-link)',
              fontSize: '0.8125rem',
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            {sec.label}
          </button>
        ))}
      </div>
    ) : null

  const upNext = needsYouDeckUpNext(walkItems, currentIndex)
  const trail = needsYouTrailChips(handled, walkItems)

  // One line of the Cards view (the viewer's, or a fold's once opened). The leader's lien notices are a card of their own (v2.7435).
  // On a phone every source draws the same row (v2.8329): the words across the row's full width, so a long sentence is never
  // squeezed, and a small press at the bottom right, the figure beside it unless the title already says it. A first cut put the
  // press in a right-hand column; the owner saw it and did not want the words narrowed. At a desk the row is as it was.
  const rowBox = (it: NeedsYouItem) => ({
    background: 'var(--bg-subtle)',
    border: '1px solid var(--border)',
    borderLeft: `4px solid ${RAIL[it.severity]}`,
    borderRadius: 8,
    padding: '0.7rem 0.875rem',
  })
  const rowPressTone = (it: NeedsYouItem) => ({
    background: ACTION_BG[it.severity],
    color: ACTION_FG[it.severity],
    border: it.severity === 'gray' ? '1px solid var(--border-strong)' : 'none',
    borderRadius: 6,
    fontSize: '0.8125rem',
    fontWeight: 600,
    cursor: 'pointer',
  })
  const phoneRow = (it: NeedsYouItem) => {
    const figure = needsYouPhoneFigure(it)
    const { background, color, border, borderRadius, fontSize, fontWeight, cursor } = rowPressTone(it)
    return (
      <div key={it.key} data-needs-you-row={it.key} data-needs-you-layout="phone" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', ...rowBox(it) }}>
        <div data-needs-you-words style={{ minWidth: 0 }}>
          <NeedsYouRowWords item={it} />
        </div>
        {/* The row's last line: a line's own links on the left where it has any, the figure and the press at the right.
            Where the links and the press do not fit one line, the press takes the next one, still at the right. */}
        <div data-needs-you-foot style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '0.5rem 0.75rem' }}>
          <div data-needs-you-links style={{ flex: '1 1 auto', minWidth: 0 }}>
            {secondaryLinks(it)}
          </div>
          <div data-needs-you-press-end style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.6rem', flex: '0 1 auto', minWidth: 0, maxWidth: '100%', marginLeft: 'auto' }}>
            {figure ? (
              <span data-needs-you-figure style={{ fontSize: '1.0625rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                {figure}
              </span>
            ) : null}
            {/* A small press with a thumb's touch area: the button is 44 px tall and clear, the pill inside it is the press the eye sees.
                The margins take back the height the touch area adds, so the row is no taller for it. */}
            <button
              type="button"
              onClick={() => act(it)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                minHeight: NEEDS_YOU_PRESS_MIN_HEIGHT,
                minWidth: NEEDS_YOU_PRESS_MIN_HEIGHT,
                margin: `-${NEEDS_YOU_PRESS_TOUCH_PAD_PX}px 0`,
                padding: 0,
                border: 'none',
                background: 'none',
                cursor,
                fontFamily: 'inherit',
              }}
            >
              <span data-needs-you-press style={{ background, color, border, borderRadius, fontSize, fontWeight, padding: '0.4rem 0.8rem', lineHeight: 1.2, textAlign: 'center' }}>
                {actionLabelOf(it)}
              </span>
            </button>
          </div>
        </div>
      </div>
    )
  }
  const row = (it: NeedsYouItem) =>
    it.lienSign ? (
      <LienLeaderSignCardView key={it.key} card={it.lienSign} phone={isPhone} rail={RAIL[it.severity]} onOpen={(href, press) => openLienNotice(it, href, press)} />
    ) : isPhone ? (
      phoneRow(it)
    ) : (
      <div key={it.key} data-needs-you-row={it.key} data-needs-you-layout="desk" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem 0.875rem', ...rowBox(it) }}>
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <NeedsYouRowWords item={it} />
          {secondaryLinks(it)}
        </div>
        <div style={{ fontSize: '1.0625rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{it.figure}</div>
        <button type="button" onClick={() => act(it)} style={{ ...rowPressTone(it), padding: '0.45rem 0.9rem', flexShrink: 0 }}>
          {actionLabelOf(it)}
        </button>
      </div>
    )

  const chip = (key: string, label: string, active: boolean, onClick: () => void) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${label} view`}
      style={{
        padding: '0.2rem 0.7rem',
        fontSize: '0.75rem',
        fontWeight: active ? 700 : 500,
        border: active ? '1px solid var(--border-blue)' : '1px solid var(--border)',
        borderRadius: 999,
        background: active ? 'var(--bg-blue-tint)' : 'var(--surface)',
        color: active ? 'var(--text-blue-700)' : 'var(--text-muted)',
        cursor: 'pointer',
      }}
    >
      {label}
    </button>
  )
  // The folds (v2.5843): everyone else's lines by actor, drawn after the viewer's in Cards and under the deck on Quickfill (v2.5907).
  const folds = groups.folds.map((fold) => {
    const open = openFolds.has(fold.actor)
    return (
      <div key={fold.actor} data-needs-you-fold={fold.actor} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem 0.875rem',
            background: 'var(--bg-subtle)',
            border: '1px dashed var(--border-strong)',
            borderRadius: 8,
            padding: '0.55rem 0.875rem',
            fontSize: '0.8125rem',
            color: 'var(--text-700)',
          }}
        >
          <span style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.6875rem', color: 'var(--text-muted)' }}>{fold.label}</span>
          <span style={{ fontWeight: 700 }}>{fold.items.length}</span>
          {!open ? <span style={{ flex: '1 1 200px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{needsYouFoldSummary(fold.items)}</span> : <span style={{ flex: 1 }} />}
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? 'Hide' : 'Show'} ${fold.label.toLowerCase()}`}
            onClick={() => {
              recordNavClick(userId, role, 'needs-you', `#fold-${fold.actor}-${open ? 'hide' : 'show'}`)
              setOpenFolds((cur) => {
                const next = new Set(cur)
                if (open) next.delete(fold.actor)
                else next.add(fold.actor)
                return next
              })
            }}
            style={{ padding: '0.25rem 0.7rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
          >
            {open ? 'Hide' : 'Show'}
          </button>
        </div>
        {open ? fold.items.map(row) : null}
      </div>
    )
  })

  const modeChip = (value: NeedsYouMode, label: string) => chip(value, label, mode === value && !fill, () => pickMode(value))
  // At a desk, two quiet chevrons beside the count make the swipe's move. A phone has the swipe and the dashes.
  const chevron = (way: -1 | 1) => {
    if (isPhone || walkItems.length < 2) return null
    const there = needsYouDeckStep(currentIndex, walkItems.length, way) !== null
    return (
      <button
        type="button"
        data-needs-you-chevron={way === 1 ? 'next' : 'earlier'}
        aria-label={way === 1 ? 'Next card' : 'Earlier card'}
        disabled={!there}
        onClick={() => step(way)}
        style={{ padding: '0 0.4rem', border: 'none', background: 'none', color: 'inherit', fontFamily: 'inherit', fontSize: '1rem', lineHeight: 1, opacity: there ? 1 : 0.35 }}
      >
        {way === 1 ? '›' : '‹'}
      </button>
    )
  }
  // One card of Walk the list. The deck draws the card in view with it, and a neighbour beside it while a swipe moves.
  const walkCard = (it: NeedsYouItem) => (
    <div style={{ ...WALK_TINT[it.severity], borderRadius: 10, padding: '1.1rem 1.2rem' }}>
      <div
        style={{
          fontSize: '0.75rem',
          fontWeight: 700,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'var(--text-muted)',
          marginBottom: '0.3rem',
        }}
      >
        {it.kicker}
      </div>
      <div style={{ fontSize: '1.1875rem', fontWeight: 700, marginBottom: '0.25rem' }}>{it.title}</div>
      <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '0.9rem' }}>{it.detail}</div>
      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => act(it)}
          style={{
            background: ACTION_BG[it.severity],
            color: ACTION_FG[it.severity],
            border: 'none',
            borderRadius: 6,
            padding: '0.55rem 1.1rem',
            fontSize: '0.875rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {actionLabelOf(it)}
        </button>
        {walkItems.length > 1 ? (
          <button
            type="button"
            onClick={() => skip(it)}
            style={{
              background: 'var(--surface)',
              color: 'var(--text-700)',
              border: '1px solid var(--border-strong)',
              borderRadius: 6,
              padding: '0.55rem 1.1rem',
              fontSize: '0.875rem',
              cursor: 'pointer',
            }}
          >
            Skip for now
          </button>
        ) : null}
      </div>
      {secondaryLinks(it)}
    </div>
  )
  return (
    <section
      aria-label={`Needs you, ${items.length} item${items.length === 1 ? '' : 's'}`}
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 10,
        padding: '1rem 1.25rem 0.75rem',
        marginBottom: '1rem',
        boxSizing: 'border-box',
      }}
    >
      {/* The card starts with its title. The Lien desk's counts stood above it until punch list #423: they are how the desk stands, not a thing to press, so they are a card of their own beside this one (`DashboardLienDeskCard`). */}
      <DashboardCardHead card={{ top: '1rem', side: '1.25rem', radius: 10 }} style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem' }}>
        <DashboardCardTitle>Needs you</DashboardCardTitle>
        <span
          style={{
            background: 'var(--bg-amber-100)',
            color: 'var(--text-amber-800)',
            borderRadius: 999,
            padding: '1px 9px',
            fontSize: '0.8125rem',
            fontWeight: 700,
          }}
          title={headerWords.others ? `${headerWords.yours} · ${headerWords.others}` : headerWords.yours}
        >
          {groups.yours.length}
        </span>
        {headerWords.others ? <span style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>{headerWords.others}</span> : null}
        {mode === 'walk' && !fill ? (
          <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'baseline', gap: '0.1rem', color: 'var(--text-muted)', fontSize: '0.8125rem', fontVariantNumeric: 'tabular-nums' }}>
            {chevron(-1)}
            <span>
              {currentIndex + 1} of {walkItems.length}
            </span>
            {chevron(1)}
          </span>
        ) : null}
      </DashboardCardHead>

      {fill && fillIn ? (
        <>
          {fillIn.render({ startKind: fill.startKind, onExit: exitFill })}
          {opensFirst ? (
            <div data-needs-you-under-deck style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', margin: '0.25rem 0 0.5rem' }}>
              {otherYours.length > 0 ? (
                <div style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.6875rem', color: 'var(--text-muted)', padding: '0.35rem 0.875rem 0' }}>{fillInOtherLinesHeading(otherYours.length)}</div>
              ) : null}
              {otherYours.map(row)}
              {folds}
            </div>
          ) : null}
        </>
      ) : mode === 'walk' ? (
        <>
          {/* The dashes are the list in its order, the lit one the card in view. A press on one brings its card. Tab passes them by: the arrow keys and the chevrons are the keyboard's way.
              Each press reaches half the space to the dash beside it and 10 px above and below, so no press between two dashes is lost. */}
          <div data-needs-you-dashes style={{ display: 'flex', margin: '0 -2px 0.875rem' }}>
            {walkItems.map((it, i) => (
              <button
                key={it.key}
                type="button"
                tabIndex={-1}
                data-needs-you-dash={i === currentIndex ? 'lit' : 'rest'}
                aria-label={needsYouDashName(i, walkItems.length, it.title)}
                aria-current={i === currentIndex ? 'true' : undefined}
                onClick={() => bring(i)}
                style={{ flex: 1, minWidth: 0, padding: '10px 2px', margin: '-10px 0', border: 'none', borderRadius: 0, background: 'none', cursor: 'pointer' }}
              >
                <span style={{ display: 'block', height: 4, borderRadius: 2, background: i === currentIndex ? RAIL[it.severity] : 'var(--bg-200)', transition: 'background-color 160ms ease-out' }} />
              </button>
            ))}
          </div>
          <NeedsYouSwipeDeck
            index={currentIndex}
            count={walkItems.length}
            enter={enter}
            label={`Card ${currentIndex + 1} of ${walkItems.length}`}
            onStep={step}
            renderCard={(i) => (walkItems[i] ? walkCard(walkItems[i] as NeedsYouItem) : null)}
          />
          {upNext.next.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginBottom: '0.5rem' }}>
              {upNext.next.map((it, i) => (
                <div key={it.key} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: 'var(--text-muted)', fontSize: '0.8125rem', padding: '0.15rem 0.4rem' }}>
                  <span aria-hidden style={{ width: 6, height: 6, borderRadius: 999, background: RAIL[it.severity], flexShrink: 0 }} />
                  <span style={{ minWidth: 0 }}>
                    {i === 0 ? 'Next: ' : 'Then: '}
                    {it.title}
                    {i === 1 && upNext.more > 0 ? ` · and ${upNext.more} more` : ''}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.5rem' }}>
          {groups.yours.length === 0 && groups.folds.length > 0 ? <EmptyState compact {...NEEDS_YOU_EMPTY} /> : null}
          {groups.yours.map(row)}
          {folds}
        </div>
      )}


      {mode === 'walk' && !fill && trail.length > 0 ? (
        <div data-needs-you-trail style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem 0.4rem', margin: '0 0 0.6rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
          <span>Handled this visit:</span>
          {trail.map((t) =>
            t.open ? (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  recordNavClick(userId, role, 'needs-you', '#revisit')
                  bring(walkItems.findIndex((it) => it.key === t.key))
                }}
                title={t.how === 'skipped' ? 'Skipped — bring this card back' : 'Still on the list — bring this card back'}
                style={{ padding: '0.3rem 0.6rem', minHeight: 36, border: '1px solid var(--border)', borderRadius: 999, background: 'var(--surface)', color: 'var(--text-700)', font: 'inherit', fontSize: '0.8125rem', cursor: 'pointer', textAlign: 'left' }}
              >
                {t.how === 'skipped' ? '↷ ' : ''}
                {t.title}
              </button>
            ) : (
              <span key={t.key} style={{ padding: '0.3rem 0.6rem', border: '1px solid var(--border)', borderRadius: 999, background: 'var(--bg-subtle)', color: 'var(--text-green-800)' }}>
                ✓ {t.title}
              </span>
            ),
          )}
        </div>
      ) : null}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem', paddingBottom: '0.25rem' }}>
        {modeChip('cards', 'Cards')}
        {modeChip('walk', 'Walk the list')}
        {fillOn ? chip('fill', `Fill them in · ${fillIn!.rowCount} ${fillIn!.rowCount === 1 ? 'row' : 'rows'}`, fill != null, openFill) : null}
      </div>
    </section>
  )
}
