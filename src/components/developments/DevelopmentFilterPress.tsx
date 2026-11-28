/**
 * The development filter (the house beside a board's search), one control for the Bid Board and the
 * Pipeline. Nothing picked, it is a grey house in the row's own press box. One picked, the house
 * turns blue and the box grows to hold the name and an × that shows every record again. The records
 * with no development read as the same chip with a hollow house. The menu is drawn by the app: a
 * count on every row, a tick on the pick, No development set under its own rule, and at the foot the
 * door to the picked development and the door to the list in Settings. The design is
 * `to-dos/development-filter/mockup.html`, option A (the owner's pick, 2026-11-28).
 *
 * The rows, the counts, every word, the arrows' step and the menu's place are
 * `lib/developments/developmentFilterMenu.ts`. This file draws them and owns the keys: Enter, Space
 * or ↓ on the press opens the menu on the ticked row, ↑ and ↓ walk it, Home and End jump, Enter
 * picks, Escape closes and changes nothing, and the press has the focus again each time. Escape
 * stops here, so the board under the menu does not also react to it.
 *
 * The host passes what its row needs: `phone` for 44 px rows and a menu as wide as the screen,
 * `narrow` for a phone line the chip shares with another press, and `style` for the wrapper's place
 * in the row. `onOpen` and `onManage` are the foot's doors, each drawn only when it is passed.
 *
 * `shape` is the row's own: `square` is the Bid Board's tools row, a 36 px box and a 36 px chip.
 * `round` is the Pipeline's search bar (the owner's pick, 2026-11-28, `pipeline-mockup.html` option
 * 2): a round button the size of the bar's clock and its #, and the pill the bar draws for a filter
 * that is on. `counting` is a board still reading its rows: a count is drawn as … until it is whole.
 */
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { emptyWordsWithPress } from '../../lib/emptyWords'
import {
  DEVELOPMENT_FILTER_WORDS,
  developmentFilterMenu,
  developmentFilterMenuPlace,
  developmentFilterMenuRows,
  developmentFilterOptions,
  developmentFilterPress,
  developmentFilterRowName,
  developmentFilterStartIndex,
  developmentFilterStep,
  type DevelopmentFilterMenuPlace,
  type DevelopmentFilterNoun,
  type DevelopmentFilterRecord,
  type DevelopmentFilterRow,
} from '../../lib/developments/developmentFilterMenu'
import { EmptyState } from '../EmptyState'
import DevelopmentHouseIcon from '../icons/DevelopmentHouseIcon'

/** The square press is this tall, the height of the Bid Board's tools row. */
export const DEVELOPMENT_FILTER_PRESS_HEIGHT = 36
/** The round press is this wide and tall, the Pipeline bar's round buttons' 2.1rem. Its pill is the bar's chip height. */
export const DEVELOPMENT_FILTER_ROUND_SIZE = '2.1rem'
const ROUND_PILL_HEIGHT = 26
/** How many rows of developments the menu shows before its list scrolls. */
const ROWS_IN_VIEW = 7

export type DevelopmentFilterPressProps = {
  /** The board's rows before its search and its other filters: what the menu's counts count. */
  records: readonly DevelopmentFilterRecord[]
  /** '' for every record, the no-development sentinel, or a development's id. */
  filter: string
  onChange: (filter: string) => void
  /** What the board's records are called: `{ one: 'bid', many: 'bids' }`. */
  noun: DevelopmentFilterNoun
  /** A phone: rows of 44 px, a 44 px target on the press, and a menu as wide as the screen. */
  phone?: boolean
  /** The chip shares a phone line with another press: No development set reads in its short form. */
  narrow?: boolean
  /** Opens a development. The foot's *Open …* row is drawn only when this is passed and one is picked. */
  onOpen?: (development: { id: string; name: string }) => void
  /** Opens the list in Settings. The foot's *Manage developments* row is drawn only when this is passed. */
  onManage?: () => void
  /** The wrapper's place in its row: a cap on the chip's width, a margin, a shrink rule. */
  style?: CSSProperties
  /** The row's own shape: the Bid Board's square box, or the Pipeline bar's round button and pill. */
  shape?: 'square' | 'round'
  /** The board is still reading its rows: every count is drawn as … until the board is whole. */
  counting?: boolean
  /** Told when the menu opens and closes, for a board that reads the rest of its rows while it is open. */
  onOpenChange?: (open: boolean) => void
}

/** A target of 44 px on a phone for a press drawn shorter: an unseen pad that hands its taps to the button it sits in. */
const fingerPad = (drawn: number) => <span aria-hidden style={{ position: 'absolute', inset: `-${Math.max(0, (44 - drawn) / 2)}px 0` }} />

