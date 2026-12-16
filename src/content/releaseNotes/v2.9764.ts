import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9764',
  date: '2026-12-14',
  title: 'Retry just the lines that did not save in Procure',
  kind: 'feature',
  highlights: [
    'When you mark several lines ordered or delivered, Procure shows how many saved and leaves the others ticked.',
    'Retry skips missing lines. Refresh the log to check for them without losing the original settings. Review changed orders or dates before marking a delivery.',
    'Pick one Materials purchase order for a group or the lines you ticked. Keep the supplier’s number in the PO box. A different existing link stays on hold.',
    'Set on counts only lines that can take every change. It continues past a refusal. Retry uses the original details on unfinished lines and skips saved parts.',
  ],
}

export default note
