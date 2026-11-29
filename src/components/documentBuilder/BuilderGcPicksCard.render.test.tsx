// @vitest-environment jsdom
/**
 * What a GC can do, and the picks they sent (punch list #404, step 10), against a fixture: the two choices with the
 * one that is on, the switch and its refusal, the list newest first with *New*, Open showing each topic and marking
 * the send as read, and the retry panel when the read fails. Every name is made up and the paper is the placeholder
 * fixture.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

// The retry panel reads who is signed in.
vi.mock('../../hooks/useAuth', () => {
  const auth = () => ({ role: 'dev', user: { id: 'u1' } })
  return { useAuth: auth, useOptionalAuth: auth }
})

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { parsePaperDef } from '../../lib/documentBuilder/definition'
import { startSettings, withBasis, withTopic, type PaperDef } from '../../lib/documentBuilder/documentBuilder'
import { GC_CAN_WORDS, gcPicksRowFrom, type GcPicksRow } from '../../lib/documentBuilder/gcPicks'
import { SECRECY_PAPER_FIXTURE } from '../../lib/documentBuilder/secrecyPaper.fixture'
import { BuilderGcPicksCard, type BuilderGcPicksIo } from './BuilderGcPicksCard'

afterEach(cleanup)

const parsed = parsePaperDef(JSON.parse(JSON.stringify(SECRECY_PAPER_FIXTURE)))
if (!parsed.ok) throw new Error('the fixture is not a paper')
const DEF: PaperDef = parsed.def
const ELEVATED = withBasis(DEF, startSettings(DEF), 'gov')
const ONE_OFF = withTopic(DEF, ELEVATED, 'photos', 'strict')
const row = (over: Record<string, unknown> = {}, name = 'Northgate Sample Builders'): GcPicksRow =>
  gcPicksRowFrom({ id: 'p1', send_id: 's1', revision: 2, settings: ONE_OFF, sent_at: '2026-11-21T18:00:00Z', read_at: null, read_by_name: '', ...over }, name) as GcPicksRow

function open(over: Partial<BuilderGcPicksIo> = {}, props: { def?: PaperDef | null; revision?: number } = {}) {
  const io = {
    read: vi.fn(async () => ({ canSend: true, rows: [row()] })),
    setCan: vi.fn(async (_key: string, on: boolean) => ({ ok: true as const, value: on })),
    markRead: vi.fn(async () => ({ ok: true as const, value: { readAt: '2026-11-22T15:00:00Z', readByName: 'Dana Dev' } })),
    ...over,
  }
  renderWithProviders(<BuilderGcPicksCard builderKey="sub-nda" def={props.def === undefined ? DEF : props.def} revision={props.revision ?? 2} io={io as unknown as BuilderGcPicksIo} />)
  return io
}
const choice = (label: string) => screen.getByRole('button', { name: new RegExp(`^${label}`) })

describe('BuilderGcPicksCard', () => {
  it('starts on Look only, with no list until a GC may send or has sent', async () => {
    const io = open({ read: vi.fn(async () => ({ canSend: false, rows: [] })) })
    expect(await screen.findByText(GC_CAN_WORDS.title)).toBeTruthy()
    expect(io.read).toHaveBeenCalledWith('sub-nda')
    expect(choice(GC_CAN_WORDS.look.label).getAttribute('aria-pressed')).toBe('true')
    expect(choice(GC_CAN_WORDS.send.label).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText(GC_CAN_WORDS.send.says)).toBeTruthy()
    expect(screen.queryByText(GC_CAN_WORDS.list)).toBeNull()
  })

  it('switches to Look, then send their picks, and the empty list says what fills it', async () => {
    const io = open({ read: vi.fn(async () => ({ canSend: false, rows: [] })) })
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${GC_CAN_WORDS.send.label}`) }))
    await waitFor(() => expect(choice(GC_CAN_WORDS.send.label).getAttribute('aria-pressed')).toBe('true'))
    expect(io.setCan).toHaveBeenCalledWith('sub-nda', true)
    expect(screen.getByText(GC_CAN_WORDS.list)).toBeTruthy()
    const empty = document.querySelector('[data-empty-state]') as HTMLElement
    expect(empty.textContent).toBe('Nothing waiting on you. A GC’s picks show here when they send them.')
    // Pressing the choice that is already on writes nothing.
    fireEvent.click(choice(GC_CAN_WORDS.send.label))
    expect(io.setCan).toHaveBeenCalledTimes(1)
  })

  it('says why a switch did not land, and leaves the choice as it was', async () => {
    open({ read: vi.fn(async () => ({ canSend: false, rows: [] })), setCan: vi.fn(async () => ({ ok: false as const, error: 'What a GC can do was not changed. Only a dev changes it while the Document builder is built.' })) })
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${GC_CAN_WORDS.send.label}`) }))
    expect((await screen.findByRole('alert')).textContent).toBe('What a GC can do was not changed. Only a dev changes it while the Document builder is built.')
    expect(choice(GC_CAN_WORDS.look.label).getAttribute('aria-pressed')).toBe('true')
  })

  it('lists a GC’s picks with who, the day, the level and New', async () => {
    open({ read: vi.fn(async () => ({ canSend: true, rows: [row(), row({ id: 'p0', sent_at: '2026-11-19T18:00:00Z', read_at: '2026-11-20T15:00:00Z', read_by_name: 'Dana Dev', settings: ELEVATED }, 'Harlan Sample Construction')] })) })
    const list = await screen.findByTestId('builder-gc-picks-list')
    expect(within(list).getByText('2 sends, 1 not read yet.')).toBeTruthy()
    const rows = [...list.querySelectorAll('[data-gc-picks-row]')] as HTMLElement[]
    expect(rows.map((r) => r.getAttribute('data-gc-picks-row'))).toEqual(['p1', 'p0'])
    expect(within(rows[0]!).getByText('Northgate Sample Builders')).toBeTruthy()
    expect(within(rows[0]!).getByText('Nov 21')).toBeTruthy()
    expect(within(rows[0]!).getByText('Elevated, 1 page off it')).toBeTruthy()
    expect(within(rows[0]!).getByText('New')).toBeTruthy()
    expect(within(rows[1]!).getByText('Elevated')).toBeTruthy()
    expect(within(rows[1]!).queryByText('New')).toBeNull()
    // The picks are closed until asked for.
    expect(list.querySelector('[data-gc-picks-open]')).toBeNull()
  })

  it('Open shows where they put each topic, and marks the send as read by whoever opened it', async () => {
    const io = open()
    const press = await screen.findByRole('button', { name: 'Open the picks from Northgate Sample Builders, Nov 21' })
    fireEvent.click(press)
    const shown = document.querySelector('[data-gc-picks-open="p1"]') as HTMLElement
    for (const topic of DEF.topics) expect(within(shown).getByText(topic.label)).toBeTruthy()
    expect(within(shown).getByText('Strict')).toBeTruthy()
    expect(within(shown).getAllByText(/off their basis/)).toHaveLength(1)
    await waitFor(() => expect(within(shown).getByText('Read by Dana Dev on Nov 22.')).toBeTruthy())
    expect(io.markRead).toHaveBeenCalledWith('p1')
    expect(screen.queryByText('New')).toBeNull()
    expect(screen.getByText('1 send, all read.')).toBeTruthy()
    // Closing and opening again marks nothing twice.
    fireEvent.click(screen.getByRole('button', { name: 'Close the picks from Northgate Sample Builders, Nov 21' }))
    expect(document.querySelector('[data-gc-picks-open]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open the picks from Northgate Sample Builders, Nov 21' }))
    expect(io.markRead).toHaveBeenCalledTimes(1)
  })

  it('shows the picks even when the read mark is refused, and says why', async () => {
    open({ markRead: vi.fn(async () => ({ ok: false as const, error: 'Training mode is read-only. Nothing was changed.' })) })
    fireEvent.click(await screen.findByRole('button', { name: /^Open the picks from/ }))
    expect((await screen.findByRole('alert')).textContent).toBe('Training mode is read-only. Nothing was changed.')
    expect(document.querySelector('[data-gc-picks-open="p1"]')).not.toBeNull()
    expect(screen.getByText('New')).toBeTruthy()
  })

  it('says when the builder moved on since they picked', async () => {
    open({}, { revision: 3 })
    fireEvent.click(await screen.findByRole('button', { name: /^Open the picks from/ }))
    expect(screen.getByText('Picked on revision 2. The builder is on revision 3 now.')).toBeTruthy()
  })

  it('keeps the list of picks already sent after a switch back to Look only', async () => {
    open({ read: vi.fn(async () => ({ canSend: false, rows: [row()] })) })
    expect(await screen.findByText(GC_CAN_WORDS.list)).toBeTruthy()
    expect(choice(GC_CAN_WORDS.look.label).getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelector('[data-gc-picks-row="p1"]')).not.toBeNull()
  })

  it('before the first publish says to publish, and lists nothing', async () => {
    open({ read: vi.fn(async () => ({ canSend: true, rows: [] })) }, { def: null, revision: 0 })
    expect(await screen.findByText('Publish the builder first. A GC is sent the published one.')).toBeTruthy()
    expect(screen.queryByText(GC_CAN_WORDS.list)).toBeNull()
  })

  it('with no signal offers Retry, and reads again', async () => {
    const read = vi.fn<BuilderGcPicksIo['read']>().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue({ canSend: true, rows: [row()] })
    open({ read })
    fireEvent.click(await screen.findByRole('button', { name: /retry/i }))
    expect(await screen.findByText(GC_CAN_WORDS.list)).toBeTruthy()
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('a refused read says its reason, as a database before the migration\u2019s push would, and draws no choice', async () => {
    open({ read: vi.fn<BuilderGcPicksIo['read']>().mockRejectedValue({ message: 'relation "document_builder_picks" does not exist', code: '42P01' }) })
    await waitFor(() => expect(document.body.textContent).toContain('relation "document_builder_picks" does not exist'))
    expect(screen.queryByText(GC_CAN_WORDS.title)).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(`^${GC_CAN_WORDS.send.label}`) })).toBeNull()
  })
})
