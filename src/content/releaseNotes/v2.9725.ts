import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9725',
  date: '2026-12-13',
  title: 'Procure: pick the purchase order a line came on, so its load lands in Unsorted',
  kind: 'feature',
  highlights: [
    'A line of the procurement log has a new pick, Purchase order, beside its PO box. Open a line’s dates to find it.',
    'Pick the Materials purchase order the part came on. When the crew says All of it is here, that order’s parts land in the job’s Unsorted place.',
    'The PO box stays for the supply house’s own number. A picked order wins over what is typed there.',
    'The pick lists the newest 200 purchase orders you can open, and marks a draft.',
  ],
}

export default note
