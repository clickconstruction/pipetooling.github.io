import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8775',
  date: '2026-11-28',
  title: 'Bids → Pricing: a door to Pricing rules beside the bid',
  kind: 'feature',
  highlights: [
    'On Bids → Pricing, a bid’s Workbench now has a press named Pricing rules, with the price list version in force beside it. It opens the same window the Bid Board opens, and the same people may edit.',
    'On a bid with difficulty lines, the press is the price list version inside the difficulty fold.',
    'The fold names the version the bid was priced under. It used to name the newest version, also on a bid priced under an older one.',
    'Saving a new version with a bid open changes nothing on that bid. Its lines stay until someone presses Read the new rating in.',
  ],
}

export default note
