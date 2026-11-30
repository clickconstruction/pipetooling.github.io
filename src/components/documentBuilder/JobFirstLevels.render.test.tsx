// @vitest-environment jsdom
/**
 * Who sets the levels? (punch list #456, step 3), over a fake ask: the two ways on, the ask's box and its send about
 * the picked job, the question before an ask that moves a GC's one send, a GC already asked with the second press,
 * a job with no GC, the box *Send it anyway* on an unread revision, and what the card says when the GC does not
 * read or the send is refused. Every name here is made up.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { JobFirstHeld, JobFirstJob } from '../../lib/documentBuilder/jobFirst'
import type { JobGc } from '../../lib/documentBuilder/jobFirstIo'
import type { SendParty, SendRecord } from '../../lib/documentBuilder/send'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { JobFirstLevels, type JobAskIo } from './JobFirstLevels'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock()
})

afterEach(() => cleanup())

const JOB: JobFirstJob = { id: 'j1', name: 'ZZ Test clubhouse', number: 'J900', address: '200 Example Avenue', gcCustomerId: 'gc-1', gcName: 'Pennywhistle Builders', createdAt: '2026-11-29T15:00:00.000Z' }
const send = (over: Partial<SendRecord> = {}): SendRecord => ({ id: 's1', contactName: 'Dana Whitlock', contactEmail: 'dana@example.com', about: 'ZZ Test clubhouse', sentOn: '2026-11-29', sentRevision: 2, timesSent: 1, openedOn: null, openedRevision: null, ...over })
const party = (over: Partial<SendParty> = {}): SendParty => ({
  id: 'gc-1',
  name: 'Pennywhistle Builders',
  sub: '2 jobs with you',
  page: { state: 'on' },
  contacts: [{ name: 'Dana Whitlock', email: 'dana@example.com' }, { name: 'Lee Marsh', email: 'lee@example.com' }],
  jobs: [{ id: 'j1', label: 'ZZ Test clubhouse' }, { id: 'j2', label: 'ZZ Test annex' }],
  send: null,
  ...over,
})
const gc = (over: Partial<JobGc> = {}): JobGc => ({ party: party(), live: null, ...over })
const went = { ok: true as const, value: send() }

function fakeIo(over: Partial<JobAskIo> = {}): JobAskIo {
  return { readGc: vi.fn(async () => gc()), send: vi.fn(async () => went), turnPageOn: vi.fn(async () => ({ ok: true as const, value: true as const })), ...over }
}

function open(opts: { io?: JobAskIo; job?: JobFirstJob; revision?: number; unread?: string; mineHeld?: JobFirstHeld | null } = {}) {
  const onMine = vi.fn()
  const onAsked = vi.fn()
  const io = opts.io ?? fakeIo()
  renderWithProviders(<JobFirstLevels builderKey="sub-nda" today="2026-11-30" job={opts.job ?? JOB} revision={opts.revision ?? 2} unread={opts.unread ?? ''} mineHeld={opts.mineHeld ?? null} onMine={onMine} onAsked={onAsked} io={io} />)
  return { io, onMine, onAsked }
}

describe('JobFirstLevels', () => {
  it('offers the two ways on: Set them myself, and Ask the GC by name', async () => {
    const { io, onMine } = open()
    expect(screen.getByRole('heading', { level: 2, name: 'Who sets the levels?' })).toBeTruthy()
    const mine = screen.getByRole('button', { name: 'Set them myself' })
    expect(mine.style.minHeight).toBe('44px')
    fireEvent.click(mine)
    expect(onMine).toHaveBeenCalledTimes(1)
    const ask = await screen.findByRole('button', { name: 'Ask Pennywhistle Builders' })
    expect(ask.style.minHeight).toBe('44px')
    expect(io.readGc).toHaveBeenCalledWith('sub-nda', 'gc-1')
    expect(screen.getByText('They get an email and walk the same steps on their page. Their picks set nothing until you take them.')).toBeTruthy()
  })

  it('sends the builder to the GC about the picked job, to the person picked, and says it went', async () => {
    const readGc = vi.fn<JobAskIo['readGc']>().mockResolvedValueOnce(gc()).mockResolvedValue(gc({ party: party({ send: send() }), live: { aboutJobId: 'j1', sentOn: '2026-11-29' } }))
    const { io, onAsked } = open({ io: fakeIo({ readGc }) })
    fireEvent.click(await screen.findByRole('button', { name: 'Ask Pennywhistle Builders' }))
    expect(screen.getByText('Ask Pennywhistle Builders about ZZ Test clubhouse')).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: 'To' }), { target: { value: 'lee@example.com' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'A note to them' }), { target: { value: 'A made-up note.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send to Lee Marsh' }))
    await waitFor(() => expect(io.send).toHaveBeenCalledTimes(1))
    expect(io.send).toHaveBeenCalledWith({ builderKey: 'sub-nda', customerId: 'gc-1', aboutJobId: 'j1', contactEmail: 'lee@example.com', note: 'A made-up note.', why: 'first', anyway: false })
    await waitFor(() => expect(onAsked).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('Pennywhistle Builders was asked about ZZ Test clubhouse.')).toBeTruthy()
    // The card reads the GC again and now says they were asked, with the second press.
    expect(await screen.findByRole('button', { name: 'Send it again, Pennywhistle Builders' })).toBeTruthy()
    expect(document.querySelector('[data-levels-choice="ask"]')?.textContent).toContain('Asked Nov 29, about this job.')
  })

  it('asks first when the GC’s one send is about another job, and sends nothing on a no', async () => {
    const { io } = open({ io: fakeIo({ readGc: vi.fn(async () => gc({ party: party({ send: send({ about: 'ZZ Test annex' }) }), live: { aboutJobId: 'j2', sentOn: '2026-11-20' } })) }) })
    fireEvent.click(await screen.findByRole('button', { name: 'Ask Pennywhistle Builders' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send to Dana Whitlock' }))
    expect(await screen.findByText(/under ZZ Test annex now/)).toBeTruthy()
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByText(/under ZZ Test annex now/)).toBeNull())
    expect(io.send).not.toHaveBeenCalled()
    // A yes moves it: the same send, about the picked job.
    fireEvent.click(screen.getByRole('button', { name: 'Send to Dana Whitlock' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Move it and ask' }))
    await waitFor(() => expect(io.send).toHaveBeenCalledTimes(1))
    expect(vi.mocked(io.send).mock.calls[0]?.[0]).toMatchObject({ aboutJobId: 'j1', why: 'first' })
  })

  it('says a GC was asked already, about this job or about all their jobs, and sends the reminder to who it went to', async () => {
    const { io } = open({ io: fakeIo({ readGc: vi.fn(async () => gc({ party: party({ send: send({ about: null }) }), live: { aboutJobId: null, sentOn: '2026-11-28' } })) }) })
    const again = await screen.findByRole('button', { name: 'Send it again, Pennywhistle Builders' })
    expect(document.querySelector('[data-levels-choice="ask"]')?.getAttribute('data-ask')).toBe('asked')
    expect(document.querySelector('[data-levels-choice="ask"]')?.textContent).toContain('Asked Nov 28, about all their jobs with you.')
    fireEvent.click(again)
    await waitFor(() => expect(io.send).toHaveBeenCalledTimes(1))
    expect(vi.mocked(io.send).mock.calls[0]?.[0]).toMatchObject({ customerId: 'gc-1', contactEmail: 'dana@example.com', why: 'again' })
  })

  it('takes the box Send it anyway before an unread revision goes', async () => {
    const { io } = open({ unread: 'No attorney has read revision 2.' })
    fireEvent.click(await screen.findByRole('button', { name: 'Ask Pennywhistle Builders' }))
    const press = screen.getByRole('button', { name: 'Send to Dana Whitlock' }) as HTMLButtonElement
    expect(press.disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(press.disabled).toBe(false)
    fireEvent.click(press)
    await waitFor(() => expect(io.send).toHaveBeenCalledTimes(1))
    expect(vi.mocked(io.send).mock.calls[0]?.[0]).toMatchObject({ anyway: true })
  })

  it('holds the send while the standard words are not published, and says what to do first', async () => {
    open({ revision: 0 })
    fireEvent.click(await screen.findByRole('button', { name: 'Ask Pennywhistle Builders' }))
    expect((screen.getByRole('button', { name: 'Send to Dana Whitlock' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Publish the builder’s standard words first.')).toBeTruthy()
  })

  it('offers Turn their page on when the GC’s page is off, and never sends past it', async () => {
    const { io } = open({ io: fakeIo({ readGc: vi.fn(async () => gc({ party: party({ page: { state: 'off', offOn: '2026-11-20' } }) })) }) })
    fireEvent.click(await screen.findByRole('button', { name: 'Ask Pennywhistle Builders' }))
    expect((screen.getByRole('button', { name: 'Send to Dana Whitlock' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Turn their page on' }))
    await waitFor(() => expect(io.turnPageOn).toHaveBeenCalledWith('gc-1'))
    expect(io.send).not.toHaveBeenCalled()
  })

  it('has nobody to ask on a job that names no GC, and offers the page where one is named', async () => {
    const { io } = open({ job: { ...JOB, gcCustomerId: null, gcName: '' } })
    expect(await screen.findByText('This job names no GC, so there is nobody to ask. Name the GC on the job first.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open Jobs' }).getAttribute('href')).toBe('/jobs')
    expect(io.readGc).not.toHaveBeenCalled()
  })

  it('holds Set them myself with its reason, and still lets the GC be asked', async () => {
    const held: JobFirstHeld = { kind: 'held', lines: ['No paper in the Contract library is built from settings yet.', 'A controller or a dev builds one in Settings.'], door: null }
    const { onMine } = open({ mineHeld: held })
    const mine = screen.getByRole('button', { name: 'Set them myself' }) as HTMLButtonElement
    expect(mine.disabled).toBe(true)
    fireEvent.click(mine)
    expect(onMine).not.toHaveBeenCalled()
    expect(screen.getByText('No paper in the Contract library is built from settings yet. A controller or a dev builds one in Settings.')).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Ask Pennywhistle Builders' })).toBeTruthy()
  })

  it('names the reason when the GC does not read, and reads again on the press', async () => {
    const readGc = vi.fn<JobAskIo['readGc']>().mockRejectedValueOnce(new Error('permission denied for table customers')).mockResolvedValue(gc())
    open({ io: fakeIo({ readGc }) })
    expect((await screen.findByRole('status')).textContent).toContain('permission denied for table customers')
    fireEvent.click(screen.getByRole('button', { name: 'Read it again' }))
    expect(await screen.findByRole('button', { name: 'Ask Pennywhistle Builders' })).toBeTruthy()
  })

  it('names the reason when the send is refused, and keeps the box as it was typed', async () => {
    const { onAsked } = open({ io: fakeIo({ send: vi.fn(async () => ({ ok: false as const, error: 'Their page is off. Nothing was sent.' })) }) })
    fireEvent.click(await screen.findByRole('button', { name: 'Ask Pennywhistle Builders' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'A note to them' }), { target: { value: 'A made-up note.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send to Dana Whitlock' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Their page is off. Nothing was sent.')
    expect((screen.getByRole('textbox', { name: 'A note to them' }) as HTMLTextAreaElement).value).toBe('A made-up note.')
    expect(onAsked).not.toHaveBeenCalled()
  })
})