const strokeIcon = (children: ReactNode) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
    {children}
  </svg>
)
const tickIcon = strokeIcon(<path d="M5 12.5l4.5 4.5L19 7.5" />)
const windowIcon = strokeIcon(
  <>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M3 9h18" />
  </>,
)
const gearIcon = strokeIcon(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </>,
)

const RULE: CSSProperties = { borderTop: '1px solid var(--border)', margin: '4px 0' }

export function DevelopmentFilterPress({ records, filter, onChange, noun, phone = false, narrow = false, onOpen, onManage, style, shape = 'square', counting = false, onOpenChange }: DevelopmentFilterPressProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [lit, setLit] = useState(0)
  const [hover, setHover] = useState(false)
  const [place, setPlace] = useState<DevelopmentFilterMenuPlace>({ left: 0, width: 0 })
  const box = useRef<HTMLSpanElement>(null)
  const pressRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  const options = useMemo(() => developmentFilterOptions(records), [records])
  const press = developmentFilterPress(filter, options, { narrow })
  const canManage = Boolean(onManage)
  const menu = useMemo(() => developmentFilterMenu({ records, filter, query, canManage }), [records, filter, query, canManage])
  const rows = useMemo(() => developmentFilterMenuRows(menu), [menu])
  const door = onOpen ? menu.open : null
  const round = shape === 'round'
  // What the press draws at, for the phone's pad: the round button's 2.1rem is 33.6 px.
  const drawn = round ? (press.on ? ROUND_PILL_HEIGHT : 34) : DEVELOPMENT_FILTER_PRESS_HEIGHT

  useEffect(() => {
    onOpenChange?.(open)
    // The host hears each change of `open` once, whatever function it passes this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) pressRef.current?.focus({ preventScroll: true })
  }
  const pick = (value: string) => {
    close(true)
    if (value !== filter) onChange(value)
  }
  const rowId = (row: DevelopmentFilterRow) => `${menuId}-${row.kind}-${row.value}`
  /** Everything the arrows walk, in the order it is drawn: the rows, then the foot's doors. */
  const items: Array<{ id: string; act: () => void }> = [
    ...rows.map((row) => ({ id: rowId(row), act: () => pick(row.value) })),
    ...(door && onOpen
      ? [
          {
            id: `${menuId}-open`,
            act: () => {
              close(true)
              onOpen({ id: door.id, name: door.name })
            },
          },
        ]
      : []),
    ...(menu.manage && onManage
      ? [
          {
            id: `${menuId}-manage`,
            act: () => {
              close(true)
              onManage()
            },
          },
        ]
      : []),
  ]
  const litId = items[lit]?.id

  // A press anywhere else closes the menu and leaves the focus where the press put it.
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])

  // Fresh on every open: no search, the ticked row lit, and the keys land in the menu. On a phone the
  // search box waits for a tap, since a keyboard would jump up over the list.
  useEffect(() => {
    if (!open) return
    setQuery('')
    setLit(developmentFilterStartIndex(developmentFilterMenuRows(developmentFilterMenu({ records, filter }))))
    // The focus moves without scrolling: the menu hangs under the press, so the page stays where it is.
    if (inputRef.current && !phone) inputRef.current.focus({ preventScroll: true })
    else menuRef.current?.focus({ preventScroll: true })
    // The menu is placed and lit once per open: a record that changes under it moves nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Placed on open, and again when the screen turns or the window is resized while it is open.
  useEffect(() => {
    if (!open) return
    const placeIt = () => {
      const at = box.current?.getBoundingClientRect()
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth
      setPlace(developmentFilterMenuPlace({ pressLeft: at?.left ?? 0, pressRight: at?.right ?? 0, viewportWidth, phone }))
    }
    placeIt()
    window.addEventListener('resize', placeIt)
    return () => window.removeEventListener('resize', placeIt)
  }, [open, phone])

  // The lit row is kept in view inside the list's own scroll. The page is never scrolled for it.
  useEffect(() => {
    const list = listRef.current
    const row = open && litId ? document.getElementById(litId) : null
    if (!list || !row || !list.contains(row)) return
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight
  }, [open, litId])

  const onMenuKey = (e: KeyboardEvent<HTMLElement>) => {
    const typing = e.target === inputRef.current
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close(true)
      return
    }
    if (e.key === 'Tab') {
      setOpen(false)
      return
    }
    if (e.key === 'Enter' || (e.key === ' ' && !typing)) {
      e.preventDefault()
      // A search that leaves no development picks nothing: Enter there would pick a row the person did not type for.
      if (!(typing && menu.noMatch)) items[lit]?.act()
      return
    }
    // In the search box Home and End move the caret, as they do in any box.
    if (typing && (e.key === 'Home' || e.key === 'End')) return
    const next = developmentFilterStep(lit, e.key, items.length)
    if (next == null) return
    e.preventDefault()
    setLit(next)
  }
  const onPressKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' && !open) {
      e.preventDefault()
      setOpen(true)
    }
  }

  const rowHeight = phone ? 44 : 36
  return (
    <span ref={box} data-development-filter={press.on ? 'on' : 'off'} style={{ position: 'relative', display: 'inline-flex', minWidth: 0, ...style }}>
      {/* One box in both states, so the house is the same button before and after a pick and keeps the focus. */}
      <span
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          display: 'inline-flex',
          alignItems: 'stretch',
          height: round ? (press.on ? ROUND_PILL_HEIGHT : DEVELOPMENT_FILTER_ROUND_SIZE) : DEVELOPMENT_FILTER_PRESS_HEIGHT,
          minWidth: press.on ? 0 : round ? DEVELOPMENT_FILTER_ROUND_SIZE : DEVELOPMENT_FILTER_PRESS_HEIGHT,
          maxWidth: '100%',
          boxSizing: 'border-box',
          borderRadius: round ? 999 : 4,
          ...(press.on
            ? { border: '1px solid var(--text-link)', background: 'var(--bg-blue-tint)', color: 'var(--text-link)', fontSize: phone || round ? '0.8125rem' : '0.875rem', fontWeight: 600, boxShadow: open ? '0 0 0 3px var(--border-blue)' : undefined }
            : // The row's own press box. Under the mouse, and while its menu is open, the border and the house darken.
              { border: `1px solid ${hover || open ? 'var(--text-muted)' : 'var(--border-strong)'}`, background: 'var(--bg-muted)', color: hover || open ? 'var(--text-strong)' : 'var(--text-600)' }),
        }}
      >
        <button
          ref={pressRef}
          type="button"
          title={press.name}
          aria-label={press.name}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={onPressKey}
          style={{
            position: 'relative',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: press.on ? 'flex-start' : 'center',
            gap: round ? 5 : 6,
            flex: '1 1 auto',
            minWidth: 0,
            padding: !press.on ? 0 : round ? '0 6px 0 9px' : phone ? '0 5px 0 8px' : '0 7px 0 9px',
            border: 'none',
            // The button takes its box's corners, so the focus ring follows the round shape.
            borderRadius: !round ? 0 : press.on ? '999px 0 0 999px' : 999,
            background: 'transparent',
            color: 'inherit',
            fontFamily: 'inherit',
            fontSize: 'inherit',
            fontWeight: 'inherit',
            cursor: 'pointer',
          }}
        >
          <DevelopmentHouseIcon size={round ? (press.on ? 13 : 15) : press.on ? 15 : 16} outline={press.hollow} style={{ flexShrink: 0 }} />
          {press.on ? (
            <span data-development-filter-name style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {press.label}
            </span>
          ) : null}
          {phone ? fingerPad(drawn) : null}
        </button>
        {press.on ? (
          <button
            type="button"
            title={press.clearName ?? undefined}
            aria-label={press.clearName ?? undefined}
            onClick={() => {
              setOpen(false)
              onChange('')
            }}
            style={{ position: 'relative', width: round ? 26 : 30, flexShrink: 0, padding: 0, border: 'none', borderLeft: '1px solid var(--border-blue)', borderRadius: round ? '0 999px 999px 0' : 0, background: 'transparent', color: 'inherit', fontFamily: 'inherit', fontSize: round ? '0.9375rem' : '1.125rem', fontWeight: 400, lineHeight: 1, cursor: 'pointer' }}
          >
            <span aria-hidden>×</span>
            {phone ? fingerPad(drawn) : null}
          </button>
        ) : null}
      </span>
      {open ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label={DEVELOPMENT_FILTER_WORDS.press}
          aria-activedescendant={litId}
          tabIndex={-1}
          onKeyDown={onMenuKey}
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            ...('left' in place ? { left: place.left } : { right: place.right }),
            width: place.width || undefined,
            zIndex: 20,
            boxSizing: 'border-box',
            padding: '4px 0',
            background: 'var(--surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            boxShadow: '0 12px 32px rgba(17, 24, 39, 0.18)',
            color: 'var(--text-strong)',
            fontSize: '0.875rem',
            fontWeight: 400,
            outline: 'none',
          }}
        >
          {menu.searchBox ? (
            <div style={{ padding: '4px 8px 6px' }}>
              <input
                ref={inputRef}
                type="text"
                inputMode="search"
                enterKeyHint="go"
                autoComplete="off"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  // The first development the search leaves is lit, so Enter picks it.
                  setLit(1)
                }}
                placeholder={DEVELOPMENT_FILTER_WORDS.find}
                aria-label={DEVELOPMENT_FILTER_WORDS.find}
                aria-activedescendant={litId}
                style={{ width: '100%', boxSizing: 'border-box', height: phone ? 40 : 34, padding: '0 9px', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: phone ? '1rem' : '0.875rem' }}
              />
            </div>
          ) : null}
          <MenuRow row={menu.all} id={rowId(menu.all)} noun={noun} counting={counting} height={rowHeight} lit={litId === rowId(menu.all)} onLight={() => setLit(rows.indexOf(menu.all))} onPick={() => pick(menu.all.value)} />
          <div style={RULE} />
          <div ref={listRef} style={{ position: 'relative', maxHeight: rowHeight * ROWS_IN_VIEW, overflowY: 'auto' }}>
            {menu.developments.map((row) => (
              <MenuRow key={row.value} row={row} id={rowId(row)} noun={noun} counting={counting} height={rowHeight} lit={litId === rowId(row)} onLight={() => setLit(rows.indexOf(row))} onPick={() => pick(row.value)} />
            ))}
            {menu.noMatch ? <EmptyState compact {...emptyWordsWithPress(menu.noMatch, { onPress: () => setQuery('') })} /> : null}
          </div>
          <div style={RULE} />
          <MenuRow row={menu.none} id={rowId(menu.none)} noun={noun} counting={counting} height={rowHeight} lit={litId === rowId(menu.none)} onLight={() => setLit(rows.indexOf(menu.none))} onPick={() => pick(menu.none.value)} />
          {items.length > rows.length ? <div style={RULE} /> : null}
          {items.slice(rows.length).map((item, i) => {
            const isOpenDoor = Boolean(door) && i === 0
            return (
              <button
                key={item.id}
                id={item.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                data-lit={litId === item.id ? '' : undefined}
                onClick={item.act}
                onMouseEnter={() => setLit(rows.length + i)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  width: '100%',
                  minHeight: rowHeight,
                  padding: '0 10px 0 9px',
                  border: 'none',
                  borderRadius: 0,
                  background: litId === item.id ? 'var(--bg-muted)' : 'transparent',
                  color: isOpenDoor ? 'var(--text-link)' : 'var(--text-700)',
                  fontFamily: 'inherit',
                  fontSize: 'inherit',
                  fontWeight: isOpenDoor ? 600 : 400,
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                {isOpenDoor ? windowIcon : gearIcon}
                <span style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{isOpenDoor && door ? door.label : DEVELOPMENT_FILTER_WORDS.manage}</span>
                <span aria-hidden style={{ fontSize: '1.125rem', color: 'var(--text-muted)' }}>
                  ›
                </span>
              </button>
            )
          })}
        </div>
      ) : null}
    </span>
  )
}

