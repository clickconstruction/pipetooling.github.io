import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9695',
  date: '2026-12-10',
  title: 'Under the hood: a Dashboard read that ended late no longer fails our checks',
  kind: 'infra',
  highlights: [
    'The Needs you line for today’s texts could finish its read after its screen was gone. Nothing showed on screen, but our automatic checks sometimes failed for no fault of the change being checked.',
    'The read now sets nothing once its screen is gone. Nothing changes on any page.',
  ],
}

export default note
