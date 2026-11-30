/**
 * **Who sets the levels?**, the second step of the Sub NDA's job-first road (punch list #456, step 3). A picked job
 * that has no paper yet offers two ways on: **Set them myself**, which opens the job's own settings window, and
 * **Ask the GC**, which sends the builder to the job's GC about that job, with the send that already exists
 * (`document-builder-send`). The send's row keeps the job, so the job's line then reads *Asked the GC*.
 *
 * The database keeps one live send of a builder to a GC, about one job or about all their jobs. Asking the same GC
 * about another job moves that one send. So an ask that would move it says which job the send leaves, and asks
 * first.
 *
 * Pure: no React, no supabase.
 */
import { dayWithItsYear } from '../dayWithItsYear'
import { val } from '../valuesInPlace'
import type { JobFirstJob } from './jobFirst'
import { ABOUT_ALL_JOBS_LABEL, resendPress, type ResendWhy, type SendParty } from './send'

export const JOB_ASK_WORDS = {
  step: 'Who sets the levels?',
  mine: 'Set them myself',
  mineSays: 'Walk the steps here, as the GC would. The last press requires the paper on the job.',
  /** Under the ask: what the GC gets. Their picks set nothing by themselves. */
  askSays: 'They get an email and walk the same steps on their page. Their picks set nothing until you take them.',
  noGc: 'This job names no GC, so there is nobody to ask. Name the GC on the job first.',
  noGcDoor: 'Open Jobs',
  reading: 'Reading who to ask…',
  readFailed: 'Who to ask did not read.',
  to: 'To',
  note: 'A note to them',
  cancel: 'Cancel',
  /** The toast once the ask went. */
  asked: (gc: string, job: string) => `${gc} was asked about ${job}.`,
} as const

/** The press that asks: it names the GC. */
export function askPressLabel(gcName: string): string {
  return gcName ? `Ask ${gcName}` : 'Ask the GC'
}

/** The GC's live send of the builder, as far as the ask reads it. */
export type LiveAsk = {
  /** The job the send is about, or null for all their jobs. */
  aboutJobId: string | null
  /** The day it last went, `YYYY-MM-DD`. */
  sentOn: string
}

export type JobAsk =
  /** The job names no GC. */
  | { kind: 'no-gc' }
  /** The GC can be asked about this job. `leaves` says what their one send is about now, when asking would move it. */
  | { kind: 'ask'; leaves: string | null }
  /** The GC was asked already, about this job or about all their jobs. `again` is the second press. */
  | { kind: 'asked'; about: 'job' | 'all'; says: string; again: { why: ResendWhy; label: string } }

/**
 * What the ask offers for a picked job. `party` is the job's GC as the send's list reads them, with their live send
 * when there is one. `live` is that send's own job. `revision` is the builder's published revision.
 */
export function jobAsk(job: Pick<JobFirstJob, 'id' | 'gcCustomerId'>, party: SendParty | null, live: LiveAsk | null, revision: number, today: string): JobAsk {
  if (!job.gcCustomerId || !party) return { kind: 'no-gc' }
  if (!party.send || !live) return { kind: 'ask', leaves: null }
  const day = val('day', dayWithItsYear(live.sentOn, today))
  if (live.aboutJobId === job.id) return { kind: 'asked', about: 'job', says: `Asked ${day}, about this job.`, again: resendPress(party.send, revision) }
  if (live.aboutJobId == null) return { kind: 'asked', about: 'all', says: `Asked ${day}, about all their jobs with you.`, again: resendPress(party.send, revision) }
  return { kind: 'ask', leaves: party.send.about ?? ABOUT_ALL_JOBS_LABEL }
}

/**
 * The question before an ask that moves the GC's one send off another job. Null when nothing moves, so the press
 * sends at once.
 */
export function askMovesConfirm(gcName: string, jobLabel: string, leaves: string | null): { title: string; message: string; confirmLabel: string } | null {
  if (!leaves) return null
  return {
    title: `Ask ${gcName} about ${jobLabel}?`,
    message: `Their page shows this builder under ${leaves} now. One builder shows under one job at a time. Asking about this job moves it here. The line of ${leaves} will then read Ask moved.`,
    confirmLabel: 'Move it and ask',
  }
}
