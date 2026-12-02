import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9151',
  date: '2026-12-02',
  title: 'Payroll → Balances: the header is one line',
  kind: 'feature',
  highlights: [
    'On People → Pay → Payroll the switch between Pay run, Balances and Payments stands at the left, right under the Pay tabs. Its lit part is the page’s name.',
    'On Balances the list starts under that one line. The title and the two lines of description no longer stand over it.',
    'A question mark at the right edge opens those words: what the page shows, and that + means we owe them and − means they owe us. A second press or Escape shuts it.',
    'The day pay is counted from reads as four words and the day. The day is a press that opens Offsets, where it is changed.',
  ],
}

export default note
