import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9642',
  date: '2026-12-09',
  title: 'Materials has a Deliveries tab: every job’s loads by day, with the late one first',
  kind: 'feature',
  highlights: [
    'Materials has a new tab under Track, Deliveries, for the office and estimators (punch list #502). It lists every job’s loads by the day each is due.',
    'Needs a call is first: a load whose day has passed, or one due today that holds work starting the next working day. Call the rep dials the supply house’s rep, or the row says no rep is on file.',
    'The day a load is due can be changed right on its row. A load with no day yet has Set the day.',
    'The list reads the deliveries on GC schedules and the ordered lines on a bid’s order log. There is nothing new to keep.',
  ],
}

export default note
