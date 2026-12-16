// @vitest-environment jsdom
/**
 * A photo's proof line (punch list #496, step 2): the line an opened job photo or report photo draws. It reads
 * the photo's own row and the job's point, and says the sentence and where its facts came from. Every name and
 * place here is made up.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { appTzWallTimeMs } from '../../utils/dateUtils'
import type { PhotoProofRow } from '../../lib/photos/photoFacts'
import type { PhotoProofIo } from '../../lib/photos/photoTakenPointIo'
import { PhotoProofLine } from './PhotoProofLine'

const JOB = { lat: 39.0, lng: -95.0 }
const TAKEN = new Date(appTzWallTimeMs('2026-12-08', 14, 41)).toISOString()
const REACHED = new Date(appTzWallTimeMs('2026-12-09', 8, 2)).toISOString()

const asked = { rows: [] as string[], grounds: [] as Array<string | null> }

function io(rows: Record<string, PhotoProofRow | null>, jobPoint: { lat: number; lng: number } | null = JOB): PhotoProofIo {
  return {
    row: (source, id) => {
      asked.rows.push(`${source}:${id}`)
      return Promise.resolve(rows[id] ?? null)
    },
    ground: (jobId) => {
      asked.grounds.push(jobId)
      return Promise.resolve({ jobPoint, offLotMiles: 0.25 })
    },
  }
}

const line = () => document.querySelector('[data-photo-proof]') as HTMLElement | null
const label = {}

afterEach(() => {
  cleanup()
  asked.rows = []
  asked.grounds = []
})

describe('PhotoProofLine', () => {
  it('says the camera’s own time and the lot, and who took it', async () => {
    const reads = io({ p1: { taken_at_from: 'file', created_at: TAKEN, taken_lat: 39.0005, taken_lng: -95.0, taken_accuracy_m: 6 } })
    render(<ul><PhotoProofLine source="job" id="p1" jobId="job-1" takenAt={TAKEN} byName="Marco Ellison" labelStyle={label} io={reads} /></ul>)
    await waitFor(() => expect(line()).not.toBeNull())
    expect(line()!.dataset.photoProof).toBe('strong')
    expect(line()!.textContent).toMatch(/^ProofTaken Tue Dec 8(, 2026)? at 2:41 pm, on the job’s lot\.The camera’s own time and place · by Marco Ellison$/)
    // The time is a value of its own, drawn apart from the words.
    expect(line()!.querySelector('[data-value="worked-out"]')?.textContent).toMatch(/^Tue Dec 8(, 2026)? at 2:41 pm$/)
    expect(asked).toEqual({ rows: ['job:p1'], grounds: ['job-1'] })
  })

  it('says Received in amber for a picture with no time of its own, at the moment its row was made', async () => {
    const reads = io({ r1: { taken_at_from: 'upload', created_at: REACHED, taken_lat: null, taken_lng: null } })
    render(<ul><PhotoProofLine source="report" id="r1" jobId="job-1" takenAt={TAKEN} byName="Marco Ellison" labelStyle={label} io={reads} /></ul>)
    await waitFor(() => expect(line()).not.toBeNull())
    expect(line()!.dataset.photoProof).toBe('weak')
    expect(line()!.textContent).toMatch(/^ProofReceived Wed Dec 9(, 2026)? at 8:02 am\.The photo carried no time and no place\. This is when it reached us\.sent by Marco Ellison$/)
    expect((line()!.querySelector('[data-photo-proof-source]') as HTMLElement).style.color).toBe('var(--text-amber-800)')
  })

  it('claims nothing of the time on a photo from before the app kept which', async () => {
    const reads = io({ p1: { taken_at_from: null, created_at: TAKEN, taken_lat: null, taken_lng: null } }, null)
    render(<ul><PhotoProofLine source="job" id="p1" jobId="job-1" takenAt={TAKEN} byName="" labelStyle={label} io={reads} /></ul>)
    await waitFor(() => expect(line()).not.toBeNull())
    expect(line()!.dataset.photoProof).toBe('unknown')
    expect(line()!.textContent).toMatch(/at 2:41 pm\.This photo is from before the app kept where a time came from\. No place was kept\.$/)
  })

  it('draws nothing for a row that cannot be read, and asks nothing for a photo of another kind', async () => {
    const reads = io({})
    const view = render(<ul><PhotoProofLine source="job" id="gone" jobId="job-1" takenAt={TAKEN} byName="Marco Ellison" labelStyle={label} io={reads} /></ul>)
    await waitFor(() => expect(asked.rows).toEqual(['job:gone']))
    expect(line()).toBeNull()
    view.rerender(<ul><PhotoProofLine source="box" id="b1" jobId="job-1" takenAt={TAKEN} byName="Marco Ellison" labelStyle={label} io={reads} /></ul>)
    view.rerender(<ul><PhotoProofLine source="message" id="m1" jobId={null} takenAt={TAKEN} byName="Marco Ellison" labelStyle={label} io={reads} /></ul>)
    expect(line()).toBeNull()
    expect(asked.rows).toEqual(['job:gone'])
  })

  it('reads the job’s ground once while its photos are paged through, and never shows one photo’s line on the next', async () => {
    const reads = io({
      p1: { taken_at_from: 'file', created_at: TAKEN, taken_lat: 39.0005, taken_lng: -95.0, taken_accuracy_m: 6 },
      p2: { taken_at_from: 'upload', created_at: REACHED, taken_lat: null, taken_lng: null },
    })
    const view = render(<ul><PhotoProofLine source="job" id="p1" jobId="job-1" takenAt={TAKEN} byName="" labelStyle={label} io={reads} /></ul>)
    await waitFor(() => expect(line()?.dataset.photoProof).toBe('strong'))
    view.rerender(<ul><PhotoProofLine source="job" id="p2" jobId="job-1" takenAt={REACHED} byName="" labelStyle={label} io={reads} /></ul>)
    // Until the second photo's own row is read, nothing is said of it.
    expect(line()).toBeNull()
    await waitFor(() => expect(line()?.dataset.photoProof).toBe('weak'))
    expect(asked.grounds).toEqual(['job-1'])
  })
})
