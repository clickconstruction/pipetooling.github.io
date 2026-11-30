// @vitest-environment jsdom
/**
 * The builder's words on a job (punch list #456, step 7), against a fixture: the first press that makes the paper in a
 * packet the person picks, the press that moves changed words, the paper that already holds them, the line about a
 * paper with no clause and its door, a refusal said in words, and the retry panel when the read fails. Every name is
 * made up and the builder is the placeholder fixture.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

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
import type { PaperDef } from '../../lib/documentBuilder/documentBuilder'
import { FEED_WORDS as W, settingsListFromBuilder, type FedPaper } from '../../lib/documentBuilder/feedsLibrary'
import type { FeedRead } from '../../lib/documentBuilder/feedsLibraryIo'
import { SECRECY_PAPER_FIXTURE as BUILDER } from '../../lib/documentBuilder/secrecyPaper.fixture'
import { BuilderFeedsCard, type BuilderFeedsIo } from './BuilderFeedsCard'

afterEach(cleanup)

const PACKETS = [
  { id: 'p1', name: 'Site papers' },
  { id: 'p2', name: 'Hiring' },
]
const fedPaper = (over: Partial<FedPaper> = {}): FedPaper => ({ id: 'book-1', name: 'Sub NDA', revision: 2, settingsDef: settingsListFromBuilder(BUILDER, null).def, liveClauses: 0, ...over })

function draw(read: FeedRead | (() => Promise<FeedRead>), over: Partial<BuilderFeedsIo> = {}, published: PaperDef | null = BUILDER) {
  const io = {
    read: vi.fn(typeof read === 'function' ? read : async () => read),
    make: vi.fn(async () => ({ ok: true as const, value: { id: 'book-1', revision: 1 } })),
    move: vi.fn(async () => ({ ok: true as const, value: { revision: 3 } })),
    ...over,
  }
  renderWithProviders(<BuilderFeedsCard builderKey="sub-nda" name="Sub NDA" published={published} revision={1} io={io as unknown as BuilderFeedsIo} />)
  return io
}

const press = () => screen.getByRole('button', { name: W.press }) as HTMLButtonElement

describe('BuilderFeedsCard', () => {
  it('makes the paper on the first press, in the packet that was picked, then reads again', async () => {
    const io = draw({ papers: [], packets: PACKETS })
    expect(await screen.findByText(W.make('Sub NDA'))).toBeTruthy()
    // The press waits on a packet.
    expect(press().disabled).toBe(true)
    fireEvent.change(screen.getByRole('combobox', { name: W.packet }), { target: { value: 'p1' } })
    expect(press().disabled).toBe(false)
    fireEvent.click(press())
    await waitFor(() => expect(io.make).toHaveBeenCalledTimes(1))
    const asked = vi.mocked(io.make).mock.calls[0]?.[0] as { builderKey: string; packetId: string; name: string; def: { settings: unknown[]; levels: unknown[] } }
    expect(asked).toMatchObject({ builderKey: 'sub-nda', packetId: 'p1', name: 'Sub NDA' })
    expect(asked.def.settings).toHaveLength(BUILDER.topics.length)
    expect(asked.def.levels).toHaveLength(BUILDER.levels.length)
    await waitFor(() => expect(io.read).toHaveBeenCalledTimes(2))
  })

  it('says which paper it feeds, its revision and its clauses, and has nothing to press when the words are there', async () => {
    draw({ papers: [fedPaper({ liveClauses: 5 })], packets: PACKETS })
    expect(await screen.findByText(W.same)).toBeTruthy()
    expect(screen.getByText('Sub NDA')).toBeTruthy()
    expect(document.querySelector('[data-builder-feeds]')?.getAttribute('data-builder-feeds')).toBe('same')
    expect(screen.queryByRole('button', { name: W.press })).toBeNull()
    expect(screen.queryByText(W.noClause)).toBeNull()
    expect(screen.getByRole('link', { name: W.door }).getAttribute('href')).toBe('/settings?tab=settings-clauses#settings-clause-paper-book-1')
  })

  it('says a paper with no clause cannot be required yet, and opens where its words are typed', async () => {
    draw({ papers: [fedPaper()], packets: PACKETS })
    expect(await screen.findByText(W.noClause)).toBeTruthy()
    expect(screen.getByRole('link', { name: W.door })).toBeTruthy()
  })

  it('moves the words when the published builder differs from the paper', async () => {
    const changed: PaperDef = { ...BUILDER, levels: BUILDER.levels.map((l) => (l.id === 'gov' ? { ...l, name: 'Raised' } : l)) }
    const io = draw({ papers: [fedPaper()], packets: PACKETS }, {}, changed)
    expect(await screen.findByText(W.move)).toBeTruthy()
    fireEvent.click(press())
    await waitFor(() => expect(io.move).toHaveBeenCalledTimes(1))
    const [paperId, def] = vi.mocked(io.move).mock.calls[0] as unknown as [string, { levels: Array<{ key: string; label: string }> }]
    expect(paperId).toBe('book-1')
    expect(def.levels.find((l) => l.key === 'gov')?.label).toBe('Raised')
    expect(io.make).not.toHaveBeenCalled()
  })

  it('says the database’s reason when the words do not move, and keeps the press', async () => {
    const io = draw({ papers: [fedPaper({ settingsDef: null })], packets: PACKETS }, { move: vi.fn(async () => ({ ok: false as const, error: 'A live clause is tied to a setting or a choice this list drops. Change that clause first.' })) })
    fireEvent.click(await screen.findByRole('button', { name: W.press }))
    expect((await screen.findByRole('alert')).textContent).toContain('A live clause is tied')
    expect(io.move).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(press().disabled).toBe(false))
  })

  it('waits on a publish, and names two papers that claim one builder', async () => {
    draw({ papers: [], packets: PACKETS }, {}, null)
    expect(await screen.findByText(W.unpublished)).toBeTruthy()
    expect(screen.queryByRole('button', { name: W.press })).toBeNull()
    cleanup()
    draw({ papers: [fedPaper(), fedPaper({ id: 'book-2', name: 'Sub NDA, a copy' })], packets: PACKETS })
    expect(await screen.findByText(W.two(['Sub NDA', 'Sub NDA, a copy']))).toBeTruthy()
    expect(screen.queryByRole('button', { name: W.press })).toBeNull()
  })

  it('says a library with no packet has nowhere to keep the paper', async () => {
    draw({ papers: [], packets: [] })
    expect(await screen.findByText(W.noPacket)).toBeTruthy()
    expect(press().disabled).toBe(true)
  })

  it('offers Retry when the read fails', async () => {
    draw(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await screen.findByRole('button', { name: /Retry/ })).toBeTruthy()
  })
})
