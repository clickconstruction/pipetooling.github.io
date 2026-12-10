import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9686',
  date: '2026-12-10',
  title: 'My numbers: five more numbers have tiles',
  kind: 'feature',
  highlights: [
    'My numbers on the Dashboard now draws Bids sent, Crew in use, Field contribution, Milestones made and Done as planned (punch list #506).',
    'Each tile says which way its number moved: Bids sent against four weeks earlier, Crew in use against the week before, the two schedule numbers against last quarter.',
    'Field contribution reads in the Bridge’s short form. It turns grey and says how many hours wait while a closed week waits on approval.',
    'A press opens the page the number comes from: the Bid Board, Utilization, the Bridge or GC projects.',
  ],
}

export default note
