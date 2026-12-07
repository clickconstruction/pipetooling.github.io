import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9448',
  date: '2026-12-07',
  title: 'Where is it?: the sheet says it is looking, and a phone with location off gets the steps',
  kind: 'fix',
  highlights: [
    'On a box’s Where is it? sheet, Show where I am now reads Finding you… until the phone answers. Before, the sheet said nothing for up to 20 seconds.',
    'When no reading comes, the sheet says the app keeps looking while it is open. It no longer says Try again where there is no such press.',
    'With location off for the app, I found it, Show where I am, Use my location and Pin it here now list the steps that turn it on, for your phone.',
    'A phone that is unsure and reads close to the pin now says You may be at the pin, in place of a count of feet it cannot know.',
  ],
}

export default note
