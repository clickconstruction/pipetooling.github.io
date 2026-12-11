/**
 * A marked copy on its note of the job's thread (punch list #497, PR 2): the picture that shows where, *marked*, and
 * **See it as taken**. A press on the picture opens it full size in the photo viewer, and **See it as taken** opens
 * the photo with no drawing in the same viewer, so the proof is one press from the drawing. The note's words are the
 * thread's own, above this.
 */
import { useMemo, useState, type CSSProperties } from 'react'
import { UploadedPhotoTile } from '../documents/UploadedPhotoTile'
import { UploadedPhotoViewer } from '../documents/UploadedPhotoViewer'
import { MARK_WORDS } from '../../lib/photos/photoMarks'
import { captionWords } from '../../lib/photos/uploadedPhotos'
import { supabaseUploadedPhotosIo, type UploadedPhotosIo } from '../../lib/photos/uploadedPhotosIo'
import type { MarkedPhotoOnNote as MarkedPhoto } from '../../lib/photos/markedPhotoNotesIo'

const TILE = 104
const wrap: CSSProperties = { display: 'flex', gap: '0.6rem', alignItems: 'flex-end', flexWrap: 'wrap', marginTop: 6 }
const tilePress: CSSProperties = { padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', display: 'block', borderRadius: 8 }
const chip: CSSProperties = { display: 'inline-block', padding: '0.05rem 0.45rem', borderRadius: 999, background: 'var(--bg-blue-tint)', color: 'var(--text-blue-700)', fontWeight: 700, fontSize: '0.75rem' }
const quiet: CSSProperties = { padding: 0, border: 'none', background: 'transparent', color: 'var(--text-link)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.8125rem', fontWeight: 600, minHeight: 32, textAlign: 'left' }

export function MarkedPhotoOnNote({ photo, io: ioProp }: { photo: MarkedPhoto; io?: UploadedPhotosIo }) {
  const io = useMemo(() => ioProp ?? supabaseUploadedPhotosIo(), [ioProp])
  const rows = useMemo(() => (photo.taken ? [photo.copy, photo.taken] : [photo.copy]), [photo])
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div style={wrap} data-marked-photo-note={photo.copy.id}>
      <button type="button" style={tilePress} onClick={() => setOpen(0)} aria-label={`${captionWords(photo.copy)}: open the marked photo`}>
        <UploadedPhotoTile row={photo.copy} io={io} size={TILE} />
      </button>
      <span style={{ display: 'grid', gap: 2, justifyItems: 'start' }}>
        <span style={chip}>{MARK_WORDS.marked}</span>
        {photo.taken ? (
          <button type="button" style={quiet} onClick={() => setOpen(1)} data-see-as-taken="">
            {MARK_WORDS.asTaken}
          </button>
        ) : null}
      </span>
      {open != null && rows[open] ? (
        <UploadedPhotoViewer rows={rows} index={open} io={io} onIndex={setOpen} onClose={() => setOpen(null)} onJob={null} onSource={null} onPerson={null} titleOf={(row) => captionWords(row)} />
      ) : null}
    </div>
  )
}

export default MarkedPhotoOnNote