function MenuRow({ row, id, noun, counting, height, lit, onLight, onPick }: { row: DevelopmentFilterRow; id: string; noun: DevelopmentFilterNoun; counting: boolean; height: number; lit: boolean; onLight: () => void; onPick: () => void }) {
  // While the board is still reading its rows a count would be a part of the truth, so the row is named by its words alone.
  const name = counting ? row.label : developmentFilterRowName(row, noun)
  return (
    <button
      id={id}
      type="button"
      role="menuitemradio"
      aria-checked={row.picked}
      aria-label={name}
      title={name}
      tabIndex={-1}
      data-lit={lit ? '' : undefined}
      onClick={onPick}
      onMouseEnter={onLight}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        width: '100%',
        minHeight: height,
        padding: '0 10px 0 8px',
        border: 'none',
        borderRadius: 0,
        // The pick is blue. The lit row is grey, or, when it is the pick, blue with a ring.
        background: row.picked ? 'var(--bg-blue-tint)' : lit ? 'var(--bg-muted)' : 'transparent',
        boxShadow: row.picked && lit ? 'inset 0 0 0 1px var(--border-blue)' : undefined,
        color: row.picked ? 'var(--text-link)' : 'var(--text-strong)',
        fontFamily: 'inherit',
        fontSize: 'inherit',
        fontWeight: row.picked ? 600 : 400,
        textAlign: 'left',
        cursor: 'pointer',
      }}
    >
      <span aria-hidden style={{ width: 16, flexShrink: 0 }}>
        {row.picked ? tickIcon : null}
      </span>
      {row.kind === 'none' ? <DevelopmentHouseIcon size={14} outline style={{ flexShrink: 0, color: row.picked ? 'inherit' : 'var(--text-muted)' }} /> : null}
      <span style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {row.label}
        {row.test ? (
          <span style={{ marginLeft: 6, padding: '0 4px', border: '1px solid var(--border)', borderRadius: 4, color: 'var(--text-muted)', fontSize: '0.6875rem', fontWeight: 600 }}>{DEVELOPMENT_FILTER_WORDS.test}</span>
        ) : null}
      </span>
      <span style={{ minWidth: 28, textAlign: 'right', color: row.picked ? 'inherit' : 'var(--text-muted)', fontSize: '0.8125rem', fontWeight: 400, fontVariantNumeric: 'tabular-nums' }}>{counting ? '…' : row.count}</span>
    </button>
  )
}
