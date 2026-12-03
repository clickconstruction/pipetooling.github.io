import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9210',
  date: '2026-12-02',
  title: 'The app can now be checked on an Android phone’s screen, the way it is checked on an iPhone’s',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'A developer’s tool now drives a test Android phone on a computer. It opens a page, looks at it, taps, types, turns the screen and reads the page’s error log.',
    'The test phone is shaped like a Galaxy S23+ on Android 17. It runs Google’s Android, so anything Samsung adds still needs a real phone.',
  ],
}

export default note
