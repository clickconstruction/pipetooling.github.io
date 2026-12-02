/**
 * The Documents page's two rows (the person's pick of 2026-11-30, design C): four tabs, and under the open one its
 * pills, in the second-row style People uses. Twelve tabs in one row read as twelve pages. Each pill is one of the old
 * tabs and draws exactly what that tab drew: this file draws the rows alone, and the page still decides what stands
 * under them. Which id sits under which tab is `src/lib/documentsPageTab.ts`.
 */
import { useEffect, useRef, type CSSProperties } from 'react'
import { pageSubTabStyle, pageTabStyle } from '../../lib/pageTabStyle'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'
import { DOCUMENTS_PILL_LABEL, documentsGroupLanding, documentsGroupShowsPills, type DocumentsPageTab, type DocumentsTabGroup } from '../../lib/documentsPageTab'

export function DocumentsTabRows({
  groups,
  tab,
  phone,
  onPick,
}: {
  /** The tabs this reader is shown, each with the pills they may see (`documentsTabGroupsFor`). */
  groups: readonly DocumentsTabGroup[]
  /** The id the address names. */
  tab: DocumentsPageTab
  /** A phone: every tab and pill stands a fingertip tall. */
  phone: boolean
  onPick: (tab: DocumentsPageTab) => void
}) {
  // An id the reader may not see lights no pill, and the row opens on the first tab they have.
  const open = groups.find((g) => g.tabs.includes(tab)) ?? groups[0] ?? null
  // On a phone each row is one row that slides sideways and never wraps (the owner's go of 2026-12-01), and the lit
  // press is brought into view. A computer's rows wrap as they did.
  const slide: CSSProperties = phone ? { flexWrap: 'nowrap', overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' } : { flexWrap: 'wrap' }
  const still: CSSProperties | null = phone ? { flex: '0 0 auto', whiteSpace: 'nowrap' } : null
  const litTab = useRef<HTMLButtonElement | null>(null)
  const litPill = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (!phone) return
    for (const el of [litTab.current, litPill.current]) el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [phone, tab])
  return (
    <>
      <div data-testid="documents-tabs" style={{ display: 'flex', gap: '0.25rem', marginBottom: '0.5rem', ...slide }}>
        {groups.map((g) => (
          <button key={g.id} ref={g === open ? litTab : undefined} type="button" aria-pressed={g === open} style={{ ...pageTabStyle(g === open, phone), ...still }} onClick={() => onPick(documentsGroupLanding(g, tab))}>
            {g.label}
          </button>
        ))}
      </div>
      {open && documentsGroupShowsPills(open) ? (
        <div data-testid="documents-pills" role="group" aria-label={open.label} style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.75rem', ...slide }}>
          {open.tabs.map((id) => (
            <button
              key={id}
              ref={id === tab ? litPill : undefined}
              type="button"
              aria-pressed={id === tab}
              style={{ ...pageSubTabStyle(id === tab), ...(phone ? { minHeight: PHONE_PRESS_MIN_HEIGHT, boxSizing: 'border-box' as const } : null), ...still }}
              onClick={() => onPick(id)}
            >
              {DOCUMENTS_PILL_LABEL[id]}
            </button>
          ))}
        </div>
      ) : null}
    </>
  )
}

export default DocumentsTabRows
