import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9886',
  date: '2026-12-25',
  title: 'The Subs Ledger checks against the bank on a phone',
  kind: 'feature',
  highlights: [
    'On a phone, each payment on the Subs Ledger has a **Checked against the bank** box on its card. A ticked box says the day and who ticked it.',
    '**Find bank lines** is on a phone now. A payment with a bank line that fits gets a picker on its card, and a matched one has **Undo**.',
    'A card also says its sending number and what is left on the sheet.',
    'This is the same on Jobs → Subs → Ledger and People → Subs → Ledger. A desk is as it was.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
