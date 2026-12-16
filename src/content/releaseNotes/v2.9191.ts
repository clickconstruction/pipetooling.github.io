import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9191',
  date: '2026-12-02',
  title: 'Takeoffs: a list of the fixtures whose bundle price is not in use',
  kind: 'feature',
  highlights: [
    'A bid’s Takeoffs tab now says when fixtures have a bundle price that is not in use. Their part lines match an assembly a supply house has quoted whole.',
    'Open the list to see each fixture with what its part lines add up to beside the house’s price. Press Use with the price to put one bundle line in place of the part lines.',
    'One press takes every fixture that has a single bundle price. A fixture two supply houses quote is held, and you pick its price on its own row.',
    'Nothing changes until you press. A sent bid shows the figures only, until Revise is pressed on Pricing.',
  ],
}

export default note
