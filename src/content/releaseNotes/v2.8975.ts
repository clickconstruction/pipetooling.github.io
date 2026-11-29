import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8975',
  date: '2026-11-29',
  title: 'A half-filled form is not emptied by a new version',
  kind: 'fix',
  highlights: [
    'A vendor filling in a form by link keeps their ticks and picked dates when a new version arrives. The app no longer reloads that page by itself while it holds an answer.',
    'The “new version” Reload now asks first when a form holds answers that are not typed words. It says “Reloading clears your answers on this page.”',
    'Typed words were already kept. This covers ticks, picked dates and a drawn signature.',
  ],
}

export default note
