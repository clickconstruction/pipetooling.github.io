import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9132',
  date: '2026-11-30',
  title: 'Open the PDF: the new tab says the PDF is coming',
  kind: 'fix',
  highlights: [
    'Open the PDF on a signed paper opens a new tab at once and fills it when the PDF is ready. Until then the tab was white, with an empty address bar. On a phone that read as a press that had gone nowhere.',
    'The tab now reads "Opening the PDF…" and says it can take a few seconds. It changes by itself when the PDF is ready.',
  ],
}

export default note
