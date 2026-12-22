import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9864',
  date: '2026-12-22',
  title: 'A version you never sent stays open beside the one that went out',
  kind: 'feature',
  highlights: [
    'On a bid with versions, the lock after a send now belongs to each version. A version that went out stays locked. A version you never sent is open, so a rebid can be priced beside the bid that went out.',
    'The open version says so on the Pricing header: This version has not been sent. The same line says what did go out, and on what day.',
    'Revise… unlocks only the version you are on. The other versions stay locked, and the lock chip and its note name the version they mean.',
    'Takeoffs and the Cover Letter follow the same rule. A bid with no versions is locked after a send as before.',
  ],
}

export default note
