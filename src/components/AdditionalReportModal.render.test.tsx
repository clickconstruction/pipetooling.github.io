// @vitest-environment jsdom
/**
 * The field report's percent opens on the job's number (punch list #189, PR 5a; the card's follow-up: an untouched
 * Save on a one-line job wrote 0 to the job). The form reads the job's recorded percent with its links, seeds the
 * untouched percent field with it, says so under the field, and an untouched Save files that number; a pick files
 * the pick and the line reads *Was 40%.* The save goes through the outbox's RPC (punch list #163 PR 3): with no
 * signal the report is kept on the phone and the form closes on the kept words.
 *
 * The seeded value has no sign of its own on the screen: the control and the hint read 40 from the seed before the
 * passive effect writes it into the form's values, so no test can wait for that moment. Save's number is the rule in
 * `percentFieldValueForSubmit` (the same whichever moment the press lands in); the third test presses in the gap.
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'

let jobRow: Record<string, unknown> | null = { pct_complete: 40, status: 'working', google_drive_link: null, job_pictures_link: null }
const inserted: Array<Record<string, unknown>> = []
/** Each write of the job's own percent (`set_job_pct_from_field`), as the form asked for it. */
const pctWrites: Array<Record<string, unknown>> = []

/** A table whose every chain ends in `rows` (or the first row for `.single()` / `.maybeSingle()`). */
function table(rows: () => unknown[]) {
  const make = (single: boolean): Record<string, unknown> => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order', 'limit', 'in', 'is', 'not', 'gte']) b[m] = () => b
    b.single = () => make(true)
    b.maybeSingle = () => make(true)
    b.insert = (row: Record<string, unknown>) => {
      inserted.push(row)
      return b
    }
    const result = () => Promise.resolve(single ? { data: rows()[0] ?? null, error: null } : { data: rows(), error: null })
    b.then = (ok?: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => result().then(ok, bad)
    return b
  }
  return make(false)
}

vi.mock('../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../test/renderSmokeMocks')
  const stub = makeSupabaseStub() as Record<string, unknown> & { from: (t: string) => unknown; rpc: (fn: string, args: unknown) => unknown }
  const originalFrom = stub.from.bind(stub)
  stub.from = (t: string) => {
    if (t === 'report_templates') return table(() => [{ id: 't1', name: 'Status Report', sequence_order: 1 }])
    if (t === 'report_template_fields') return table(() => [{ id: 'f1', template_id: 't1', label: 'How complete is the job?', input_type: 'percent_0_100', sequence_order: 1 }])
    if (t === 'jobs_ledger') return table(() => (jobRow ? [jobRow] : []))
    if (t === 'reports') return table(() => [{ id: 'r1' }])
    return originalFrom(t)
  }
  const originalRpc = stub.rpc.bind(stub)
  stub.rpc = (fn: string, args: unknown) => {
    if (fn === 'list_job_stage_progress') return Promise.resolve({ data: [], error: null })
    if (fn === 'set_job_pct_from_field') {
      pctWrites.push(args as Record<string, unknown>)
      return Promise.resolve({ data: { ok: true }, error: null })
    }
    if (fn === 'land_field_press') {
      // The report lands through the outbox's RPC; its payload carries the row's columns.
      const a = args as { p_kind: string; p_payload: Record<string, unknown> }
      inserted.push({ kind: a.p_kind, ...a.p_payload })
      return Promise.resolve({ data: { report_id: 'r1', late: false }, error: null, status: 200 })
    }
    return originalRpc(fn, args)
  }
  ;(stub.auth as Record<string, unknown>).getUser = () => Promise.resolve({ data: { user: { id: 'u1' } }, error: null })
  return { supabase: stub }
})
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock()
})
vi.mock('../utils/errorHandling', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/errorHandling')>()
  return { ...actual, withSupabaseRetry: ((op: never, name: string) => actual.withSupabaseRetry(op, name, { maxRetries: 0, logRetries: false })) as typeof actual.withSupabaseRetry }
})
vi.mock('../lib/navClickTelemetry', () => ({ recordNavClick: () => {} }))

