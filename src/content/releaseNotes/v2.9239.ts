import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9239',
  date: '2026-12-02',
  title: 'Lien releases: the run and Payoffs no longer overwrite a fact kept elsewhere',
  kind: 'fix',
  highlights: [
    'Keeping a notary’s day or the copies’ day wrote back every fact the screen had read when it opened.',
    'A fact kept on another screen in the meantime could be lost, like the county’s instrument number.',
    'The run, Payoffs and the returned check’s mark now read each release fresh and change their own fact alone.',
    'A release voided on another screen takes no change, and its line says so.',
  ],
}

export default note
