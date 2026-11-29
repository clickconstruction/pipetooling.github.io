/**
 * One photo in the bid's grid (punch list #306, PR 4): the picture, which opens it; its name, renamed where it sits by
 * the person who may; and the ⋯ menu with Rename, Open in Drive, Download and Remove. With Select on, the picture is
 * a tick and no menu shows. A photo this person may not change keeps a plain name, and its menu holds what it can.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ChangeableValue } from '../valuesInPlace/ValuesInPlace'
import { BID_PHOTO_CHANGE_WORDS, renameCheck, type BidPhotoMenuItem } from '../../lib/bids/bidPhotoChange'
import { gridTileWords, type BidPhotoRow } from '../../lib/bids/bidPhotoWindow'
import type { BidPhotosWindowIo } from '../../lib/bids/bidPhotosIo'
import { BidPhotoThumb } from './BidPhotoPictures'

const box: CSSProperties = { display: 'grid', gap: 3, minWidth: 0, alignContent: 'start', color: 'var(--text-700)' }
const thumbWrap: CSSProperties = { position: 'relative', display: 'block' }
const thumbBtn: CSSProperties = { display: 'block', width: '100%', padding: 0, border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit' }
const thumbBox: CSSProperties = { position: 'relative', aspectRatio: '4 / 3', width: '100%', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-muted)', overflow: 'hidden', display: 'block' }
const thumbPicked: CSSProperties = { ...thumbBox, border: '2px solid #2563eb' }
const thumbNotMine: CSSProperties = { ...thumbBox, opacity: 0.45 }
const tileName: CSSProperties = { fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
const tileUnnamed: CSSProperties = { ...tileName, fontWeight: 400, color: 'var(--text-muted)' }
const nameLine: CSSProperties = { fontSize: '0.8125rem', minWidth: 0 }
const tileWho: CSSProperties = { fontSize: '0.72rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
const waitChip: CSSProperties = { position: 'absolute', left: 4, bottom: 4, fontSize: '0.65rem', fontWeight: 700, borderRadius: 999, padding: '1px 7px', background: 'var(--bg-amber-100)', color: 'var(--text-amber-800)' }
const tick: CSSProperties = { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 999, border: '2px solid var(--surface)', background: 'var(--bg-muted)', display: 'grid', placeItems: 'center', fontSize: '0.8rem', fontWeight: 700, color: 'white', pointerEvents: 'none' }
const tickOn: CSSProperties = { ...tick, background: '#2563eb' }
const menu: CSSProperties = { position: 'absolute', top: 40, right: 4, zIndex: 5, minWidth: 172, display: 'grid', padding: 4, borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)' }
const menuItem: CSSProperties = { minHeight: 40, padding: '0 0.7rem', border: 'none', borderRadius: 6, background: 'none', color: 'var(--text-strong)', textAlign: 'left', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }
const menuRemove: CSSProperties = { ...menuItem, color: 'var(--text-red-700)' }

/** The ⋯ press over the picture's corner: a fingertip's size on a phone. */
function morePress(phone: boolean): CSSProperties {
  const side = phone ? 44 : 32
  return { position: 'absolute', top: 4, right: 4, width: side, height: side, borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', padding: 0, cursor: 'pointer', display: 'grid', placeItems: 'center' }
}

/** Three dots, drawn, so they sit in the middle of the press in every font. */
function Dots() {
  return (
    <svg width="16" height="4" viewBox="0 0 16 4" aria-hidden focusable="false">
      <circle cx="2" cy="2" r="1.7" fill="currentColor" />
      <circle cx="8" cy="2" r="1.7" fill="currentColor" />
      <circle cx="14" cy="2" r="1.7" fill="currentColor" />
    </svg>
  )
}

const ITEM_WORDS: Record<BidPhotoMenuItem, string> = {
  rename: BID_PHOTO_CHANGE_WORDS.rename,
  drive: BID_PHOTO_CHANGE_WORDS.drive,
  download: BID_PHOTO_CHANGE_WORDS.download,
  remove: BID_PHOTO_CHANGE_WORDS.remove,
}

export interface BidPhotoGridTileProps {
  bidId: string
  row: BidPhotoRow
  preview: string | null
  io: BidPhotosWindowIo
  today: string
  phone: boolean
  /** This person may rename and remove this photo. */
  mayChange: boolean
  /** What its ⋯ menu holds. Rename is handled here, the rest go to `onMenu`. */
  items: readonly BidPhotoMenuItem[]
  selecting: boolean
  picked: boolean
  onOpen: () => void
  onToggle: () => void
  onMenu: (item: Exclude<BidPhotoMenuItem, 'rename'>) => void
  onRename: (name: string) => Promise<void>
}

export function BidPhotoGridTile({ bidId, row, preview, io, today, phone, mayChange, items, selecting, picked, onOpen, onToggle, onMenu, onRename }: BidPhotoGridTileProps) {
  const words = gridTileWords(row, today)
  const [menuOpen, setMenuOpen] = useState(false)
  // The name's field opened from the menu: each press mounts the value again with its field open.
  const [openedAt, setOpenedAt] = useState(0)
  const wrapRef = useRef<HTMLSpanElement | null>(null)

  // A press anywhere else closes the menu. Escape closes it and is marked handled, so the window keeps its own.
  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: MouseEvent) => {
      if (e.target instanceof Node && wrapRef.current?.contains(e.target)) return
      setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      e.stopPropagation()
      setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [menuOpen])

  const press = (item: BidPhotoMenuItem) => {
    setMenuOpen(false)
    if (item === 'rename') setOpenedAt((n) => n + 1)
    else onMenu(item)
  }

  const picture = (
    <>
      <BidPhotoThumb bidId={bidId} row={row} preview={preview} io={io} />
      {words.waiting ? (
        <span style={waitChip} title={row.fail_why ?? undefined}>
          {words.waiting}
        </span>
      ) : null}
    </>
  )

  return (
    <div style={box} data-bid-photo-tile={row.id} data-bid-photo-picked={selecting ? String(picked) : undefined}>
      <span style={thumbWrap} ref={wrapRef}>
        {selecting ? (
          <button
            type="button"
            style={{ ...thumbBtn, cursor: mayChange ? 'pointer' : 'not-allowed' }}
            disabled={!mayChange}
            aria-pressed={picked}
            title={mayChange ? undefined : BID_PHOTO_CHANGE_WORDS.notYours}
            aria-label={`${words.name} · ${words.who}: ${picked ? 'picked' : 'pick it'}`}
            onClick={onToggle}
          >
            <span style={!mayChange ? thumbNotMine : picked ? thumbPicked : thumbBox}>{picture}</span>
            {mayChange ? (
              <span style={picked ? tickOn : tick} aria-hidden>
                {picked ? '✓' : ''}
              </span>
            ) : null}
          </button>
        ) : (
          <>
            <button type="button" style={thumbBtn} onClick={onOpen} aria-label={`${words.name} · ${words.who}: open the photo`}>
              <span style={thumbBox}>{picture}</span>
            </button>
            {items.length ? (
              <button type="button" style={morePress(phone)} aria-haspopup="menu" aria-expanded={menuOpen} aria-label={`More for ${words.name}`} onClick={() => setMenuOpen((o) => !o)} data-bid-photo-more={row.id}>
                <Dots />
              </button>
            ) : null}
            {menuOpen ? (
              <div role="menu" style={phone ? { ...menu, top: 52 } : menu} aria-label={`More for ${words.name}`}>
                {items.map((item) => (
                  <button key={item} type="button" role="menuitem" style={{ ...(item === 'remove' ? menuRemove : menuItem), ...(phone ? { minHeight: 44 } : null) }} onClick={() => press(item)}>
                    {ITEM_WORDS[item]}
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}
      </span>
      {mayChange && !selecting ? (
        <span style={nameLine} className="bidPhotoName">
          <ChangeableValue
            key={openedAt}
            startOpen={openedAt > 0}
            text={words.name}
            label={BID_PHOTO_CHANGE_WORDS.nameLabel}
            type="text"
            value={row.name}
            hint={BID_PHOTO_CHANGE_WORDS.nameHint}
            check={renameCheck}
            onKeep={(name) => onRename(name)}
          />
        </span>
      ) : (
        <span style={words.unnamed ? tileUnnamed : tileName}>{words.name}</span>
      )}
      <span style={tileWho}>{words.who}</span>
    </div>
  )
}
