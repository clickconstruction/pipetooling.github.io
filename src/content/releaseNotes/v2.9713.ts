import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9713',
  date: '2026-12-11',
  title: 'Job photos: an opened photo says when it was taken, and how sure that is',
  kind: 'feature',
  highlights: [
    'An opened job photo or report photo has a new line, Proof. It reads like Taken Tue Dec 8 at 2:41 pm, on the job’s lot.',
    'Under it the line says where the time came from: the camera’s own time, or the moment the picture reached the app.',
    'A screenshot or a forwarded picture reads Received, with its small line in amber, since it carried no time of its own.',
    'A photo added before today says the app did not yet keep where its time came from.',
  ],
}

export default note
