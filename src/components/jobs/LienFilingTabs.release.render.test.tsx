// @vitest-environment jsdom
/**
 * The Release of record tab, punch list #435 piece 2: money holds the print and the save, a typed reason lets the
 * release go anyway, a saved release shows the county's stamp as two values changed in place and takes no second
 * save, and a job with two filed liens picks which one. The rules are held by `lienReleaseOfRecord.test.ts`.
 * Wiring only: the writes go to a stub and are read back off it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { SMOKE_AUTH_USER_ID, makeJob, renderWithProviders } from '../../test/renderSmokeMocks'
import type { BankCheck } from '../../lib/jobs/checkCleared'
import LienFilingTabs from './LienFilingTabs'

/** What the bank answers (#437, piece 1): its check deposits, `undefined` while asked, `null` when unread. */
const bank = vi.hoisted(() => ({ checks: [] as ReadonlyArray<unknown> | null | undefined, asked: [] as boolean[] }))
vi.mock('../../hooks/useBankChecks', () => ({
  useBankChecks: (enabled: boolean) => {
    bank.asked.push(enabled)
    return enabled ? bank.checks : []
  },
}))

const writes = vi.hoisted(() => ({ inserts: [] as Array<Record<string, unknown>>, updates: [] as Array<{ patch: Record<string, unknown>; id: string }>, insertError: null as Record<string, unknown> | null }))
/** The live releases the database holds for the lien a save names (finding 817): what the save's own look finds. */
const guard = vi.hoisted(() => ({ live: [] as Array<{ id: string }>, asked: [] as Array<[string, unknown]> }))
/** The release row as the database holds it now, for the fresh read a correction makes first (v2.9219). */
const reads = vi.hoisted(() => ({ fresh: null as Record<string, unknown> | null, rows: {} as Record<string, Record<string, unknown>> }))

/** The printer (v2.9224): whether the print window opened, and every paper sent to it. Nothing prints in a test. */
const printer = vi.hoisted(() => ({ opens: true, papers: [] as Array<Record<string, unknown>> }))
vi.mock('../../lib/sent/sentCopiesIo', async (orig) => ({
  ...(await orig<typeof import('../../lib/sent/sentCopiesIo')>()),
  printAndFile: (_html: string, filing: Record<string, unknown>) => {
    if (printer.opens) printer.papers.push(filing)
    return printer.opens
  },
  fileSentCopy: async () => true,
}))

/** Who is on the tab. The office's assistant unless a test says otherwise. */
/** The job's Drive folder (finding 821): each file a scan press puts there, and the link it answers. */
const folder = vi.hoisted(() => ({ puts: [] as Array<{ jobId: string; where: string; name: string }> }))
vi.mock('../../lib/jobs/jobFolderAddFileIo', () => ({
  putJobFolderFile: (jobId: string, where: string, file: File) => {
    folder.puts.push({ jobId, where, name: file.name })
    return Promise.resolve({ url: 'https://drive.google.com/file/d/zz-scan/view' })
  },
}))

const auth = vi.hoisted(() => ({ role: 'assistant' }))

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock: authModule } = await import('../../test/renderSmokeMocks')
  // One module a role, made once, so a test can change who is signed in and a render still reads a steady object.
  const byRole = new Map(['assistant', 'master_technician', 'controller', 'dev', 'estimator'].map((role) => [role, authModule({ role })]))
  const read = () => byRole.get(auth.role)!.useAuth()
  return { ...byRole.get('assistant')!, useAuth: read, useOptionalAuth: read }
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  const stub = makeSupabaseStub() as { from: (table: string) => unknown }
  const from = stub.from.bind(stub)
  return {
    supabase: {
      ...stub,
      from: (table: string) => {
        if (table !== 'job_lien_filings') return from(table)
        return {
          ...(from(table) as object),
          select: (cols: string) => {
            // The fresh read of one row before a write (v2.9229).
            if (cols === 'id, filed_at, voided_at, fields') return { eq: (_col: string, id: string) => ({ maybeSingle: () => Promise.resolve({ data: reads.fresh ?? reads.rows[id] ?? null, error: null }) }) }
            // The save's look for a live release of the lien (v2.9240).
            if (cols === 'id') {
              const chain = {
                eq: (col: string, v: unknown) => (guard.asked.push([col, v]), chain),
                is: (col: string, v: unknown) => (guard.asked.push([col, v]), chain),
                limit: () => Promise.resolve({ data: guard.live, error: null }),
              }
              return chain
            }
            return (from(table) as { select: (c: string) => unknown }).select(cols)
          },
          insert: (row: Record<string, unknown>) => {
            if (writes.insertError) return { select: () => ({ single: () => Promise.resolve({ data: null, error: writes.insertError }) }) }
            writes.inserts.push(row)
            return { select: () => ({ single: () => Promise.resolve({ data: { id: 'new-release' }, error: null }) }) }
          },
          update: (patch: Record<string, unknown>) => ({
            eq: (_col: string, id: string) => {
              writes.updates.push({ patch, id })
              return Promise.resolve({ data: null, error: null })
            },
          }),
        }
      },
    },
  }
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  auth.role = 'assistant'
  writes.inserts.length = 0
  writes.updates.length = 0
  writes.insertError = null
  guard.live = []
  guard.asked.length = 0
  reads.fresh = null
  reads.rows = {}
  printer.opens = true
  printer.papers.length = 0
  folder.puts.length = 0
  bank.checks = []
  bank.asked.length = 0
})

