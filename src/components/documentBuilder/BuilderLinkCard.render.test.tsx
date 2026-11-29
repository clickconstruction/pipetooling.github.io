// @vitest-environment jsdom
/**
 * The link card on the Document builder tab (punch list #404, step 4): nothing is read until there is something
 * published, the link shows on the app's own address with Copy, a new link asks first and stops the old one, the
 * link is switched off and on, and a refusal names its reason.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

import { renderWithProviders } from '../../test/renderSmokeMocks'
import type { DocumentBuilderLinkOpen, DocumentBuilderLinkState } from '../../lib/documentBuilder/link'
import { documentBuilderLinkVisits, groupDocumentBuilderLinkVisitors, type DocumentBuilderLinkOpenRead, type DocumentBuilderLinkVisits } from '../../lib/documentBuilder/linkVisitors'
import type { BuilderLinkState } from '../../lib/documentBuilder/linkIo'
import { BuilderLinkCard, type BuilderLinkCardIo } from './BuilderLinkCard'

afterEach(cleanup)

const WORDS = { title: "This sheet's link", notPublished: "Publish this job's sheet first. A link then opens it.", on: 'Anyone with the link can read and print this one sheet.', off: 'The link is off.' }
const ON = (code = 'abcdefgh23456789', opened = 0): DocumentBuilderLinkState => ({ on: true, code, madeAt: '2026-11-20T15:00:00Z', opened, lastOpenedAt: opened ? '2026-11-21T15:00:00Z' : null })
const landed = (value: BuilderLinkState) => ({ ok: true as const, value })
/** The confirm window's own press, drawn after the card's. */
const last = (all: HTMLElement[]) => all[all.length - 1] as HTMLElement

function open(over: Partial<BuilderLinkCardIo> = {}, published = true) {
  const io = {
    read: vi.fn(async () => landed(ON())),
    make: vi.fn(async () => landed(ON('zyxwvuts98765432'))),
    end: vi.fn(async () => landed({ on: false })),
    copy: vi.fn(async () => true),
    ...over,
  }
  renderWithProviders(<BuilderLinkCard builderKey="insurance" sheetId="sheet-cedar" published={published} words={WORDS} io={io as unknown as BuilderLinkCardIo} />)
  return io
}

