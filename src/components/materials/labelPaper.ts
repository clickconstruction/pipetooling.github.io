import { LETTER_PRINTABLE_PX } from '../../lib/printRoot'
import { paperLabelPlan } from '../../lib/materials/labels'

// Give beforeprint the same table widths and line breaks as Letter paper,
// even when the dialog on screen is narrower or print media is not active yet.
const layout = (prefix: string) => `
  ${prefix} .on-site-label { overflow-wrap: anywhere; }
  ${prefix} .on-site-label table { table-layout: fixed; }
  ${prefix} .on-site-label-described { padding-block: 0.375rem !important; row-gap: 0.2rem !important; }
  ${prefix} .on-site-label-described .on-site-label-heading { line-height: 1.15; }
`
export const paperLayout = `${layout('.on-site-label-measure')} @media print {
  ${layout('.on-site-labels-list')}
  .on-site-labels-warning { display: block !important; }
  .on-site-labels-warning + .on-site-labels-list { display: none !important; }
}`

export function measuredSheets(list: HTMLElement) {
  const sample = list.cloneNode(true) as HTMLElement
  sample.className = 'on-site-label-measure'
  sample.setAttribute('aria-hidden', 'true')
  Object.assign(sample.style, { width: LETTER_PRINTABLE_PX.width + 'px', position: 'fixed', left: '-200vw', top: '0', visibility: 'hidden', display: 'block' })
  list.after(sample)
  try {
    return paperLabelPlan(Array.from(sample.querySelectorAll<HTMLElement>('.on-site-label'), sheet => {
      const rows = Array.from(sheet.querySelectorAll<HTMLTableRowElement>('tbody tr'))
      const heights = rows.map(row => row.getBoundingClientRect().height)
      const filled = rows.filter(row => row.cells[1]?.textContent).length
      const overhead = sheet.getBoundingClientRect().height - heights.reduce((sum, height) => sum + height, 0)
      const available = LETTER_PRINTABLE_PX.height - overhead
      return { id: sheet.dataset.id!, label: sheet.dataset.label ?? '', heights, filled, available }
    }))
  } finally {
    sample.remove()
  }
}
