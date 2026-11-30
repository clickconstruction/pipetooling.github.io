import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { addressesOnFile, onFileMatches, type AddressOnFile } from '../../lib/addresses/addressesOnFile'
import { PAPER_SITE_WORDS, paperSiteOfEntry, paperSiteRowNote, type PaperSite } from '../../lib/addresses/paperSite'
import { PICKER_PHONE_QUERY, pickerRoom } from '../../lib/addresses/paperSitePickerFrame'
import { isPagePinched } from '../../lib/messages/threadWindowFrame'
import { visibleBand } from '../../lib/visibleBand'
import { readAddresses } from '../../hooks/useAddressesOnFile'
import { useMatchMedia } from '../../hooks/useMatchMedia'
import { useVisualViewportBox } from '../../hooks/useVisualViewportBox'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { EmptyState } from '../EmptyState'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'

/**
 * Send a paper: **Which site is it for?** (punch list #439, piece 3). A paper can name one place, an address the
 * company has on file. This window finds it: the addresses on every job and bid, as the job form's box lists them,
 * each with what is there. **It is not for a site** takes a site off. Nothing is written here: the site goes on the
 * paper's row when the email is sent.
 *
 * A site is an address already on file, never a new one typed here, so a paper's site is always a place a job or a
 * bid is at.
 *
 * On a phone the backdrop follows the part of the page that shows, and the head never scrolls, so the title and the ×
 * stay on the screen with the keyboard up (finding 337, `paperSitePickerFrame.ts`). While that part is short the lead
 * gives way, and the first choice too once something is typed.
 *
 * A caller that cannot take the site just pressed hands back why (`hold`): the words stand under that row, which is
 * drawn held, until another site is pressed (finding 549).
 */

