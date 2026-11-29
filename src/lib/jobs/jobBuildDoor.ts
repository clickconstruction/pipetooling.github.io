/**
 * **Build one from settings**, under a job's own list of papers (punch list #439, the person's call of 2026-11-29:
 * "that looks good, please build it", to a button that opens the NDA builder from a job's Documents tab).
 *
 * A paper built from settings was already a row of that list, with small words that said so. Nothing named the
 * builder, and with no such paper in the library there was no word of it at all. The door says what the press does
 * for the library as it stands: open the one built paper's settings for this job, ask which of several, say that the
 * job has it already, or say there is nothing to build from yet. Pure.
 */
import type { BookPaperRow, PickablePaper } from './jobPapers'

export const JOB_BUILD_DOOR_WORDS = {
  notHere: 'Is the paper not here?',
  open: 'Build one from settings',
  title: 'Build a paper from settings',
  pick: 'Which paper is it built from?',
  /** With nothing to build from: the road that works today, for a job. */
  byHand: 'To require a paper on this job today, write it by hand. Close this window and press Open the Contract library.',
} as const

export type JobBuildPaper = { bookDocumentId: string; paperName: string }

export type JobBuildDoor = { kind: 'open'; paper: JobBuildPaper } | { kind: 'choose'; papers: JobBuildPaper[] } | { kind: 'on-job'; names: string[] } | { kind: 'none' }

/**
 * What the press does. `pickable` is the list as the job draws it, without the papers the job already requires.
 * `book` is the whole library, which says whether a built paper exists at all.
 */
export function jobBuildDoor(book: ReadonlyArray<BookPaperRow>, pickable: ReadonlyArray<PickablePaper>): JobBuildDoor {
  const toPick = pickable.filter((p) => p.built && p.hasWords).map((p) => ({ bookDocumentId: p.bookDocumentId, paperName: p.paperName }))
  if (toPick.length === 1) return { kind: 'open', paper: toPick[0]! }
  if (toPick.length > 1) return { kind: 'choose', papers: toPick }
  const built = [...new Set(book.filter((d) => d.settings_def != null && d.audience !== 'customer' && !d.flow_kind).map((d) => d.document_name.trim()).filter(Boolean))]
  return built.length > 0 ? { kind: 'on-job', names: built } : { kind: 'none' }
}

/** `This job already requires X. Change its settings on its row.` */
export function jobBuildOnJobWords(names: ReadonlyArray<string>): string {
  if (names.length <= 1) return `This job already requires ${names[0] ?? 'that paper'}. Change its settings on its row.`
  const listed = `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  return `This job already requires ${listed}. Change their settings on their rows.`
}
