import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9696',
  date: '2026-12-10',
  title: 'Deliveries and the Parts Book: three small faults from the walk',
  kind: 'fix',
  highlights: [
    'Take it off on a schedule’s wait now asks first. The window says what stops waiting on it, and that a delivery’s arrival goes with it when someone on site already said the load came.',
    'After All of it is here, the sheet says work is free to start only where the load held work. A load that held none reads “It is marked in. No work was waiting on it.”',
    'In the Parts Book with Load all on, a search that finds nothing names what you typed and offers Clear the search. Before, it read “No parts match the filters” with no filter set.',
  ],
}

export default note