// Every job, name, instrument and amount here is made up.
const address = { id: 'addr-1', county: 'Travis', legal_description: 'LOT 1 BLK 2 LARKSPUR SUBD', owner_name: 'Marisol Okafor', owner_company: '', owner_mailing_address: '1 Owner Way, Austin, TX 78701', homestead: false }
const lien = (over: Record<string, unknown> = {}) => ({ id: 'a1', job_id: 'job-2041', kind: 'affidavit', filed_at: '2026-11-09', serve_due: '2026-11-16', served_at: '2026-11-12', voided_at: null, county: 'Travis', recording_number: '2026-0412207', months_covered: [], sends: [], fields: {}, amount: 7420, created_at: '2026-11-09T15:00:00Z', ...over })
const release = (over: Record<string, unknown> = {}) => ({ ...lien(), id: 'r1', kind: 'release_of_record', filed_at: null, amount: 0, fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20' }, created_at: '2026-11-21T15:00:00Z', ...over })
const owing = () => makeJob({ id: 'job-2041', hcp_number: '2041', job_name: 'Okafor main house', job_address: '212 Larkspur Court, Austin, TX', status: 'billed', revenue: 7420, payments_made: 0 })
const paid = () =>
  makeJob({ id: 'job-2041', hcp_number: '2041', job_name: 'Okafor main house', job_address: '212 Larkspur Court, Austin, TX', status: 'billed', revenue: 7420, payments_made: 7420, payments: [{ id: 'p1', job_id: 'job-2041', invoice_id: null, amount: 7420, paid_on: '2026-11-20', payment_type: 'Cash', reference_number: null }] })

type Props = Parameters<typeof LienFilingTabs>[0]
const draw = (over: Partial<Props>) => {
  const onChanged = vi.fn()
  // The database holds each filing the tab is drawn on, for a write that reads its row fresh first (v2.9229).
  for (const f of (over.filings ?? []) as unknown as Array<Record<string, unknown>>) reads.rows[String(f.id)] = f
  renderWithProviders(
    <LienFilingTabs
      job={owing()}
      jobNumber="2041"
      activeTab="release_record"
      issuer={null}
      signerNameFallback="R. Castellan, Master Plumber"
      linkedAddress={address as never}
      jobOwnerRow={null}
      filings={[lien() as never]}
      clock={{ workMonth: '2026-08', noticeDeadline: '2026-11-16', filingDeadline: '2026-12-15' }}
      isSub={false}
      originalContractorName=""
      ownerEmail=""
      originalContractorEmail=""
      onChanged={onChanged}
      {...over}
    />,
  )
  return { onChanged }
}
const actions = () => [...document.querySelectorAll<HTMLButtonElement>('[data-lien-release-actions] button')]
const money = () => document.querySelector<HTMLElement>('[data-lien-release-money]')!

describe('Release of record: money holds the release', () => {
  it('holds the print and the save while the bills still owe, and says what is open', () => {
    draw({})
    expect(money().dataset.lienReleaseMoney).toBe('red')
    expect(money().getAttribute('role')).toBe('alert')
    expect(money().textContent).toContain('$7,420.00 is still open on this job’s bills. Record the payment first.')
    expect(actions().map((b) => [b.textContent, b.disabled])).toEqual([
      ['Print for notarization', true],
      ['Download PDF', true],
      ['Save release record', true],
    ])
    fireEvent.click(actions()[2]!)
    expect(writes.inserts).toEqual([])
  })

  it('offers nobody outside the office a release with money still open, and says who can', () => {
    auth.role = 'estimator'
    draw({})
    expect(money().dataset.lienReleaseMoney).toBe('red')
    expect(document.querySelector('[data-lien-release-anyway]')).toBeNull()
    expect(document.querySelector('[data-lien-release-anyway-who]')?.textContent).toBe('The office can release it with money still open.')
    expect(actions().every((b) => b.disabled)).toBe(true)
    fireEvent.click(actions()[2]!)
    expect(writes.inserts).toEqual([])
  })

  /** The prompt behind Release it anyway… (punch list #477), and what is in it. */
  const prompt = () => document.querySelector<HTMLElement>('[data-lien-release-override]')
  const act = () => document.querySelector<HTMLButtonElement>('[data-lien-release-override-act]')!
  const left = () => document.querySelector('[data-lien-release-override-left]')!.textContent
  const fill = () => {
    for (const box of Array.from(document.querySelectorAll<HTMLInputElement>('[data-lien-release-override-box]'))) fireEvent.click(box)
    fireEvent.change(document.querySelector<HTMLInputElement>('[data-lien-release-override-reason]')!, { target: { value: ' Counsel settled the claim for less. ' } })
    fireEvent.change(document.querySelector<HTMLTextAreaElement>('[data-lien-release-override-note]')!, { target: { value: 'I spoke with the leader and with counsel. Both agreed.' } })
  }

  it('opens the prompt for an assistant, and keeps Release it anyway dead until the boxes, the reason and the note are done (punch list #477)', () => {
    draw({})
    expect(document.querySelector('[data-lien-release-anyway-who]')).toBeNull()
    expect(document.querySelector('[data-lien-release-anyway-reason]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway…' }))
    const win = screen.getByRole('dialog', { name: 'Release this lien before the funds land?' })
    expect(win).toBe(prompt())
    // The facts on top, the warning, and the cursor on the first box so Enter presses nothing.
    expect(document.querySelector('[data-lien-release-override-fact="job"]')?.textContent).toBe('2041 · Okafor main house')
    expect(document.querySelector('[data-lien-release-override-fact="paid"]')?.textContent).toBe('No payment is recorded.')
    expect(document.querySelector('[data-lien-release-override-fact="open"]')?.textContent).toBe('$7,420.00')
    expect(document.querySelector('[data-lien-release-override-wait]')?.textContent).toBe('Wait until the funds land.Release early only when there is a legal reason. A released lien cannot be put back.')
    const boxes = Array.from(document.querySelectorAll<HTMLInputElement>('[data-lien-release-override-box]'))
    expect(boxes.map((b) => b.dataset.lienReleaseOverrideBox)).toEqual(['noReLien', 'fundsCleared', 'chainAgrees'])
    expect(document.activeElement).toBe(boxes[0])
    // No check on the job: the second box ends after its first sentence.
    expect(boxes[1]!.closest('label')!.textContent).toBe('I checked that the money actually cleared the account.')
    expect(left()).toBe('Still to do: 3 boxes, the reason and the note.')
    expect(act().disabled).toBe(true)
    fireEvent.click(act())
    expect(prompt()).not.toBeNull()
    // Each piece counts down, and only the last one wakes the press.
    for (const box of boxes) fireEvent.click(box)
    expect(left()).toBe('Still to do: the reason and the note.')
    fireEvent.change(document.querySelector<HTMLInputElement>('[data-lien-release-override-reason]')!, { target: { value: 'Counsel settled the claim for less.' } })
    expect(left()).toBe('Still to do: the note.')
    expect(act().disabled).toBe(true)
    fireEvent.change(document.querySelector<HTMLTextAreaElement>('[data-lien-release-override-note]')!, { target: { value: '   ' } })
    expect(act().disabled).toBe(true)
    fireEvent.change(document.querySelector<HTMLTextAreaElement>('[data-lien-release-override-note]')!, { target: { value: 'I spoke with the leader and with counsel.' } })
    expect(left()).toBe('Still to do: nothing.')
    expect(act().disabled).toBe(false)
    fireEvent.click(boxes[1]!)
    expect(left()).toBe('Still to do: 1 box.')
    expect(act().disabled).toBe(true)
    // Nothing is written by the window.
    expect(writes.inserts).toEqual([])
  })

  it('goes back to waiting on Keep waiting and on Escape, with nothing kept', () => {
    draw({})
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway…' }))
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Keep waiting' }))
    expect(prompt()).toBeNull()
    expect(money().dataset.lienReleaseMoney).toBe('red')
    expect(actions().every((b) => b.disabled)).toBe(true)
    // Opened again it starts empty.
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway…' }))
    expect(left()).toBe('Still to do: 3 boxes, the reason and the note.')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(prompt()).toBeNull()
    expect(writes.inserts).toEqual([])
  })

  it.each(['assistant', 'master_technician', 'controller', 'dev'])('lets a %s release it through the prompt, holds the paper until the save, and saves the override whole', async (role) => {
    auth.role = role
    const { onChanged } = draw({})
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway…' }))
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway' }))
    expect(prompt()).toBeNull()
    expect(money().dataset.lienReleaseMoney).toBe('amber')
    expect(money().textContent).toContain('The release goes out anyway.')
    expect(document.querySelector('[data-lien-release-override-taken]')?.textContent).toContain('They are kept with the job when the release is saved.')
    // The override is kept only at the save, so the print and the download wait for it (sheet 2, call 5).
    expect(actions().map((b) => [b.textContent, b.disabled])).toEqual([
      ['Print for notarization', true],
      ['Download PDF', true],
      ['Save release record', false],
    ])
    expect(document.querySelector('[data-lien-release-save-first]')?.textContent).toBe('Save the release first. Print and download open once it is saved.')
    fireEvent.click(screen.getByRole('button', { name: 'Save release record' }))
    await waitFor(() => expect(writes.inserts).toHaveLength(1))
    const row = writes.inserts[0]!
    expect(row.kind).toBe('release_of_record')
    expect(row.recording_number).toBe('2026-0412207')
    const fields = row.fields as Record<string, unknown>
    expect(fields).toMatchObject({ releasesFilingId: 'a1', releasedUnpaidReason: 'Counsel settled the claim for less.', recordingNumber: '2026-0412207', county: 'Travis' })
    // The record the database asks for: who, the three boxes, the reason as saved beside it, and the note.
    expect(fields.releaseOverride).toMatchObject({ by: SMOKE_AUTH_USER_ID, role, boxes: { noReLien: true, fundsCleared: true, chainAgrees: true }, reason: 'Counsel settled the claim for less.', note: 'I spoke with the leader and with counsel. Both agreed.' })
    expect(typeof (fields.releaseOverride as Record<string, unknown>).at).toBe('string')
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
  })

  it('spends the override at the save, so a release voided afterwards takes the prompt again (finding 875)', async () => {
    draw({})
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway…' }))
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save release record' }))
    await waitFor(() => expect(writes.inserts).toHaveLength(1))
    // The window's filings are as they were: what a person sees once the saved release is voided again.
    await waitFor(() => expect(money().dataset.lienReleaseMoney).toBe('red'))
    expect(money().textContent).not.toContain('The release goes out anyway.')
    expect(document.querySelector('[data-lien-release-override-taken]')).toBeNull()
    expect(actions().every((b) => b.disabled)).toBe(true)
    fireEvent.click(actions()[2]!)
    expect(writes.inserts).toHaveLength(1)
    // The prompt opens empty: no box ticked, no reason, no note.
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway…' }))
    expect(Array.from(document.querySelectorAll<HTMLInputElement>('[data-lien-release-override-box]')).map((b) => b.checked)).toEqual([false, false, false])
    expect(document.querySelector<HTMLInputElement>('[data-lien-release-override-reason]')!.value).toBe('')
    expect(document.querySelector<HTMLTextAreaElement>('[data-lien-release-override-note]')!.value).toBe('')
  })

  it('takes the override back before the save, and holds the release again', () => {
    draw({})
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway…' }))
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway' }))
    expect(actions()[2]!.disabled).toBe(false)
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-lien-release-override-back]')!)
    expect(money().dataset.lienReleaseMoney).toBe('red')
    expect(actions().every((b) => b.disabled)).toBe(true)
    expect(document.querySelector('[data-lien-release-save-first]')).toBeNull()
  })

  /** Bills that read paid with no payment row on the job (finding 810). */
  const noPayment = () => makeJob({ id: 'job-2041', hcp_number: '2041', job_name: 'Okafor main house', job_address: '212 Larkspur Court, Austin, TX', status: 'billed', revenue: 7420, payments_made: 7420, payments: [] })

  it('holds a job with nothing open and no payment, and says who can release it (punch list #477, finding 810)', () => {
    auth.role = 'estimator'
    draw({ job: noPayment() })
    expect(money().dataset.lienReleaseMoney).toBe('red')
    expect(money().textContent).toContain('No payment is recorded on this job. Record the payment first.')
    expect(document.querySelector('[data-lien-release-anyway]')).toBeNull()
    expect(document.querySelector('[data-lien-release-anyway-who]')?.textContent).toBe('The office can release it with no payment recorded.')
    expect(actions().every((b) => b.disabled)).toBe(true)
    fireEvent.click(actions()[2]!)
    expect(writes.inserts).toEqual([])
  })

  it('gives the office its prompt on a job with no payment, with no sum still open among the facts (finding 810)', () => {
    draw({ job: noPayment() })
    expect(money().dataset.lienReleaseMoney).toBe('red')
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway…' }))
    expect(document.querySelector('[data-lien-release-override-fact="paid"]')?.textContent).toBe('No payment is recorded.')
    expect(document.querySelector('[data-lien-release-override-fact="open"]')).toBeNull()
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway' }))
    expect(prompt()).toBeNull()
    expect(money().dataset.lienReleaseMoney).toBe('amber')
    expect(money().textContent).toContain('No payment is recorded on this job. The release goes out anyway.')
    expect(document.querySelector('[data-lien-release-override-taken]')).not.toBeNull()
  })

  it('is open on a paid job, with the payment date on the last payment’s day', async () => {
    draw({ job: paid() })
    expect(money().dataset.lienReleaseMoney).toBe('green')
    expect(money().textContent).toBe('Paid Nov 20 by cash.')
    expect((screen.getByLabelText('Payment / satisfaction date') as HTMLInputElement).value).toBe('2026-11-20')
    expect(actions().every((b) => !b.disabled)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Save release record' }))
    await waitFor(() => expect(writes.inserts).toHaveLength(1))
    expect(writes.inserts[0]!.fields).toMatchObject({ releasesFilingId: 'a1', paymentDate: '2026-11-20' })
    expect((writes.inserts[0]!.fields as Record<string, unknown>).releasedUnpaidReason).toBeUndefined()
  })
})

describe('Release of record: a check holds the release until the bank clears it', () => {
  const AT_BANK: BankCheck = { id: 'k1', amount: 7420, status: 'pending', depositedYmd: '2026-11-24', postedYmd: null, bankDayYmd: '2026-12-02', checkNumber: '1184', failureReason: null }
  const byCheck = () =>
    makeJob({ id: 'job-2041', hcp_number: '2041', job_name: 'Okafor main house', job_address: '212 Larkspur Court, Austin, TX', status: 'billed', revenue: 7420, payments_made: 7420, payments: [{ id: 'p1', job_id: 'job-2041', invoice_id: null, amount: 7420, paid_on: '2026-11-24', payment_type: 'Check', reference_number: '1184' }] })
  const on = (isoNow: string) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(isoNow))
  }

  it('holds the print and the save while the check is at the bank, and says the bank’s day', () => {
    on('2026-11-24T18:00:00Z')
    bank.checks = [AT_BANK]
    draw({ job: byCheck() })
    expect(bank.asked[bank.asked.length - 1]).toBe(true)
    expect(money().dataset.lienReleaseMoney).toBe('amber')
    expect(money().getAttribute('role')).toBe('alert')
    expect(money().textContent).toContain('Paid Nov 24 by check 1184. Check 1184 is at the bank. The bank says it clears Dec 2. The release waits until then.')
    expect(actions().every((b) => b.disabled)).toBe(true)
    fireEvent.click(actions()[2]!)
    expect(writes.inserts).toEqual([])
  })

  it('holds while the bank is being asked, and when the bank could not be read', () => {
    on('2026-11-24T18:00:00Z')
    bank.checks = undefined
    draw({ job: byCheck() })
    expect(money().textContent).toContain('Asking the bank about it.')
    expect(actions().every((b) => b.disabled)).toBe(true)
    cleanup()
    bank.checks = null
    draw({ job: byCheck() })
    expect(money().textContent).toContain('The bank’s record could not be read. Open this tab again.')
    expect(actions().every((b) => b.disabled)).toBe(true)
  })

  it('offers an assistant no early release before the check clears, and says who can (punch list #437, call 4)', () => {
    on('2026-11-24T18:00:00Z')
    bank.checks = [AT_BANK]
    draw({ job: byCheck() })
    expect(money().textContent).toContain('The release waits until then.')
    expect(document.querySelector('[data-lien-release-anyway]')).toBeNull()
    expect(document.querySelector('[data-lien-release-anyway-reason]')).toBeNull()
    expect(document.querySelector('[data-lien-release-anyway-who]')?.textContent).toBe('A leader, a controller or a dev can release it before the check clears.')
    expect(actions().every((b) => b.disabled)).toBe(true)
    // Right under the three dead presses: when they open (v2.9092).
    const why = document.querySelector('[data-lien-release-held-why]') as HTMLElement
    expect(why.textContent).toBe('Print, download and save open Dec 2, once the check clears.')
    expect(document.querySelector('[data-lien-release-actions]')!.nextElementSibling).toBe(why)
  })

  it('offers no boxes with money open while the last check has not cleared, and keeps the typed reason with the three (punch list #477)', async () => {
    on('2026-11-24T18:00:00Z')
    bank.checks = [AT_BANK]
    const short = () => ({ ...byCheck(), revenue: 8020 })
    draw({ job: short() })
    // The bank is asked with money still open too.
    expect(bank.asked[bank.asked.length - 1]).toBe(true)
    expect(money().textContent).toContain('$600.00 is still open on this job’s bills. Its last check has not cleared at the bank. Record the payment first.')
    expect(document.querySelector('[data-lien-release-anyway]')).toBeNull()
    expect(document.querySelector('[data-lien-release-anyway-who]')?.textContent).toBe('A leader, a controller or a dev can release it before the check clears.')
    cleanup()
    auth.role = 'controller'
    draw({ job: short() })
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway…' }))
    expect(document.querySelector('[data-lien-release-override]')).toBeNull()
    fireEvent.change(document.querySelector<HTMLInputElement>('[data-lien-release-anyway-reason]')!, { target: { value: 'a cashier’s check, per the owner' } })
    expect(actions().every((b) => !b.disabled)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Save release record' }))
    await waitFor(() => expect(writes.inserts).toHaveLength(1))
    const fields = writes.inserts[0]!.fields as Record<string, unknown>
    expect(fields.releasedUnpaidReason).toBe('a cashier’s check, per the owner')
    expect(fields.releaseOverride).toBeUndefined()
  })

  it.each(['master_technician', 'controller', 'dev'])('lets a %s release before the check clears once a reason is typed, and saves that reason under its own name', async (role) => {
    auth.role = role
    on('2026-11-24T18:00:00Z')
    bank.checks = [AT_BANK]
    draw({ job: byCheck() })
    expect(document.querySelector('[data-lien-release-anyway-who]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Release it anyway…' }))
    expect(screen.getByText('Why it is released before the check clears')).toBeTruthy()
    fireEvent.change(document.querySelector<HTMLInputElement>('[data-lien-release-anyway-reason]')!, { target: { value: 'a cashier’s check, per the owner' } })
    expect(money().textContent).toContain('The release goes out anyway.')
    expect(actions().every((b) => !b.disabled)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Save release record' }))
    await waitFor(() => expect(writes.inserts).toHaveLength(1))
    const fields = writes.inserts[0]!.fields as Record<string, unknown>
    expect(fields.releasedBeforeClearedReason).toBe('a cashier’s check, per the owner')
    expect(fields.releasedUnpaidReason).toBeUndefined()
  })

  it('lets the release go before the bank’s day on a confirmation of the funds kept on the lien, and saves whose word it rested on (#435, piece 4)', async () => {
    on('2026-11-27T18:00:00Z')
    bank.checks = [AT_BANK]
    const funds = { by: 'u1', name: 'Alex Rivera', at: '2026-11-26T15:04:00Z', note: 'called the bank, the funds are good' }
    draw({ job: byCheck(), filings: [lien({ fields: { fundsConfirmed: funds } }) as never] })
    expect(money().dataset.lienReleaseMoney).toBe('green')
    expect(money().getAttribute('role')).toBeNull()
    expect(money().textContent).toContain('Paid Nov 24 by check 1184. Alex Rivera confirmed the funds Nov 26.')
    expect(document.querySelector('[data-lien-release-anyway]')).toBeNull()
    expect(actions().every((b) => !b.disabled)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Save release record' }))
    await waitFor(() => expect(writes.inserts).toHaveLength(1))
    const fields = writes.inserts[0]!.fields as Record<string, unknown>
    expect(fields.releasesFilingId).toBe('a1')
    expect(fields.releasedOnConfirmedFunds).toEqual(funds)
    expect(fields.releasedBeforeClearedReason).toBeUndefined()
  })

  it('is open the day the bank clears the check', () => {
    on('2026-12-02T18:00:00Z')
    bank.checks = [{ ...AT_BANK, status: 'sent', postedYmd: '2026-11-25' }]
    draw({ job: byCheck() })
    expect(money().dataset.lienReleaseMoney).toBe('green')
    expect(money().textContent).toBe('Paid Nov 24 by check 1184.')
    expect(actions().every((b) => !b.disabled)).toBe(true)
    expect(document.querySelector('[data-lien-release-held-why]')).toBeNull()
  })

  it('does not ask the bank about cash', () => {
    draw({ job: paid() })
    expect(bank.asked.every((asked) => asked === false)).toBe(true)
  })
})

describe('Release of record: a saved release and the county’s stamp', () => {
  it('takes no second save, and keeps the recorded day and the instrument number where they sit', async () => {
    const { onChanged } = draw({ job: paid(), filings: [lien() as never, release() as never] })
    expect(document.querySelector('[data-lien-release-saved]')!.textContent).toBe('This release is saved. Sign it before a notary. Then record it at the county.')
    expect(actions().map((b) => b.textContent)).toEqual(['Print for notarization', 'Download PDF'])
    expect(document.querySelector('[data-lien-release-money]')).toBeNull()

    const stamp = document.querySelector<HTMLElement>('[data-lien-release-stamp]')!
    expect(stamp.textContent).toContain('Recorded on')
    expect(stamp.textContent).toContain('not yet')
    fireEvent.click(screen.getByRole('button', { name: /the release’s instrument number/ }))
    fireEvent.change(screen.getByLabelText(/the release’s instrument number/), { target: { value: '2026-0431955' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(writes.updates).toHaveLength(1))
    expect(writes.updates[0]).toEqual({ id: 'r1', patch: { fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20', releaseInstrument: '2026-0431955' } } })
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
  })

  it('reads released once the county’s day is on the row', () => {
    draw({ job: paid(), filings: [lien() as never, release({ filed_at: '2026-11-23', fields: { releasesFilingId: 'a1', releaseInstrument: '2026-0431955' } }) as never] })
    const saved = document.querySelector<HTMLElement>('[data-lien-release-saved]')!
    expect(saved.dataset.lienReleaseSaved).toBe('recorded')
    expect(saved.textContent).toBe('Released. The county recorded it Nov 23 as 2026-0431955.')
  })
})

describe('Release of record: a saved release on a check that came back (#435, piece 6)', () => {
  const BACK: BankCheck = { id: 'k1', amount: 7420, status: 'failed', depositedYmd: '2026-11-24', postedYmd: '2026-11-25', bankDayYmd: '2026-12-02', checkNumber: '1184', failureReason: 'Insufficient funds' }
  const byCheck = () =>
    makeJob({ id: 'job-2041', hcp_number: '2041', job_name: 'Okafor main house', job_address: '212 Larkspur Court, Austin, TX', status: 'billed', revenue: 7420, payments_made: 7420, payments: [{ id: 'p1', job_id: 'job-2041', invoice_id: null, amount: 7420, paid_on: '2026-11-24', payment_type: 'Check', reference_number: '1184' }] })
  const moneyBack = () => document.querySelector<HTMLElement>('[data-lien-release-money-back]')

  it('says not to record it, and keeps the stamp’s two values open', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-27T18:00:00Z'))
    bank.checks = [BACK]
    draw({ job: byCheck(), filings: [lien() as never, release() as never] })
    expect(moneyBack()!.textContent).toBe('Do not record this release. Check 1184 came back. The bank said insufficient funds.')
    expect(moneyBack()!.getAttribute('role')).toBe('alert')
    expect(document.querySelector('[data-lien-release-stamp]')!.textContent).toContain('Recorded on')
    vi.useRealTimers()
  })

  it('says the county’s record stands once the release is recorded, and nothing when the money stands', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-27T18:00:00Z'))
    bank.checks = [BACK]
    draw({ job: byCheck(), filings: [lien() as never, release({ filed_at: '2026-11-26' }) as never] })
    expect(moneyBack()!.textContent).toBe('Check 1184 came back. The bank said insufficient funds. The county’s record stands. Ask counsel.')
    cleanup()
    bank.checks = [{ ...BACK, status: 'sent' }]
    draw({ job: byCheck(), filings: [lien() as never, release() as never] })
    expect(moneyBack()).toBeNull()
    vi.useRealTimers()
  })
})

describe('Release of record: a job with two filed liens', () => {
  it('asks which lien, opens on the one still to release, and saves against the one picked', async () => {
    const second = lien({ id: 'a2', recording_number: '2026-0500001', filed_at: '2026-11-16' })
    draw({ job: paid(), filings: [lien() as never, second as never, release({ filed_at: '2026-11-23' }) as never] })
    const which = document.querySelector<HTMLElement>('[data-lien-release-which]')!
    expect(which.textContent).toContain('instrument #2026-0412207, filed November 9, 2026, released')
    const radios = [...which.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
    expect(radios.map((r) => r.checked)).toEqual([false, true])
    fireEvent.click(screen.getByRole('button', { name: 'Save release record' }))
    await waitFor(() => expect(writes.inserts).toHaveLength(1))
    expect(writes.inserts[0]!.recording_number).toBe('2026-0500001')
    expect(writes.inserts[0]!.fields).toMatchObject({ releasesFilingId: 'a2' })
    fireEvent.click(radios[0]!)
    expect(document.querySelector('[data-lien-release-saved]')!.textContent).toContain('Released. The county recorded it Nov 23.')
  })
})

describe('Release of record: the tab opens on the lien its door named, and stays on it (findings 808 and 813)', () => {
  const second = lien({ id: 'a2', recording_number: '2026-0500001', filed_at: '2026-11-16' })
  const releasing = () => [...document.querySelectorAll<HTMLElement>('div')].find((d) => d.children.length === 1 && d.firstElementChild?.textContent === 'Releasing:')?.textContent ?? ''
  const ui = (over: Partial<Props>) => (
    <LienFilingTabs job={paid()} jobNumber="2041" activeTab="release_record" issuer={null} signerNameFallback="R. Castellan, Master Plumber" linkedAddress={address as never} jobOwnerRow={null} filings={[]} clock={{ workMonth: '2026-08', noticeDeadline: '2026-11-16', filingDeadline: '2026-12-15' }} isSub={false} originalContractorName="" ownerEmail="" originalContractorEmail="" onChanged={() => {}} {...over} />
  )

  it('keeps the county’s stamp on the release of the lien whose row was pressed', async () => {
    // Both liens have a saved release. Left to pick, the tab takes the first: the second lien's stamp went onto the first's release.
    draw({ job: paid(), releaseLienId: 'a2', filings: [lien() as never, second as never, release() as never, release({ id: 'r2', fields: { releasesFilingId: 'a2' } }) as never] })
    expect(releasing()).toContain('instrument #2026-0500001')
    fireEvent.click(screen.getByRole('button', { name: /the release’s instrument number/ }))
    fireEvent.change(screen.getByLabelText(/the release’s instrument number/), { target: { value: '2026-0431955' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(writes.updates).toHaveLength(1))
    expect(writes.updates[0]).toMatchObject({ id: 'r2' })
  })

  it('takes the door’s lien once the filings are read, and a lien picked on the tab after it', () => {
    const rows = [lien() as never, second as never, release() as never, release({ id: 'r2', fields: { releasesFilingId: 'a2' } }) as never]
    const view = renderWithProviders(ui({ releaseLienId: 'a2', filings: [lien({ id: 'old', job_id: 'job-9', recording_number: '2026-0300000' }) as never] }))
    view.rerender(ui({ releaseLienId: 'a2', filings: rows }))
    expect(releasing()).toContain('instrument #2026-0500001')
    fireEvent.click(document.querySelectorAll<HTMLInputElement>('[data-lien-release-which] input[type="radio"]')[0]!)
    expect(releasing()).toContain('instrument #2026-0412207')
  })

  it('stays on its lien when the county’s day is kept, with the instrument number still to type', () => {
    // The first lien is released. The tab opens on the second, whose release is saved and not recorded.
    const first = release({ filed_at: '2026-11-23' })
    const view = renderWithProviders(ui({ filings: [lien() as never, second as never, first as never, release({ id: 'r2', fields: { releasesFilingId: 'a2' } }) as never] }))
    expect(releasing()).toContain('instrument #2026-0500001')
    // Recorded on is kept on the second: every release is now recorded, and the rule alone went back to the first lien.
    view.rerender(ui({ filings: [lien() as never, second as never, first as never, release({ id: 'r2', filed_at: '2026-11-24', fields: { releasesFilingId: 'a2' } }) as never] }))
    expect(releasing()).toContain('instrument #2026-0500001')
    expect(document.querySelector('[data-lien-release-saved]')!.textContent).toBe('Released. The county recorded it Nov 24.')
  })
})

describe('Release of record: the head’s release step lands on the tab’s own work (finding 804)', () => {
  const lit = () => [...document.querySelectorAll<HTMLElement>('[data-landed]')].map((el) => Object.keys(el.dataset).filter((k) => k.startsWith('lienRelease')))

  it('lights nothing until the step is pressed', () => {
    draw({ job: paid() })
    expect(lit()).toEqual([])
  })

  it('lights the print and save presses of a release that can go', () => {
    draw({ job: paid(), landRelease: { at: 1 } })
    expect(lit()).toEqual([['lienReleaseActions']])
  })

  it('lights what holds it while money holds the release', () => {
    draw({ landRelease: { at: 1 } })
    expect(lit()).toEqual([['lienReleaseMoney']])
  })

  it('lights the county’s stamp once a release is saved', () => {
    draw({ job: paid(), filings: [lien() as never, release() as never], landRelease: { at: 1 } })
    expect(lit()).toEqual([['lienReleaseStamp']])
  })

  it('lands the affidavit step on the affidavit’s own presses, and only on its tab (v2.9230, finding 820)', () => {
    draw({ job: paid(), activeTab: 'affidavit', landAffidavit: { at: 1 } })
    expect([...document.querySelectorAll<HTMLElement>('[data-landed]')].map((el) => el.hasAttribute('data-lien-paper-actions'))).toEqual([true])
    cleanup()
    draw({ job: paid(), landAffidavit: { at: 1 } })
    expect(document.querySelectorAll('[data-landed]')).toHaveLength(0)
  })

  it('lands the affidavit step on the first check that is not met while the paper is held (finding 891)', () => {
    // No owner of record and no county: the paper is held, and none of its presses is drawn.
    draw({ job: paid(), activeTab: 'affidavit', linkedAddress: null, landAffidavit: { at: 1 } })
    expect(document.querySelector('[data-lien-paper-actions]')).toBeNull()
    const unmet = [...document.querySelectorAll<HTMLElement>('[data-lien-affidavit-check="unmet"]')]
    expect(unmet.length).toBeGreaterThan(0)
    expect(unmet[0]!.textContent).toContain('✗')
    expect([...document.querySelectorAll<HTMLElement>('[data-landed]')]).toEqual([unmet[0]])
  })

  it('stays off the other papers’ tabs', () => {
    draw({ job: paid(), activeTab: 'affidavit', landRelease: { at: 1 } })
    expect(lit()).toEqual([])
  })
})

describe('Release of record: the payment date is held before the print and the save (v2.9179)', () => {
  it('holds all three presses on a cleared date, says why, and writes nothing', () => {
    draw({ job: paid() })
    expect(document.querySelector('[data-lien-release-day-why]')).toBeNull()
    fireEvent.change(screen.getByLabelText('Payment / satisfaction date'), { target: { value: '' } })
    expect(document.querySelector('[data-lien-release-day-why]')!.textContent).toBe('Set the payment date. It prints on the release.')
    expect(actions().map((b) => b.disabled)).toEqual([true, true, true])
    fireEvent.click(actions()[2]!)
    expect(writes.inserts).toEqual([])
  })

  it('holds a day still to come, and opens again on a day that has been', () => {
    draw({ job: paid() })
    fireEvent.change(screen.getByLabelText('Payment / satisfaction date'), { target: { value: '2999-01-01' } })
    expect(document.querySelector('[data-lien-release-day-why]')!.textContent).toBe('The payment date cannot be a day still to come.')
    expect(actions().every((b) => b.disabled)).toBe(true)
    fireEvent.change(screen.getByLabelText('Payment / satisfaction date'), { target: { value: '2026-11-20' } })
    expect(document.querySelector('[data-lien-release-day-why]')).toBeNull()
    expect(actions().every((b) => !b.disabled)).toBe(true)
  })

  it('follows a payment recorded while the tab is up, until a person types a day (v2.9216)', () => {
    const props = (job: ReturnType<typeof paid>) => ({ job, jobNumber: '2041', activeTab: 'release_record' as const, issuer: null, signerNameFallback: 'R. Castellan, Master Plumber', linkedAddress: address as never, jobOwnerRow: null, filings: [lien() as never], clock: { workMonth: '2026-08', noticeDeadline: '2026-11-16', filingDeadline: '2026-12-15' }, isSub: false, originalContractorName: '', ownerEmail: '', originalContractorEmail: '', onChanged: vi.fn() })
    const view = renderWithProviders(<LienFilingTabs {...props(paid())} />)
    const date = () => (screen.getByLabelText('Payment / satisfaction date') as HTMLInputElement).value
    expect(date()).toBe('2026-11-20')
    const later = paid()
    later.payments = [...(later.payments ?? []), { ...(later.payments ?? [])[0]!, id: 'p2', paid_on: '2026-11-22' }]
    view.rerender(<LienFilingTabs {...props(later)} />)
    expect(date()).toBe('2026-11-22')
    fireEvent.change(screen.getByLabelText('Payment / satisfaction date'), { target: { value: '2026-11-21' } })
    view.rerender(<LienFilingTabs {...props(paid())} />)
    expect(date()).toBe('2026-11-21')
  })

  it('asks once about a day before the lien was filed, holds the presses until it is kept, then takes it (v2.9216)', async () => {
    draw({ job: paid() })
    fireEvent.change(screen.getByLabelText('Payment / satisfaction date'), { target: { value: '2026-11-05' } })
    const ask = document.querySelector<HTMLElement>('[data-lien-release-day-ask]')!
    expect(ask.textContent).toContain('This date is before the lien was filed, Nov 9. Keep it if it is right.')
    expect(actions().every((b) => b.disabled)).toBe(true)
    fireEvent.click(actions()[2]!)
    expect(writes.inserts).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Keep this date' }))
    expect(document.querySelector('[data-lien-release-day-ask]')).toBeNull()
    expect(document.querySelector('[data-lien-release-day-kept]')!.textContent).toBe('Kept. This date is before the lien was filed.')
    expect(actions().every((b) => !b.disabled)).toBe(true)
    // Another day before the lien is another question.
    fireEvent.change(screen.getByLabelText('Payment / satisfaction date'), { target: { value: '2026-11-04' } })
    expect(document.querySelector('[data-lien-release-day-ask]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Keep this date' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save release record' }))
    await waitFor(() => expect(writes.inserts).toHaveLength(1))
    expect(writes.inserts[0]!.fields).toMatchObject({ releasesFilingId: 'a1', paymentDate: '2026-11-04' })
  })

  it('corrects a saved release’s payment date where it stands, from the row as it is now (v2.9219)', async () => {
    // The row gained its instrument number in another window: the correction keeps it.
    reads.fresh = { filed_at: null, voided_at: null, fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20', releaseInstrument: '2026-0431955' } }
    const { onChanged } = draw({ job: paid(), filings: [lien() as never, release() as never] })
    const paper = document.querySelector<HTMLElement>('[data-lien-release-paper]')!
    expect(paper.dataset.lienReleasePaper).toBe('open')
    expect(paper.textContent).toContain('November 20, 2026')
    expect(paper.textContent).toContain('You can correct this date until the county records the release.')
    fireEvent.click(screen.getByRole('button', { name: /Payment \/ satisfaction date/ }))
    fireEvent.change(screen.getByLabelText(/Payment \/ satisfaction date/), { target: { value: '2026-11-19' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(writes.updates).toHaveLength(1))
    expect(writes.updates[0]).toEqual({ id: 'r1', patch: { fields: { releasesFilingId: 'a1', paymentDate: '2026-11-19', releaseInstrument: '2026-0431955' } } })
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
  })

  it('asks once about a corrected date before the lien was filed: the first Keep says so, the second takes it', async () => {
    reads.fresh = { filed_at: null, voided_at: null, fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20' } }
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    fireEvent.click(screen.getByRole('button', { name: /Payment \/ satisfaction date/ }))
    fireEvent.change(screen.getByLabelText(/Payment \/ satisfaction date/), { target: { value: '2026-11-05' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(await screen.findByText('This date is before the lien was filed, Nov 9. Keep it if it is right.')).toBeTruthy()
    expect(writes.updates).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(writes.updates).toHaveLength(1))
    expect(writes.updates[0]!.patch).toEqual({ fields: { releasesFilingId: 'a1', paymentDate: '2026-11-05' } })
  })

  it('writes nothing when the county recorded the release in the meantime, and says so', async () => {
    reads.fresh = { filed_at: '2026-11-24', voided_at: null, fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20' } }
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    fireEvent.click(screen.getByRole('button', { name: /Payment \/ satisfaction date/ }))
    fireEvent.change(screen.getByLabelText(/Payment \/ satisfaction date/), { target: { value: '2026-11-19' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(await screen.findByText('This release is no longer open to a change. Close the window and read the job again.')).toBeTruthy()
    expect(writes.updates).toEqual([])
  })

  it('locks the date once the county’s day is kept: the paper is the county’s record', () => {
    draw({ job: paid(), filings: [lien() as never, release({ filed_at: '2026-11-24' }) as never] })
    const paper = document.querySelector<HTMLElement>('[data-lien-release-paper]')!
    expect(paper.dataset.lienReleasePaper).toBe('county')
    expect(paper.textContent).toContain('The county recorded this release. Its paper stays as it was saved.')
    expect(paper.querySelector('[data-value="locked"]')).not.toBeNull()
    expect(screen.queryByRole('button', { name: /Payment \/ satisfaction date/ })).toBeNull()
  })

  it('holds a saved release’s print while the bills owe again, and says why (v2.9222)', () => {
    draw({ job: owing(), filings: [lien() as never, release() as never] })
    expect(document.querySelector('[data-lien-release-saved]')!.textContent).toBe('This release is saved and held. Do not sign it or record it yet.')
    const held = document.querySelector<HTMLElement>('[data-lien-release-saved-held]')!
    expect(held.dataset.lienReleaseSavedHeld).toBe('short')
    expect(held.textContent).toBe('Held. $7,420.00 is open on this job’s bills again. Record the payment first.')
    expect(actions().map((b) => [b.textContent, b.disabled])).toEqual([
      ['Print for notarization', true],
      ['Download PDF', true],
    ])
  })

  it('leaves the print live on a release let go with money open on a reason, and on one the county recorded', () => {
    draw({ job: owing(), filings: [lien() as never, release({ fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20', releasedUnpaidReason: 'settled for less, per the owner' } }) as never] })
    expect(document.querySelector('[data-lien-release-saved-held]')).toBeNull()
    expect(actions().every((b) => !b.disabled)).toBe(true)
    cleanup()
    draw({ job: owing(), filings: [lien() as never, release({ filed_at: '2026-11-24' }) as never] })
    expect(document.querySelector('[data-lien-release-saved-held]')).toBeNull()
    expect(actions().every((b) => !b.disabled)).toBe(true)
  })

  it('says on a saved release what the office’s override kept (punch list #477)', () => {
    const kept = { by: 'u9', name: 'R. Castellan', role: 'assistant', at: '2026-11-24T20:16:00Z', boxes: { noReLien: true, fundsCleared: true, chainAgrees: true }, reason: 'Counsel settled the claim for less.', note: 'I spoke with the leader and with counsel.' }
    draw({ job: owing(), filings: [lien() as never, release({ fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20', releasedUnpaidReason: kept.reason, releaseOverride: kept } }) as never] })
    const line = document.querySelector('[data-lien-release-override-kept]') as HTMLElement
    expect(line.textContent).toBe('R. Castellan, assistant, released this lien early on November 24, 2026 at 2:16 PM. All three boxes were ticked.Reason: Counsel settled the claim for less.Note: I spoke with the leader and with counsel.')
    // Released on a reason, so the bills still open do not hold its print.
    expect(document.querySelector('[data-lien-release-saved-held]')).toBeNull()
    cleanup()
    // A release with no override says nothing of one.
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    expect(document.querySelector('[data-lien-release-override-kept]')).toBeNull()
  })

  it('marks a saved release as printed for the notary when the tab prints it, over the row as it is now (v2.9224)', async () => {
    reads.fresh = { filed_at: null, voided_at: null, fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20', notarizedYmd: '2026-11-22' } }
    const { onChanged } = draw({ job: paid(), filings: [lien() as never, release() as never] })
    fireEvent.click(screen.getByRole('button', { name: 'Print for notarization' }))
    expect(printer.papers).toHaveLength(1)
    expect(printer.papers[0]).toMatchObject({ kind: 'lien_release_of_record', jobIds: ['job-2041'] })
    await waitFor(() => expect(writes.updates).toHaveLength(1))
    const kept = writes.updates[0]!.patch.fields as Record<string, unknown>
    expect(kept).toMatchObject({ releasesFilingId: 'a1', paymentDate: '2026-11-20', notarizedYmd: '2026-11-22' })
    expect(kept.printedForNotary).toMatchObject({ by: expect.any(String), at: expect.any(String) })
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
  })

  it('writes no mark when the print window is blocked, or when the release is already marked', async () => {
    reads.fresh = { filed_at: null, voided_at: null, fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20' } }
    printer.opens = false
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    fireEvent.click(screen.getByRole('button', { name: 'Print for notarization' }))
    await Promise.resolve()
    expect(writes.updates).toEqual([])
    cleanup()
    printer.opens = true
    draw({ job: paid(), filings: [lien() as never, release({ fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20', printedForNotary: { by: 'u1', name: 'A. Clerk', at: '2026-11-21T15:00:00Z' } } }) as never] })
    fireEvent.click(screen.getByRole('button', { name: 'Print for notarization' }))
    expect(printer.papers).toHaveLength(1)
    await Promise.resolve()
    expect(writes.updates).toEqual([])
  })

  it('keeps the county’s stamp over the row as it is now, not over the window’s copy (v2.9229)', async () => {
    // Another screen kept the notary's day after this window read the release.
    reads.fresh = { filed_at: null, voided_at: null, fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20', notarizedYmd: '2026-11-22' } }
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    fireEvent.click(screen.getByRole('button', { name: /the release’s instrument number/ }))
    fireEvent.change(screen.getByLabelText(/the release’s instrument number/), { target: { value: '2026-0431955' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(writes.updates).toHaveLength(1))
    expect(writes.updates[0]).toEqual({ id: 'r1', patch: { fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20', notarizedYmd: '2026-11-22', releaseInstrument: '2026-0431955' } } })
  })

  it('keeps no stamp on a release voided in the meantime, and says so', async () => {
    reads.fresh = { filed_at: null, voided_at: '2026-11-23T10:00:00Z', fields: { releasesFilingId: 'a1', paymentDate: '2026-11-20' } }
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    fireEvent.click(screen.getByRole('button', { name: /the release’s instrument number/ }))
    fireEvent.change(screen.getByLabelText(/the release’s instrument number/), { target: { value: '2026-0431955' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(await screen.findByText('This release is no longer open to a change. Close the window and read the job again.')).toBeTruthy()
    expect(writes.updates).toEqual([])
  })

  it('leaves a saved release’s print alone', () => {
    draw({ job: paid(), filings: [lien() as never, release({ fields: { releasesFilingId: 'a1', paymentDate: '' } }) as never] })
    expect(document.querySelector('[data-lien-release-day-why]')).toBeNull()
    expect(actions().every((b) => !b.disabled)).toBe(true)
  })
})

describe('Release of record: the release’s line takes the county’s stamped copy as a scan (finding 821, v2.9232)', () => {
  const row = (id: string) => document.querySelector<HTMLElement>(`[data-lien-filing-row="${id}"]`)!
  const openCopy = (id: string) => fireEvent.click([...row(id).querySelectorAll('button')].find((b) => b.textContent === 'link the saved copy')!)

  it('draws the scan press on the release’s line, named for a release, and the affidavit’s as before', () => {
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    expect(document.querySelector('[data-lien-filed-scan]')).toBeNull()
    openCopy('r1')
    const press = row('r1').querySelector<HTMLElement>('[data-lien-filed-scan="release"]')!
    expect(press.querySelector('button')!.textContent).toBe('Upload the scanned PDF')
    expect(press.querySelector('button')!.title).toContain('the stamped release')
    openCopy('a1')
    expect(row('a1').querySelector('[data-lien-filed-scan="affidavit"]')).toBeTruthy()
  })

  it('puts the scan in the job’s folder under a release’s name and keeps its link on the release, the two copy columns alone', async () => {
    const { onChanged } = draw({ job: paid(), filings: [lien() as never, release({ filed_at: '2026-11-24' }) as never] })
    openCopy('r1')
    const file = new File(['%PDF-1.4 zz'], 'SCAN0007.PDF', { type: 'application/pdf' })
    fireEvent.change(row('r1').querySelector<HTMLInputElement>('[data-lien-filed-scan="release"] input[type="file"]')!, { target: { files: [file] } })
    await waitFor(() => expect(writes.updates).toHaveLength(1))
    expect(folder.puts).toEqual([{ jobId: 'job-2041', where: 'sent', name: 'Lien release, Job 2041, the county’s stamped release, scanned, 2026-11-24.pdf' }])
    expect(writes.updates[0]).toEqual({ id: 'r1', patch: { document_url: 'https://drive.google.com/file/d/zz-scan/view', document_note: 'the county’s stamped release, scanned' } })
    expect(await screen.findByText('Scan saved as the release’s saved copy.')).toBeTruthy()
    expect(onChanged).toHaveBeenCalled()
  })

  it('a release with a saved copy draws its link on the line, named by its note; an affidavit’s stays in What went out (finding 906)', () => {
    draw({ job: paid(), filings: [lien({ document_url: 'https://drive.google.com/file/d/zz-lien/view' }) as never, release({ document_url: 'https://drive.google.com/file/d/zz-scan/view', document_note: 'the county’s stamped release, scanned' }) as never] })
    const link = row('r1').querySelector<HTMLAnchorElement>('[data-testid="filing-document-link"]')!
    expect(link.getAttribute('href')).toBe('https://drive.google.com/file/d/zz-scan/view')
    expect(link.target).toBe('_blank')
    expect(link.textContent).toBe('Saved copy · Drive — the county’s stamped release, scanned')
    expect([...row('r1').querySelectorAll('button')].some((b) => b.textContent === 'change the saved copy')).toBe(true)
    expect(row('a1').querySelector('[data-testid="filing-document-link"]')).toBeNull()
  })

  it('takes a scan before the county’s day is typed, with no day in the name', async () => {
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    openCopy('r1')
    fireEvent.change(row('r1').querySelector<HTMLInputElement>('[data-lien-filed-scan="release"] input[type="file"]')!, { target: { files: [new File(['zz'], 'page.png', { type: 'image/png' })] } })
    await waitFor(() => expect(folder.puts).toHaveLength(1))
    expect(folder.puts[0]?.name).toBe('Lien release, Job 2041, the county’s stamped release, scanned.png')
  })
})

describe('Release of record: the facts the paper would print blank are named before the save (finding 825, v2.9234)', () => {
  const blanks = () => document.querySelector<HTMLElement>('[data-lien-release-blanks]')

  it('says nothing on a job whose property facts are whole', () => {
    draw({ job: paid() })
    expect(blanks()).toBeNull()
  })

  it('names the owner and the legal description on a job with no property record, and leaves the presses live', () => {
    draw({ job: paid(), linkedAddress: null })
    expect(blanks()!.dataset.lienReleaseBlanks).toBe('owner legal')
    expect(blanks()!.textContent).toBe('The paper has a blank line for the owner of record and the legal description. Property facts are fixed in the customer’s address book. Fix them before you print, or the release prints with the lines blank.')
    expect(actions().every((b) => !b.disabled)).toBe(true)
  })

  it('is not asked of a saved release, which prints as it was saved', () => {
    draw({ job: paid(), linkedAddress: null, filings: [lien() as never, release() as never] })
    expect(blanks()).toBeNull()
  })
})

describe('Release of record: a saved release takes the records’ facts again, and says when it changed after its print (finding 812, v2.9238)', () => {
  // A release saved while the job had no property record: its paper keeps two blank lines.
  const blankPaper = { releasesFilingId: 'a1', paymentDate: '2026-11-20', county: 'Travis', ownerName: '', legalDescription: '', propertyAddress: '212 Larkspur Court, Austin, TX' }
  const drift = () => [...document.querySelectorAll<HTMLElement>('[data-lien-release-drift]')]
  const take = () => document.querySelector<HTMLButtonElement>('[data-lien-release-take-record]')
  const reprint = () => document.querySelector<HTMLElement>('[data-lien-release-reprint]')

  it('shows nothing when the paper and the records agree', () => {
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    expect(drift()).toEqual([])
    expect(take()).toBeNull()
    expect(reprint()).toBeNull()
  })

  it('names each fact the records now give, the paper’s own beside the record’s, and counts them on the press', () => {
    draw({ job: paid(), filings: [lien() as never, release({ fields: blankPaper }) as never] })
    expect(drift().map((d) => d.dataset.lienReleaseDrift)).toEqual(['ownerName', 'legalDescription'])
    expect(drift()[0]!.textContent).toBe('blank on the paper · the record says Marisol Okafor')
    expect(take()!.textContent).toBe('Use 2 facts from the record')
  })

  it('takes them over the row as it is now, and leaves every other fact', async () => {
    reads.fresh = { filed_at: null, voided_at: null, fields: { ...blankPaper, notarizedYmd: '2026-11-22' } }
    const { onChanged } = draw({ job: paid(), filings: [lien() as never, release({ fields: blankPaper }) as never] })
    fireEvent.click(take()!)
    await waitFor(() => expect(writes.updates).toHaveLength(1))
    expect(writes.updates[0]).toEqual({ id: 'r1', patch: { fields: { ...blankPaper, notarizedYmd: '2026-11-22', ownerName: 'Marisol Okafor', legalDescription: 'LOT 1 BLK 2 LARKSPUR SUBD' } } })
    expect(await screen.findByText('The paper has the record’s facts.')).toBeTruthy()
    expect(onChanged).toHaveBeenCalled()
  })

  it('takes nothing onto a release the county recorded in the meantime, and offers nothing on one it has', async () => {
    reads.fresh = { filed_at: '2026-11-24', voided_at: null, fields: blankPaper }
    draw({ job: paid(), filings: [lien() as never, release({ fields: blankPaper }) as never] })
    fireEvent.click(take()!)
    expect(await screen.findByText('This release is no longer open to a change. Close the window and read the job again.')).toBeTruthy()
    expect(writes.updates).toEqual([])
    cleanup()
    draw({ job: paid(), filings: [lien() as never, release({ filed_at: '2026-11-24', fields: blankPaper }) as never] })
    expect(drift()).toEqual([])
    expect(take()).toBeNull()
  })

  it('says to print again when the paper changed after its print, and the next print keeps the paper as it stands', async () => {
    const printedThen = { by: 'u1', name: 'Alex Rivera', at: '2026-12-02T18:00:00Z' }
    const row = { releasesFilingId: 'a1', paymentDate: '2026-11-21', printedForNotary: printedThen, printedPaper: { paymentDate: '2026-11-20' } }
    reads.fresh = { filed_at: null, voided_at: null, fields: row }
    draw({ job: paid(), filings: [lien() as never, release({ fields: row }) as never] })
    expect(reprint()!.textContent).toBe('The payment date changed after this release was printed Dec 2. Print it again before the notary signs.')
    fireEvent.click(screen.getByRole('button', { name: 'Print for notarization' }))
    await waitFor(() => expect(writes.updates).toHaveLength(1))
    const kept = writes.updates[0]!.patch.fields as Record<string, unknown>
    expect((kept.printedPaper as Record<string, unknown>).paymentDate).toBe('2026-11-21')
    expect((kept.printedForNotary as Record<string, unknown>).at).not.toBe(printedThen.at)
  })
})

describe('Release of record: one live release a lien (finding 817, v2.9240)', () => {
  const save = () => screen.getByRole('button', { name: 'Save release record' })

  it('asks the database for a live release of this lien before it saves, then saves', async () => {
    draw({ job: paid() })
    fireEvent.click(save())
    await waitFor(() => expect(writes.inserts).toHaveLength(1))
    expect(guard.asked).toEqual([['job_id', 'job-2041'], ['kind', 'release_of_record'], ['voided_at', null], ['fields->>releasesFilingId', 'a1']])
  })

  it('saves nothing when the database already holds one, says so and reads the job again', async () => {
    guard.live = [{ id: 'r-other-window' }]
    const { onChanged } = draw({ job: paid() })
    fireEvent.click(save())
    expect(await screen.findByText('This lien already has a saved release. It is shown now.')).toBeTruthy()
    expect(writes.inserts).toEqual([])
    expect(onChanged).toHaveBeenCalled()
  })

  it('takes one save from two fast presses', async () => {
    draw({ job: paid() })
    fireEvent.click(save())
    fireEvent.click(save())
    await waitFor(() => expect(writes.inserts).toHaveLength(1))
    await new Promise((r) => setTimeout(r, 20))
    expect(writes.inserts).toHaveLength(1)
  })

  it('reads the database’s own refusal of a second release as the same sentence', async () => {
    writes.insertError = { code: '23505', message: 'duplicate key value violates unique constraint "job_lien_filings_one_live_release_idx"', details: null, hint: null }
    const { onChanged } = draw({ job: paid() })
    fireEvent.click(save())
    expect(await screen.findByText('This lien already has a saved release. It is shown now.')).toBeTruthy()
    expect(onChanged).toHaveBeenCalled()
  })
})

describe('Release of record: a release’s line names its lien, its day and where it stands (finding 816, punch list #479 step 7)', () => {
  const line = (id: string) => document.querySelector<HTMLElement>(`[data-lien-release-line="${id}"]`)!

  it('names the lien and says the county has not recorded it', () => {
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    expect(line('r1').textContent).toBe('for instrument 2026-0412207 · saved November 21, 2026 · not yet recorded')
  })

  it('names the county’s day and the release’s own number, never the lien’s as its own', () => {
    draw({ job: paid(), filings: [lien() as never, release({ filed_at: '2026-11-23', fields: { releasesFilingId: 'a1', releaseInstrument: '2026-0431955' } }) as never] })
    expect(line('r1').textContent).toBe('for instrument 2026-0412207 · recorded November 23, 2026 · instrument 2026-0431955')
  })

  it('tells the two releases of a job with two liens apart', () => {
    const second = lien({ id: 'a2', recording_number: '2026-0500001', filed_at: '2026-11-16' })
    draw({ job: paid(), filings: [lien() as never, second as never, release() as never, release({ id: 'r2', fields: { releasesFilingId: 'a2' } }) as never] })
    expect(line('r1').textContent).toContain('for instrument 2026-0412207')
    expect(line('r2').textContent).toContain('for instrument 2026-0500001')
  })

  it('says its lien is voided when the affidavit under it was voided', () => {
    draw({ job: paid(), filings: [lien({ voided_at: '2026-11-25T15:00:00Z' }) as never, release() as never] })
    expect(line('r1').textContent).toBe('for instrument 2026-0412207, which is voided · saved November 21, 2026 · not yet recorded')
  })

  it('draws no such line on an affidavit', () => {
    draw({ job: paid(), filings: [lien() as never] })
    expect(document.querySelector('[data-lien-release-line]')).toBeNull()
  })
})

const voids = vi.hoisted(() => ({ ids: [] as string[] }))
vi.mock('../../lib/jobs/lienFilingVoidIo', () => ({
  voidLienFiling: vi.fn(async (f: { id: string }) => {
    voids.ids.push(f.id)
    return 'none'
  }),
}))

describe('Filings on this job: the void of an affidavit with a live release is refused (finding 816, punch list #479 step 7)', () => {
  const row = (id: string) => document.querySelector<HTMLElement>(`[data-lien-filing-row="${id}"]`)!
  const voidPress = (id: string) => row(id).querySelector<HTMLButtonElement>('[data-lien-filing-void]')!
  beforeEach(() => {
    voids.ids = []
  })

  it('opens a window, voids nothing, and Cancel leaves the line as it was', async () => {
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    fireEvent.click(voidPress('a1'))
    const dialog = await screen.findByRole('alertdialog', { name: 'Void the release first' })
    expect(dialog.textContent).toContain('This lien has a release of record, saved November 21, 2026. A release needs its lien.')
    expect(dialog.textContent).toContain('Void the release. Then void the affidavit.')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: 'Void the release first' })).toBeNull())
    expect(voidPress('a1').textContent).toBe('Void')
    expect(document.querySelector('[data-lien-void-coach]')).toBeNull()
    expect(voids.ids).toEqual([])
  })

  it('takes the person to the release’s Void, then back to the affidavit once the release is voided', async () => {
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    fireEvent.click(voidPress('a1'))
    fireEvent.click(await screen.findByRole('button', { name: 'Take me there ›' }))
    await waitFor(() => expect(row('r1').querySelector('[data-lien-void-coach]')!.textContent).toBe('Press Void here, then Confirm void. Then void the affidavit.'))
    expect(voidPress('r1').getAttribute('data-landed')).toBe('yes')
    expect(voids.ids).toEqual([])
    fireEvent.click(voidPress('r1'))
    expect(voidPress('r1').textContent).toBe('Confirm void')
    fireEvent.click(voidPress('r1'))
    await waitFor(() => expect(voids.ids).toEqual(['r1']))
    await waitFor(() => expect(row('a1').querySelector('[data-lien-void-way-back]')!.textContent).toBe('The release is voided. The affidavit can be voided now.'))
    expect(document.querySelector('[data-lien-void-coach]')).toBeNull()
    expect(voidPress('a1').getAttribute('data-landed')).toBe('yes')
  })

  it('says the county’s record stands for a recorded release, and its press opens the release of record and voids nothing', async () => {
    const onGoToRelease = vi.fn()
    draw({ job: paid(), activeTab: 'affidavit', onGoToRelease, filings: [lien() as never, release({ filed_at: '2026-11-23', fields: { releasesFilingId: 'a1', releaseInstrument: '2026-0431955' } }) as never] })
    fireEvent.click(voidPress('a1'))
    const dialog = await screen.findByRole('alertdialog', { name: 'The county recorded this lien’s release' })
    expect(dialog.textContent).toContain('The release was recorded November 23, 2026 as 2026-0431955. The county’s record stands.')
    expect(dialog.textContent).toContain('Ask counsel before either paper is voided.')
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Go to the release of record ›' }))
    await waitFor(() => expect(onGoToRelease).toHaveBeenCalledWith('a1'))
    expect(voids.ids).toEqual([])
    expect(document.querySelector('[data-lien-void-coach]')).toBeNull()
  })

  it('voids an affidavit with no release with the same two presses as before', async () => {
    draw({ job: paid(), filings: [lien() as never] })
    fireEvent.click(voidPress('a1'))
    expect(voidPress('a1').textContent).toBe('Confirm void')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    fireEvent.click(voidPress('a1'))
    await waitFor(() => expect(voids.ids).toEqual(['a1']))
  })

  it('refuses only the lien the release names on a job with two', async () => {
    const second = lien({ id: 'a2', recording_number: '2026-0500001', filed_at: '2026-11-16' })
    draw({ job: paid(), filings: [lien() as never, second as never, release() as never] })
    fireEvent.click(voidPress('a2'))
    expect(voidPress('a2').textContent).toBe('Confirm void')
    fireEvent.click(voidPress('a1'))
    expect(await screen.findByRole('alertdialog', { name: 'Void the release first' })).toBeTruthy()
  })
})

describe('Filings on this job: voiding a release the county recorded takes words (finding 816)', () => {
  const voidPress = (id: string) => document.querySelector<HTMLButtonElement>(`[data-lien-filing-row="${id}"] [data-lien-filing-void]`)!
  const recorded = () => release({ filed_at: '2026-11-23', fields: { releasesFilingId: 'a1', releaseInstrument: '2026-0431955' } })
  beforeEach(() => {
    voids.ids = []
  })

  it('asks in a window, and Keep the release voids nothing', async () => {
    draw({ job: paid(), filings: [lien() as never, recorded() as never] })
    fireEvent.click(voidPress('r1'))
    const dialog = await screen.findByRole('alertdialog', { name: 'The county recorded this release' })
    expect(dialog.textContent).toContain('It was recorded November 23, 2026 as 2026-0431955. Voiding it here does not undo the county’s record.')
    expect(dialog.textContent).toContain('Ask counsel first.')
    fireEvent.click(screen.getByRole('button', { name: 'Keep the release' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(voidPress('r1').textContent).toBe('Void')
    expect(voids.ids).toEqual([])
  })

  it('voids on the red press that names the act', async () => {
    draw({ job: paid(), filings: [lien() as never, recorded() as never] })
    fireEvent.click(voidPress('r1'))
    fireEvent.click(await screen.findByRole('button', { name: 'Void the release anyway' }))
    await waitFor(() => expect(voids.ids).toEqual(['r1']))
  })

  it('leaves a release that is only saved to the two presses', () => {
    draw({ job: paid(), filings: [lien() as never, release() as never] })
    fireEvent.click(voidPress('r1'))
    expect(voidPress('r1').textContent).toBe('Confirm void')
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})