import AdditionalReportModal from './AdditionalReportModal'
import { renderWithProviders } from '../test/renderSmokeMocks'
import { outbox } from '../lib/offline/outboxState'
import { KEPT_ON_PHONE_WORDS } from '../lib/offline/pendingSession'
import type { FieldReportPayload } from '../lib/offline/outbox'

// The body scroll lock restores the page's scroll on close; jsdom has no scrollTo.
window.scrollTo = () => {}

const props = { open: true, onClose: vi.fn(), onSaved: vi.fn(), authUserId: 'u1', userRole: 'helpers' as const, jobId: 'job-1', hcpNumber: 'PLUM 512', jobName: 'Whitfield water heater', jobAddress: '1208 Mesquite Ln' }

describe('AdditionalReportModal', () => {
  it('opens the percent on the job’s 40%, says so, and an untouched Save files 40', async () => {
    inserted.length = 0
    jobRow = { pct_complete: 40, status: 'working', google_drive_link: null, job_pictures_link: null }
    renderWithProviders(<AdditionalReportModal {...props} />)
    await waitFor(() => expect(screen.getByText("Opens on the job's 40%. Leave it, and the report files 40%.")).toBeTruthy())
    // The control itself opened on 40: the slider and its readout.
    expect(screen.getByLabelText('How complete is the job?: 40 percent complete')).toBeTruthy()
    expect(screen.getByText('40%')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save report' }))
    await waitFor(() => expect(inserted).toHaveLength(1))
    expect(inserted[0]!.kind).toBe('field_report')
    expect(inserted[0]!.job_ledger_id).toBe('job-1')
    expect((inserted[0]!.field_values as Record<string, string>)['How complete is the job?']).toBe('40')
  })

  it('with no signal the report is kept on the phone, and the form closes on the kept words', async () => {
    inserted.length = 0
    jobRow = { pct_complete: 40, status: 'working', google_drive_link: null, job_pictures_link: null }
    const onSaved = vi.fn()
    const onClose = vi.fn()
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false })
    try {
      renderWithProviders(<AdditionalReportModal {...props} onSaved={onSaved} onClose={onClose} />)
      await waitFor(() => expect(screen.getByText("Opens on the job's 40%. Leave it, and the report files 40%.")).toBeTruthy())
      expect(screen.getByLabelText('How complete is the job?: 40 percent complete')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Save report' }))
      await waitFor(() => expect(onSaved).toHaveBeenCalled())
      expect(onClose).toHaveBeenCalled()
      expect(await screen.findByText(KEPT_ON_PHONE_WORDS)).toBeTruthy()
      // Nothing was tried: the browser said offline, so the press waits for the signal.
      expect(inserted).toHaveLength(0)
      const kept = outbox.presses()
      expect(kept).toHaveLength(1)
      expect(kept[0]!.kind).toBe('field-report')
      expect(kept[0]!.about).toBe('PLUM 512 · Whitfield water heater')
      const payload = kept[0]!.payload as FieldReportPayload
      expect(payload.jobLedgerId).toBe('job-1')
      expect((payload.fieldValues as Record<string, string>)['How complete is the job?']).toBe('40')
    } finally {
      delete (window.navigator as { onLine?: boolean }).onLine
      for (const p of outbox.presses()) outbox.remove(p.id)
    }
  })

  it('a Save pressed the moment the field draws still files the job’s number', async () => {
    inserted.length = 0
    jobRow = { pct_complete: 40, status: 'working', google_drive_link: null, job_pictures_link: null }
    renderWithProviders(<AdditionalReportModal {...props} />)
    // Press Save from the mutation that draws the hint, before React runs the effect that seeds the field: the
    // window a quick press (or a slow CI box) can land in, which filed 0 while the field said 40.
    const g = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    const actWas = g.IS_REACT_ACT_ENVIRONMENT
    g.IS_REACT_ACT_ENVIRONMENT = false
    try {
      await new Promise<void>((resolve) => {
        const hint = "Opens on the job's 40%. Leave it, and the report files 40%."
        const pressSave = () => {
          if (!document.body.textContent?.includes(hint)) return false
          fireEvent.click(screen.getByRole('button', { name: 'Save report' }))
          return true
        }
        if (pressSave()) return resolve()
        const watch = new MutationObserver(() => {
          if (!pressSave()) return
          watch.disconnect()
          resolve()
        })
        watch.observe(document.body, { childList: true, subtree: true, characterData: true })
      })
      await waitFor(() => expect(inserted).toHaveLength(1))
    } finally {
      g.IS_REACT_ACT_ENVIRONMENT = actWas
    }
    expect((inserted[0]!.field_values as Record<string, string>)['How complete is the job?']).toBe('40')
  })

  it('a pick files the pick, and the line under the field reads what it was', async () => {
    inserted.length = 0
    jobRow = { pct_complete: 40, status: 'working', google_drive_link: null, job_pictures_link: null }
    renderWithProviders(<AdditionalReportModal {...props} />)
    await waitFor(() => expect(screen.getByText("Opens on the job's 40%. Leave it, and the report files 40%.")).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Set How complete is the job? to 75 percent' }))
    expect(screen.getByText('Was 40%.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save report' }))
    await waitFor(() => expect(inserted).toHaveLength(1))
    expect((inserted[0]!.field_values as Record<string, string>)['How complete is the job?']).toBe('75')
  })

  it('a job with no number yet opens on 0, as the card shows it', async () => {
    inserted.length = 0
    jobRow = { pct_complete: null, status: 'working', google_drive_link: null, job_pictures_link: null }
    renderWithProviders(<AdditionalReportModal {...props} />)
    await waitFor(() => expect(screen.getByText("Opens on the job's 0%. Leave it, and the report files 0%.")).toBeTruthy())
  })

  it('an untouched Save on a job with no number files 0 on the report and leaves the job blank (v2.9735, finding 1110)', async () => {
    inserted.length = 0
    pctWrites.length = 0
    jobRow = { pct_complete: null, status: 'working', google_drive_link: null, job_pictures_link: null }
    const onSaved = vi.fn()
    renderWithProviders(<AdditionalReportModal {...props} onSaved={onSaved} />)
    await waitFor(() => expect(screen.getByText("Opens on the job's 0%. Leave it, and the report files 0%.")).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Save report' }))
    // onSaved runs after the step that mirrors the percent, so the write would have been asked for by now.
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect((inserted[0]!.field_values as Record<string, string>)['How complete is the job?']).toBe('0')
    expect(pctWrites).toEqual([])
  })

  it('a pick on a job with no number writes the pick to the job, and a 0 picked on a job at 40 writes the 0', async () => {
    inserted.length = 0
    pctWrites.length = 0
    jobRow = { pct_complete: null, status: 'working', google_drive_link: null, job_pictures_link: null }
    const onSaved = vi.fn()
    const first = renderWithProviders(<AdditionalReportModal {...props} onSaved={onSaved} />)
    await waitFor(() => expect(screen.getByText("Opens on the job's 0%. Leave it, and the report files 0%.")).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Set How complete is the job? to 75 percent' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save report' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(pctWrites).toEqual([{ p_job_id: 'job-1', p_pct: 75, p_note: 'from field report' }])
    first.unmount()

    pctWrites.length = 0
    jobRow = { pct_complete: 40, status: 'working', google_drive_link: null, job_pictures_link: null }
    const onSavedAgain = vi.fn()
    renderWithProviders(<AdditionalReportModal {...props} onSaved={onSavedAgain} />)
    await waitFor(() => expect(screen.getByText("Opens on the job's 40%. Leave it, and the report files 40%.")).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Set How complete is the job? to 0 percent' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save report' }))
    await waitFor(() => expect(onSavedAgain).toHaveBeenCalled())
    expect(pctWrites).toEqual([{ p_job_id: 'job-1', p_pct: 0, p_note: 'from field report' }])
  })
})
