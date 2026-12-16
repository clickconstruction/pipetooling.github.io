/**
 * A photo's proof line (punch list #496, step 2): one sentence of when and where an opened photo was taken,
 * and the small line under it that says where those facts came from.
 *
 *   Taken Tue Dec 8 at 2:41 pm, on the job's lot.
 *   The camera's own time and place · by Marco Ellison
 *
 * A picture with no time of its own reads *Received*, and its small line says so in amber. The words and the
 * rules are the kernel's, `lib/photos/photoFacts.ts`. This file reads the photo's own row when it is opened,
 * and the job's saved point once for the job's photos.
 *
 * It draws a line of the viewer's facts list, or nothing: a photo of a kind whose row keeps none of this, a row
 * that is still being read, or a read that failed.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { OFF_LOT_MILES_DEFAULT } from '../../lib/clock/pressPlace'
import { photoFactsSmallLines, photoKeepsProof, photoProofOfRow, type PhotoProofRow } from '../../lib/photos/photoFacts'
import { supabasePhotoProofIo, type PhotoProofGround, type PhotoProofIo } from '../../lib/photos/photoTakenPointIo'

type Props = {
  /** Which list the photo came from (`uploaded_photos.source`). Only a job photo and a report photo draw. */
  source: string
  id: string
  jobId: string | null
  takenAt: string
  byName: string | null
  /** The viewer's own look for a fact's label, so the line sits in its list as one more fact. */
  labelStyle: CSSProperties
  /** The reads; the app's unless a test hands its own. */
  io?: PhotoProofIo
}

const small: CSSProperties = { display: 'block', fontSize: '0.8125rem', color: 'var(--text-muted)' }

export function PhotoProofLine({ source, id, jobId, takenAt, byName, labelStyle, io = supabasePhotoProofIo }: Props) {
  const keeps = photoKeepsProof(source)
  const [read, setRead] = useState<{ key: string; row: PhotoProofRow | null } | null>(null)
  const [ground, setGround] = useState<{ jobId: string | null; ground: PhotoProofGround } | null>(null)
  const key = `${source}:${id}`

  useEffect(() => {
    if (!photoKeepsProof(source)) return
    let gone = false
    void io.row(source, id).then(
      (row) => {
        if (!gone) setRead({ key: `${source}:${id}`, row })
      },
      () => {
        if (!gone) setRead({ key: `${source}:${id}`, row: null })
      },
    )
    return () => {
      gone = true
    }
  }, [source, id, io])

  // The job's point and the lot's reach: once for a job, however many of its photos are paged through.
  useEffect(() => {
    if (!keeps) return
    let gone = false
    void io.ground(jobId).then(
      (g) => {
        if (!gone) setGround({ jobId, ground: g })
      },
      () => {
        // No ground: the place is not measured, and the line still says the time.
        if (!gone) setGround({ jobId, ground: { jobPoint: null, offLotMiles: OFF_LOT_MILES_DEFAULT } })
      },
    )
    return () => {
      gone = true
    }
  }, [keeps, jobId, io])

  // A row read for the photo before this one says nothing of this one.
  const row = read && read.key === key ? read.row : null
  const measured = ground && ground.jobId === jobId ? ground.ground : null
  // The line waits for the ground too, so a place never appears in a sentence a moment after it was read.
  if (!keeps || !row || !measured) return null
  const facts = photoProofOfRow({ source, takenAt, byName, row, jobPoint: measured.jobPoint, offLotMiles: measured.offLotMiles, nowMs: Date.now() })
  if (!facts) return null
  const [first, ...rest] = photoFactsSmallLines(facts)

  return (
    <li data-photo-proof={facts.proof}>
      <span style={labelStyle}>Proof</span>
      <span style={{ color: 'var(--text-strong)' }}>
        <ValueSentence text={facts.sentence} />
      </span>
      <span data-photo-proof-source style={{ ...small, ...(facts.proof === 'weak' ? { color: 'var(--text-amber-800)', fontWeight: 600 } : null) }}>
        {first}
      </span>
      {rest.map((line) => (
        <span key={line} style={small}>
          {line}
        </span>
      ))}
    </li>
  )
}

export default PhotoProofLine
