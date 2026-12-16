import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9764',
  date: '2026-12-14',
  title: 'Retry just the lines that did not save in Procure',
  kind: 'feature',
  highlights: [
    'When you mark several lines ordered or delivered, Procure shows how many saved and leaves the others ticked.',
    'Retry skips missing lines and names them so you can check the log. Review changed orders or dates before marking a delivery.',
    'Pick one Materials purchase order for a group or the lines you ticked. Keep the supplier’s number in the PO box.',
    'If a line already links to a different order, Procure asks you to check it and continues with the other lines.',
  ],
}

export default note