describe('BuilderLinkCard', () => {
  it('reads no link until something is published, and says what to do first', () => {
    const io = open({}, false)
    expect(screen.getByText("Publish this job's sheet first. A link then opens it.")).toBeTruthy()
    expect(io.read).not.toHaveBeenCalled()
  })

  it('shows the link on the app’s own address and copies it', async () => {
    const io = open()
    expect((await screen.findByTestId('builder-link-url')).textContent).toBe(`${window.location.origin}/d/abcdefgh23456789`)
    expect(io.read).toHaveBeenCalledWith('insurance', 'sheet-cedar')
    expect(screen.getByText(/Not opened by anyone outside yet\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Copy the link' }))
    expect(await screen.findByText('Copied')).toBeTruthy()
    expect(io.copy).toHaveBeenCalledWith(`${window.location.origin}/d/abcdefgh23456789`)
  })

  it('says so when the link is on and its address cannot be shown, and still offers a new one', async () => {
    const io = open({ read: vi.fn(async () => landed({ on: true, code: null, madeAt: '2026-11-20T15:00:00Z', opened: 2, lastOpenedAt: '2026-11-21T15:00:00Z' })) })
    expect(await screen.findByText(/its address can no longer be shown here\. It still opens for anyone who has it\./)).toBeTruthy()
    expect(screen.queryByTestId('builder-link-url')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Copy the link' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Switch the link off' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Make a new link' }))
    fireEvent.click(last(await screen.findAllByRole('button', { name: /Make a new link/ })))
    await waitFor(() => expect(io.make).toHaveBeenCalledWith('insurance', 'sheet-cedar'))
    expect((await screen.findByTestId('builder-link-url')).textContent).toBe(`${window.location.origin}/d/zyxwvuts98765432`)
  })

  it('says when and why a link is off: it closed with the last trade, or someone switched it off', async () => {
    open({ read: vi.fn(async () => landed({ on: false, endedAt: '2026-11-21T18:00:00Z', endedWhy: 'last_send_off' })) })
    expect(await screen.findByText(/^The link is off\. It closed on Nov 21, when the sheet came off the last trade's page\. The next send switches it on again\.$/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Switch the link on' })).toBeTruthy()
    cleanup()
    open({ read: vi.fn(async () => landed({ on: false, endedAt: '2026-11-21T18:00:00Z', endedWhy: 'off' })) })
    expect(await screen.findByText('The link is off. It was switched off on Nov 21.')).toBeTruthy()
    cleanup()
    open({ read: vi.fn(async () => landed({ on: false })) })
    expect(await screen.findByText('The link is off.')).toBeTruthy()
  })

  it('lists who opened it: an account by name, someone with none by where the open came from', async () => {
    const opens: DocumentBuilderLinkOpen[] = [
      { at: '2026-11-21T18:30:00Z', viewer: 'outside' as const, name: null, ip: '203.0.113.7', agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', device: { timeZone: 'America/Phoenix' } },
      { at: '2026-11-21T17:00:00Z', viewer: 'staff' as const, name: 'Dana Whitlock', ip: null, agent: null, device: {} },
    ]
    open({ read: vi.fn(async () => landed({ ...ON('abcdefgh23456789', 1), opens, opensTotal: 31 })) })
    const list = await screen.findByTestId('builder-link-opens')
    expect(list.textContent).toContain('Who opened it: 31 in all, the newest 2 below')
    expect(list.textContent).toContain('Someone with no account · 203.0.113.7 · Safari on iPhone · America/Phoenix')
    expect(list.textContent).toContain('Dana Whitlock · Has an account')
    expect(list.querySelectorAll('.vipLineLabel')).toHaveLength(2)
  })

  it('shows no list when nobody opened it, or when the function says nothing of opens', async () => {
    open({ read: vi.fn(async () => landed({ ...ON(), opens: [], opensTotal: 0 })) })
    await screen.findByTestId('builder-link-url')
    expect(screen.queryByTestId('builder-link-opens')).toBeNull()
    cleanup()
    open()
    await screen.findByTestId('builder-link-url')
    expect(screen.queryByTestId('builder-link-opens')).toBeNull()
  })

  it('reads the link again when told something outside the card may have moved it', async () => {
    const read = vi.fn(async () => landed(ON()))
    const io = { read, make: vi.fn(), end: vi.fn(), copy: vi.fn() } as unknown as BuilderLinkCardIo
    const view = renderWithProviders(<BuilderLinkCard builderKey="insurance" sheetId="sheet-cedar" published words={WORDS} refresh={0} io={io} />)
    await screen.findByTestId('builder-link-url')
    read.mockImplementation(async () => landed({ on: false, endedAt: '2026-11-21T18:00:00Z', endedWhy: 'last_send_off' }))
    view.rerender(<BuilderLinkCard builderKey="insurance" sheetId="sheet-cedar" published words={WORDS} refresh={1} io={io} />)
    expect(await screen.findByText(/It closed on Nov 21, when the sheet came off the last trade's page\./)).toBeTruthy()
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('says how often someone outside opened it', async () => {
    open({ read: vi.fn(async () => landed(ON('abcdefgh23456789', 3))) })
    expect(await screen.findByText(/Opened 3 times by someone outside, last on /)).toBeTruthy()
  })

  it('asks before a new link stops the old one, and shows the new one', async () => {
    const io = open()
    fireEvent.click(await screen.findByRole('button', { name: 'Make a new link' }))
    expect(await screen.findByText('The link you have now stops working. Anyone you gave it to needs the new one.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Keep this link' }))
    expect(io.make).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Make a new link' }))
    const confirm = last(await screen.findAllByRole('button', { name: 'Make a new link' }))
    fireEvent.click(confirm)
    await waitFor(() => expect(screen.getByTestId('builder-link-url').textContent).toBe(`${window.location.origin}/d/zyxwvuts98765432`))
    expect(io.make).toHaveBeenCalledWith('insurance', 'sheet-cedar')
  })

  it('switches the link off, after asking, and on again', async () => {
    const io = open()
    fireEvent.click(await screen.findByRole('button', { name: 'Switch the link off' }))
    const confirm = last(await screen.findAllByRole('button', { name: 'Switch the link off' }))
    fireEvent.click(confirm)
    expect(await screen.findByText('The link is off.')).toBeTruthy()
    expect(io.end).toHaveBeenCalledWith('insurance', 'sheet-cedar')
    fireEvent.click(screen.getByRole('button', { name: 'Switch the link on' }))
    expect((await screen.findByTestId('builder-link-url')).textContent).toBe(`${window.location.origin}/d/zyxwvuts98765432`)
  })

  it('names the reason when the link cannot be read or made', async () => {
    open({ read: vi.fn(async () => ({ ok: false as const, error: 'Only a dev manages a link for now.' })) })
    expect((await screen.findByRole('alert')).textContent).toBe('Only a dev manages a link for now.')
    cleanup()
    open({ read: vi.fn(async () => landed({ on: false })), make: vi.fn(async () => ({ ok: false as const, error: 'Publish it first. A link then opens it.' })) })
    fireEvent.click(await screen.findByRole('button', { name: 'Switch the link on' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Publish it first. A link then opens it.')
  })

  describe('who opened it, grouped into visitors (punch list #416, part 4)', () => {
    const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
    const MAC_DEVICE = { language: 'en-US', timeZone: 'America/Chicago', screen: '1728x1117', platform: 'MacIntel', touch: 'no' }
    const PHONE_DEVICE = { language: 'en-US', timeZone: 'America/Chicago', screen: '393x852', platform: 'iPhone', touch: 'yes' }
    const one = (over: Partial<DocumentBuilderLinkOpenRead>): DocumentBuilderLinkOpenRead => ({ at: '2026-11-21T21:02:00Z', viewer: 'outside', userId: null, name: null, ip: '203.0.113.7', agent: MAC, device: MAC_DEVICE, visitor: 'a'.repeat(32), ...over })
    const grouped = groupDocumentBuilderLinkVisitors([
      one({ at: '2026-11-23T15:40:00Z' }),
      one({ at: '2026-11-21T21:18:00Z' }),
      one({}),
      one({ at: '2026-11-24T22:12:00Z', visitor: 'b'.repeat(32), agent: PHONE, device: PHONE_DEVICE, ip: '198.51.100.24' }),
      one({ at: '2026-11-22T14:31:00Z', visitor: null, agent: PHONE, device: PHONE_DEVICE, ip: '198.51.100.80' }),
      one({ at: '2026-11-22T20:05:00Z', viewer: 'staff', userId: 'u1', name: 'ZZ Test Dana Dev', visitor: null, ip: null, agent: null, device: {} }),
    ])
    grouped.find((v) => v.match === 'mark')?.also.push({ kind: 'sheet', job: 'ZZ Test job two' }, { kind: 'builder', builder: 'sub-nda' })
    const visits: DocumentBuilderLinkVisits = documentBuilderLinkVisits(grouped, 6, 6, { count: 2, lastAt: '2026-11-25T15:00:00Z' })
    const withVisits = (v: DocumentBuilderLinkVisits) => open({ read: vi.fn(async () => landed({ ...ON('abcdefgh23456789', 5), opens: [], opensTotal: 6, visits: v })) })

    it('lists a row a visitor, with how often, when, and why several opens read as one', async () => {
      withVisits(visits)
      const list = await screen.findByTestId('builder-link-visitors')
      expect(list.textContent).toContain('Who opened it: 3 visitors, 6 opens')
      const rows = [...list.querySelectorAll('[data-link-visitor]')] as HTMLElement[]
      expect(rows.map((r) => r.getAttribute('data-link-visitor'))).toEqual(['outside', 'outside', 'account'])
      // The newest visitor first: the phone, by its details. Then the browser that kept its mark. Then the account.
      expect(rows[0]!.textContent).toContain('Someone with no account opened it 2 times')
      expect(rows[0]!.textContent).toContain('Looks like the same device')
      expect(rows[0]!.textContent).toContain('from 2 addresses · Safari on iPhone · America/Chicago')
      expect(rows[1]!.textContent).toContain('Someone with no account opened it 3 times')
      expect(rows[1]!.textContent).toContain('Same browser')
      expect(rows[1]!.textContent).toContain('First Nov 21, last Nov 23')
      expect(rows[1]!.textContent).toContain('203.0.113.7 · Chrome on Mac · America/Chicago')
      expect(rows[1]!.textContent).toContain('This browser also opened the sheet for ZZ Test job two and the Sub NDA builder.')
      expect(rows[2]!.textContent).toContain('ZZ Test Dana Dev opened it 1 time')
      expect(rows[2]!.textContent).toContain('Has an account')
      // The old list of single opens is not drawn beside it.
      expect(screen.queryByTestId('builder-link-opens')).toBeNull()
      // Each chip on the card is said once, under the list.
      expect(list.textContent).toContain('Same browser means the browser kept the mark')
      expect(list.textContent).toContain('Looks like the same device means no mark matched')
    })

    it('keeps each open under a press on its visitor, and offers none for one open', async () => {
      withVisits(visits)
      const list = await screen.findByTestId('builder-link-visitors')
      const presses = within(list).getAllByRole('button', { name: 'Show each open' })
      // Two visitors opened it more than once. The account opened it once and has no press.
      expect(presses).toHaveLength(2)
      expect(list.querySelector('[data-link-visitor-opens]')).toBeNull()
      fireEvent.click(presses[1] as HTMLElement)
      const shown = list.querySelector('[data-link-visitor-opens]') as HTMLElement
      expect(shown.querySelectorAll('.vipLineLabel')).toHaveLength(3)
      expect(shown.textContent).toContain('203.0.113.7')
      fireEvent.click(within(list).getByRole('button', { name: 'Hide each open' }))
      expect(list.querySelector('[data-link-visitor-opens]')).toBeNull()
    })

    it('says how often an old link was tried, and when last', async () => {
      withVisits(visits)
      const tries = (await screen.findByTestId('builder-link-visitors')).querySelector('[data-link-tries]') as HTMLElement
      expect(tries.textContent).toContain('An old link was tried 2 times. Last on Nov 25.')
      expect(tries.textContent).toContain('A try opens nothing.')
    })

    it('says the tries alone when nobody opened the link, and nothing at all when there is neither', async () => {
      withVisits(documentBuilderLinkVisits([], 0, 0, { count: 1, lastAt: '2026-11-25T15:00:00Z' }))
      const list = await screen.findByTestId('builder-link-visitors')
      expect(list.textContent).toContain('An old link was tried 1 time.')
      expect(list.textContent).not.toContain('Who opened it')
      cleanup()
      withVisits(documentBuilderLinkVisits([], 0, 0, null))
      await screen.findByTestId('builder-link-url')
      expect(screen.queryByTestId('builder-link-visitors')).toBeNull()
    })
  })
})
