import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8811',
  date: '2026-11-29',
  title: 'Secrecy on this site: only secrecy agreements can be picked',
  kind: 'feature',
  highlights: [
    'The Turn on panel of Secrecy on this site now lists only the papers ticked Secrecy agreement in the Contract library. A lien waiver or a tax form can no longer be picked there.',
    'With no paper ticked, the panel says so. Press Open the Contract library, tick Secrecy agreement on the paper, and close the window. The panel lists it.',
    'A paper kept from Build one from settings is ticked by itself.',
    'A job’s own Add a paper and Send a paper still list every paper.',
  ],
}

export default note
