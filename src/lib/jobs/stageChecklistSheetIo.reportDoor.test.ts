/**
 * A report photo answers a checklist question through the report's own function (punch list #400, the stage checklist
 * fence), over a stubbed client: the function is asked first and nothing else is touched when it answers; while it is
 * not pushed the three old statements do the work; a refusal says its reason and never falls through to them.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Result = { data: unknown; error: { message: string; code?: string } | null; status?: number }

const calls = vi.hoisted(() => ({ results: [] as Result[], tables: [] as string[], rpcs: [] as Array<[string, unknown]> }))

vi.mock('../supabase', () => {
  const next = () => calls.results.shift() ?? { data: null, error: { message: 'no result queued' } }
  const from = (table: string) => {
    calls.tables.push(table)
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'insert', 'update', 'eq', 'is', 'not', 'in', 'or', 'order', 'range', 'single', 'maybeSingle']) builder[m] = () => builder
    builder.then = (resolve: (r: Result) => unknown) => resolve(next())
    return builder
  }
  const rpc = (fn: string, args: unknown) => {
    calls.rpcs.push([fn, args])
    return Promise.resolve(next())
  }
  return { supabase: { from, rpc } }
})

import { formatErrorMessage } from '../../utils/errorHandling'
import { answerQuestionsWithReportPhotos, answerWithReportPhoto } from './stageChecklistSheetIo'

const WHO = { userId: 'u-pat', name: 'Pat Sample' }
const WRITE = { jobId: 'job-1', fixtureId: 'f3', questionId: 'q1', reportPhotoId: 'rp-1', fileName: '2026-10-31 Rough In · Did the water test hold.jpg', takenAt: '2026-10-31T15:00:00.000Z', bytes: 182044.4 }
const ROW = { id: 'a1', fixture_id: 'f3', question_id: 'q1', pick: null, note: '', photo_file_name: WRITE.fileName, photo_taken_at: WRITE.takenAt, photo_storage_path: null, photo_drive_file_id: null, photo_filed_at: null, photo_fail_why: null, report_photo_id: 'rp-1' }
const MISSING = { data: null, error: { message: 'Could not find the function public.report_photo_answers_question in the schema cache', code: 'PGRST202' }, status: 404 }
const REFUSED = { data: null, error: { message: 'You cannot report on this job.', code: '42501' }, status: 403 }

beforeEach(() => {
  calls.results = []
  calls.tables = []
  calls.rpcs = []
})

describe('answerWithReportPhoto', () => {
  it('asks the report’s own function and touches no table when it answers', async () => {
    calls.results = [{ data: { ok: true, answer_id: 'a1' }, error: null }]
    expect(await answerWithReportPhoto(WRITE, WHO)).toBeNull()
    expect(calls.rpcs).toEqual([
      ['report_photo_answers_question', { p_job_id: 'job-1', p_fixture_id: 'f3', p_question_id: 'q1', p_report_photo_id: 'rp-1', p_file_name: WRITE.fileName, p_taken_at: WRITE.takenAt, p_bytes: 182044 }],
    ])
    expect(calls.tables).toEqual([])
  })
  it('does the work with the old statements while the function is not pushed', async () => {
    calls.results = [MISSING, { data: ROW, error: null }, { data: ROW, error: null }]
    const answer = await answerWithReportPhoto(WRITE, WHO)
    expect(answer).not.toBeNull()
    expect(calls.tables).toEqual(['stage_checklist_answers', 'stage_checklist_answers'])
  })
  it('says the function’s refusal and never falls through to the table', async () => {
    calls.results = [REFUSED]
    const e = await answerWithReportPhoto(WRITE, WHO).catch((err: unknown) => err)
    expect(formatErrorMessage(e)).toMatch(/permission to answer the question with the photo/)
    expect(calls.tables).toEqual([])
  })
  it('counts each question answered and keeps the reason of one that failed', async () => {
    calls.results = [{ data: { ok: true, answer_id: 'a1' }, error: null }, REFUSED]
    const out = await answerQuestionsWithReportPhotos([WRITE, { ...WRITE, questionId: 'q2' }], WHO)
    expect(out.answered).toBe(1)
    expect(out.failed).toHaveLength(1)
  })
})
