/**
 * The paper a customer sees (punch list #461, step 2): each part on a site with its count and our price, adding up
 * to the site's Ledger value. It opens from **Print materials at our price** on the site's screen (Jobs → Materials →
 * the site), beside **Print the material location report**, for the readers of the money alone (the owner's call of
 * 2026-12-02).
 *
 * The window draws the paper as it prints. What the paper holds back is told to the office over it and never on
 * it. **Print** prints the paper as a page of its own and keeps its copy under Sent copies: a print counts as a
 * send. The lines, the total and every word are `lib/materials/ourPricePaper.ts`.
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Money } from '../Money'
import {
  OUR_PRICE_BLOCKED_PRINT_WORDS,
  OUR_PRICE_HEADS,
  OUR_PRICE_KEPT_WORDS,
  OUR_PRICE_LEAD,
  OUR_PRICE_PRINT_LABEL,
  OUR_PRICE_SENT_KIND,
  OUR_PRICE_TITLE,
  OUR_PRICE_TOTAL_WORDS,
  ourPriceAsOfWords,
  ourPriceCountWords,
  ourPriceHeldWords,
  ourPricePaperHtml,
  ourPriceSentTitle,
  type OurPricePaper,
} from '../../lib/materials/ourPricePaper'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { printAndFile } from '../../lib/sent/sentCopiesIo'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'

const BLUE = '#2563eb'
const btn: CSSProperties = { minHeight: 36, padding: '0 0.75rem', borderRadius: 8, borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }
const btnPrimary: CSSProperties = { ...btn, background: BLUE, borderColor: BLUE, color: '#fff' }
const btnDead: CSSProperties = { ...btn, background: DEAD_PRESS_FILL, borderColor: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'not-allowed' }
const muted: CSSProperties = { margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }
/** The paper's own rule, dark on white: a printed page has no theme. */
const RULE = 'var(--text-strong)'
const th: CSSProperties = { textAlign: 'left', fontSize: '0.62rem', letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-700)', padding: '4px 6px', borderBottom: `1.5px solid ${RULE}` }
const td: CSSProperties = { padding: '5px 6px', borderBottom: '1px solid var(--border)', verticalAlign: 'top', overflowWrap: 'anywhere' }
const num: CSSProperties = { textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }

type Props = {
  site: { id: string; name: string }
  /** The paper, or null when it cannot be drawn: `blocked` then says why. */
  paper: OurPricePaper | null
  /** Why there is no paper, with what fills it. */
  blocked: string | null
  todayYmd: string
  onClose: () => void
  /** Prints a page and files its copy. False when the print window was blocked. A smoke hands a spy. */
  print?: typeof printAndFile
}

export default function OurPricePaperModal({ site, paper, blocked, todayYmd, onClose, print = printAndFile }: Props) {
  /** What the last press of Print did: a copy kept, or the window blocked. */
  const [printed, setPrinted] = useState<'kept' | 'blocked' | null>(null)
  const held = useMemo(() => (paper ? ourPriceHeldWords(paper.held) : []), [paper])

  // Escape closes the window; a window opened over it keeps the press for itself.
  const isTopmost = useModalStackEntry()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !isTopmost()) return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, isTopmost])

  // The page that prints is the page on the screen, as a document of its own, and its copy is kept.
  const printPaper = () => {
    if (!paper) return
    const went = print(ourPricePaperHtml({ paper, siteName: site.name, todayYmd }), { kind: OUR_PRICE_SENT_KIND, title: ourPriceSentTitle(site.name), source: { table: 'developments', id: site.id } })
    setPrinted(went ? 'kept' : 'blocked')
  }

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem' }} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={OUR_PRICE_TITLE} data-testid="our-price-window" style={{ background: 'var(--surface)', color: 'var(--text-strong)', borderRadius: 10, width: 'min(720px, 100%)', maxHeight: 'min(92vh, 100%)', overflow: 'auto', padding: '1rem 1.25rem', boxShadow: '0 12px 32px rgba(0,0,0,0.3)', display: 'grid', gap: '0.75rem' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem', flex: '1 1 auto', minWidth: 0 }}>
            {OUR_PRICE_TITLE} · {site.name}
          </h2>
          <button type="button" style={{ ...(paper ? btnPrimary : btnDead), flex: '0 0 auto' }} disabled={!paper} onClick={printPaper} data-testid="our-price-print">
            {OUR_PRICE_PRINT_LABEL}
          </button>
          <button type="button" style={{ ...btn, flex: '0 0 auto' }} onClick={onClose}>
            Close
          </button>
        </div>
        <p style={muted}>{OUR_PRICE_LEAD}</p>
        {printed ? (
          <p role="status" style={{ ...muted, color: printed === 'kept' ? 'var(--text-green-700)' : 'var(--text-red-700)' }} data-testid="our-price-printed">
            {printed === 'kept' ? OUR_PRICE_KEPT_WORDS : OUR_PRICE_BLOCKED_PRINT_WORDS}
          </p>
        ) : null}
        {held.length > 0 ? (
          <ul style={{ ...muted, paddingLeft: '1.1rem', display: 'grid', gap: 2 }} aria-label="Not on this paper" data-testid="our-price-held">
            {held.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
        {paper ? (
          <section aria-label="The paper" data-testid="our-price-paper" data-theme="light" style={{ background: 'var(--surface)', color: 'var(--text-strong)', border: '1px solid var(--border)', borderRadius: 8, padding: '1rem 1.1rem', fontSize: '0.82rem', lineHeight: 1.4 }}>
            <h3 style={{ margin: '0 0 2px', fontSize: '1.05rem' }}>{OUR_PRICE_TITLE}</h3>
            <p style={{ margin: 0 }}>{site.name}</p>
            <p style={{ margin: 0, color: 'var(--text-700)' }}>{ourPriceCountWords(paper)}</p>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '0.75rem' }}>
              <thead>
                <tr>
                  <th style={th}>{OUR_PRICE_HEADS.part}</th>
                  <th style={{ ...th, ...num }}>{OUR_PRICE_HEADS.pieces}</th>
                  <th style={{ ...th, ...num }}>{OUR_PRICE_HEADS.ourPrice}</th>
                </tr>
              </thead>
              <tbody>
                {paper.lines.map((l) => (
                  <tr key={l.key} data-testid="our-price-line">
                    <td style={td}>{l.name}</td>
                    <td style={{ ...td, ...num }}>{l.pieces.toLocaleString('en-US')}</td>
                    <td style={{ ...td, ...num }}>
                      <Money amount={l.ourPrice} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2} style={{ ...td, borderBottom: 'none', borderTop: `1.5px solid ${RULE}`, fontWeight: 700 }}>
                    {OUR_PRICE_TOTAL_WORDS}
                  </td>
                  <td style={{ ...td, ...num, borderBottom: 'none', borderTop: `1.5px solid ${RULE}`, fontWeight: 700 }}>
                    <Money amount={paper.total} data-testid="our-price-total" />
                  </td>
                </tr>
              </tfoot>
            </table>
            <p style={{ margin: '0.9rem 0 0', color: 'var(--text-700)' }}>{ourPriceAsOfWords(todayYmd)}</p>
          </section>
        ) : (
          <p style={{ margin: 0, fontSize: '0.9rem' }} data-testid="our-price-blocked">
            {blocked ?? 'This paper cannot be drawn yet.'}
          </p>
        )}
      </div>
    </div>,
    document.body,
  )
}
