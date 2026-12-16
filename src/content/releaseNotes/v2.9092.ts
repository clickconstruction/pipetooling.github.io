import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9092',
  date: '2026-11-30',
  title: 'Release of record: the grey buttons say when they open',
  kind: 'fix',
  highlights: [
    'While a check has not cleared, Print for notarization, Download PDF and Save release record are grey. Nothing beside them said why.',
    'A line under them now names the day they open, such as "Print, download and save open Dec 2, once the check clears."',
    'The top of the Lien window no longer says to file the release while it waits. It reads "Paid. The release waits for the check to clear Dec 2." and "Waiting on the bank".',
    'Who may release before a check clears has not changed: a leader, a controller or a dev.',
  ],
}

export default note