const ROWS = 8
const row: CSSProperties = { display: 'block', width: '100%', minHeight: 44, padding: '0.5rem 0.6rem', border: 'none', borderBottom: '1px solid var(--border)', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.875rem', textAlign: 'left', color: 'var(--text-strong)', boxSizing: 'border-box', overflowWrap: 'anywhere' }
const rowNote: CSSProperties = { display: 'block', color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.1rem' }
const choice: CSSProperties = { display: 'block', width: '100%', minHeight: 44, padding: '0.55rem 0.7rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, textAlign: 'left', boxSizing: 'border-box' }
const closeX: CSSProperties = { minWidth: 44, minHeight: 44, margin: '-0.6rem -0.6rem 0 0', border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.15rem', lineHeight: 1, color: 'var(--text-muted)', flexShrink: 0 }
const hint: CSSProperties = { margin: '0.4rem 0', fontSize: '0.75rem', color: 'var(--text-muted)' }
const heldRow: CSSProperties = { cursor: 'default', color: 'var(--text-muted)', borderBottom: 'none' }
const HOLD_ID = 'paper-site-hold'

/** Why a site cannot be taken, said where it was pressed and announced once. It stays until another site is pressed. */
function holdLine(words: string) {
  return (
    <p id={HOLD_ID} role="alert" data-testid="paper-site-hold" style={{ margin: 0, padding: '0 0.6rem 0.55rem', fontSize: '0.8125rem', color: 'var(--text-red-700)', borderBottom: '1px solid var(--border)' }}>
      {words}
    </p>
  )
}

export function PaperSitePicker({
  busy,
  onPick,
  onClose,
  title = PAPER_SITE_WORDS.title,
  lead = PAPER_SITE_WORDS.lead,
  none = { label: PAPER_SITE_WORDS.notForASite, hint: PAPER_SITE_WORDS.notForASiteHint },
  closesOnEscape = false,
  hold = null,
}: {
  /**
   * Why the site just pressed cannot be taken: the caller's words, said under its row for as long as they stand
   * (finding 549). The row is drawn held and a press on it does nothing. Another row can still be pressed.
   */
  hold?: string | null
  /** The window's title. A page that finds papers by address says its own (punch list #456). */
  title?: string
  /** The line under the title. A list that finds by site says its own (punch list #439, the Agreements filter). */
  lead?: string
  /** The first choice, which answers no site: its words. */
  none?: { label: string; hint: string }
  /** The window closes itself on Escape. Left off where the caller owns Escape, as Send a paper does. */
  closesOnEscape?: boolean
  /** True while a pick is being checked against the papers the company holds: the rows wait. */
  busy: boolean
  /** A site, or null for **It is not for a site**. */
  onPick: (site: PaperSite | null) => void
  onClose: () => void
}) {
  const [typed, setTyped] = useState('')
  /** The row pressed last: a hold the caller answers is that row's. */
  const [pressedKey, setPressedKey] = useState<string | null>(null)
  const [list, setList] = useState<AddressOnFile[] | null>(null)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [attempt, setAttempt] = useState(0)

  // Every address on file, read when the window opens. A read that fails says so and offers to read again.
  useEffect(() => {
    let live = true
    setFailure(null)
    readAddresses().then(
      (read) => {
        if (live) setList(addressesOnFile(read.rows, read.developments))
      },
      (e: unknown) => {
        if (live) setFailure(recoveryFailureFromError(e, 'Couldn’t read the addresses on file'))
      },
    )
    return () => {
      live = false
    }
  }, [attempt])

  const isTopmost = useModalStackEntry(closesOnEscape)
  useEffect(() => {
    if (!closesOnEscape) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || busy || !isTopmost()) return
      e.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closesOnEscape, busy, isTopmost, onClose])

  // On a phone the window follows the part of the page that shows. A page pinched larger is left pinned, since what
  // shows is then a corner under two fingers.
  const phone = useMatchMedia(PICKER_PHONE_QUERY)
  const shown = useVisualViewportBox()
  const pinched = typeof window !== 'undefined' && isPagePinched(window.visualViewport?.width, document.documentElement.clientWidth)
  const room = pickerRoom(phone, pinched ? null : visibleBand(shown), typed)

  const typedEnough = typed.trim().replace(/\s/g, '').length >= 3
  const rows = useMemo(() => (list ? onFileMatches(list, typed, ROWS).filter((m) => paperSiteOfEntry(m) != null) : []), [list, typed])

  return (
    <div data-testid="paper-site-backdrop" style={{ position: 'fixed', ...room.place, boxSizing: 'border-box', background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 715, paddingTop: 'var(--app-top-chrome, 0px)' }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={{ background: 'var(--surface)', borderRadius: 8, padding: '1rem 1.1rem', width: 'min(92vw, 460px)', maxHeight: 'min(80vh, 100%)', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxSizing: 'border-box', boxShadow: '0 10px 30px rgba(0,0,0,0.18)' }}
      >
        {/* The head never scrolls: the way out stays on the screen. */}
        <div data-testid="paper-site-head" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem', flexShrink: 0 }}>
          <h3 style={{ margin: 0, fontSize: '1rem', lineHeight: 1.35 }}>{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" style={closeX}>
            ×
          </button>
        </div>
        <div data-testid="paper-site-body" style={{ flex: '1 1 auto', minHeight: 0, overflow: 'auto', margin: '0 -0.3rem', padding: '0 0.3rem 0.15rem' }}>
          {room.lead ? <p style={{ margin: '0.25rem 0 0.6rem', color: 'var(--text-muted)', fontSize: '0.8125rem' }}>{lead}</p> : null}
          {room.none ? (
            <button type="button" style={choice} disabled={busy} onClick={() => onPick(null)}>
              {none.label}
              <span style={{ display: 'block', color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: 400, marginTop: '0.15rem' }}>{none.hint}</span>
            </button>
          ) : null}
          <input
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={PAPER_SITE_WORDS.find}
            aria-label={PAPER_SITE_WORDS.find}
            autoFocus
            style={{ width: '100%', boxSizing: 'border-box', padding: '0.45rem 0.6rem', border: '1px solid var(--border-strong)', borderRadius: 6, fontSize: '0.875rem', background: 'var(--surface)', color: 'var(--text-strong)', margin: '0.6rem 0 0.2rem' }}
          />
          {failure ? <OfflineRetryPanel failure={failure} onRetry={() => setAttempt((n) => n + 1)} surface="paper-site-picker" idempotent /> : null}
          {!failure && list == null ? <p style={hint}>Reading the addresses on file…</p> : null}
          {list != null && !typedEnough ? (
            <p style={hint} data-testid="paper-site-hint">
              {PAPER_SITE_WORDS.typeMore}
            </p>
          ) : null}
          {list != null && typedEnough && rows.length === 0 ? (
            <>
              <EmptyState compact {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'addresses on file', query: typed }), { onPress: () => setTyped('') })} />
              <p style={hint} data-testid="paper-site-hint">
                {PAPER_SITE_WORDS.onFileOnly}
              </p>
            </>
          ) : null}
          {/* The held row is typed out of the list: its reason still stands, over the rows. */}
          {hold && !rows.some((m) => m.key === pressedKey) ? holdLine(hold) : null}
          <div>
            {rows.map((m) => {
              const held = hold != null && hold !== '' && m.key === pressedKey
              return (
                <div key={m.key}>
                  <button
                    type="button"
                    style={{ ...row, ...(busy ? { cursor: 'wait' } : {}), ...(held ? heldRow : {}) }}
                    disabled={busy}
                    aria-disabled={held || undefined}
                    aria-describedby={held ? HOLD_ID : undefined}
                    data-testid="paper-site-row"
                    onClick={() => {
                      // A held row said why under itself: a second press has nothing new to ask.
                      if (held) return
                      const site = paperSiteOfEntry(m)
                      if (!site) return
                      setPressedKey(m.key)
                      onPick(site)
                    }}
                  >
                    {m.address}
                    <span style={rowNote}>{paperSiteRowNote(m)}</span>
                  </button>
                  {held ? holdLine(hold) : null}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export default PaperSitePicker
