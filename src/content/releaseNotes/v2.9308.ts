import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9308',
  date: '2026-12-04',
  title: 'Bids: a bid now shows the hours it took',
  kind: 'feature',
  highlights: [
    'Open a bid, press History, then On the clock. Each line now says the hours on the clock that went to that bid, with a total under the list.',
    'A day on the Office job counts. Its hours are split onto the bids you kept at clock out.',
    'The Labor tab shows a bid’s recorded hours to everyone who can open the bid. People who read wages see the dollars too.',
    'Bid Costs and Pricing read the split, so a bid’s cost to bid now includes its share of office days.',
  ],
}

export default note
