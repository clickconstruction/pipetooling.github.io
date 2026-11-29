// @vitest-environment jsdom
/**
 * Render smokes for a builder on a GC's own page (punch list #404, step 9), against a fixture: the block says what it
 * is and that it is new, one about all their jobs leads and one about a job sits under that job's name, the press
 * opens the builder to walk and tells the office once, and the sample page tells nobody. A GC can look only. Every
 * name is made up, and the builder's contents are the placeholder fixture.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { customerBuildersFrom, type CustomerBuilder } from '../../lib/documentBuilder/customerPageBuilders'
import { WALKED_LINK_WORDS } from '../../lib/documentBuilder/linkPage'
import { SECRECY_PAPER_FIXTURE } from '../../lib/documentBuilder/secrecyPaper.fixture'
import { PICKS_PREVIEW_NOTE, PortalBuilders } from './PortalBuilders'
import { loadAhead } from '../../test/loadAhead'

// A host here draws this part lazily: it is read before the tests start, so no wait is on its first read.
loadAhead(() => import('../documentBuilder/DocumentBuilderFlow'))

vi.mock('../../lib/publicFunctionStaffHeaders', () => ({ staffAwarePublicHeaders: async () => ({ apikey: 'anon' }) }))

const TOKEN = 'tok-zz-0123456789abcdef'
const sent = (over: Record<string, unknown> = {}): CustomerBuilder =>
  customerBuildersFrom([{ sendId: 's1', builderKey: 'sub-nda', aboutJobId: null, aboutJob: null, revision: 2, contents: JSON.parse(JSON.stringify(SECRECY_PAPER_FIXTURE)), openedOn: null, opened: false, changed: false, ...over }])[0] as CustomerBuilder

type Call = { url: string; body: Record<string, unknown> | null }
let calls: Call[] = []
/** What the picks' function answers. Every other call answers ok. */
let picksAnswer: { status: number; json: Record<string, unknown> } | 'no signal' = { status: 200, json: { ok: true, sentOn: '2026-11-28' } }
beforeEach(() => {
  calls = []
  picksAnswer = { status: 200, json: { ok: true, sentOn: '2026-11-28' } }
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), body: typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null })
    if (String(url).endsWith('/submit-portal-request')) {
      if (picksAnswer === 'no signal') throw new TypeError('Failed to fetch')
      const answer = picksAnswer
      return { ok: answer.status < 300, status: answer.status, json: async () => answer.json } as Response
    }
    return { ok: true, status: 200, json: async () => ({ ok: true }) } as Response
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const block = (jobId?: string) => (jobId ? (document.querySelector(`[data-portal-builder-job="${jobId}"]`) as HTMLElement) : (document.querySelector('[data-portal-builders]') as HTMLElement))

describe('PortalBuilders', () => {
  it('draws nothing for a customer who was sent none', () => {
    render(<PortalBuilders builders={[]} token={TOKEN} company="Made-up Plumbing" />)
    expect(document.querySelector('[data-portal-builders]')).toBeNull()
  })

  it('says what it is, that it is new, and that they can only look', () => {
    render(<PortalBuilders builders={[sent()]} token={TOKEN} company="Made-up Plumbing" />)
    expect(screen.getByText('Secrecy on your jobs')).toBeTruthy()
    expect(screen.getByText('New')).toBeTruthy()
    expect(screen.getByText('See how Made-up Plumbing binds the people it brings onto your jobs. Pick a level and read what it asks.')).toBeTruthy()
    expect(screen.getByText('You can look. Nothing is sent.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open the Sub NDA builder' })).toBeTruthy()
  })

  it('puts one about all their jobs at the top, and one about a job under that job\u2019s name', () => {
    render(<PortalBuilders builders={[sent({ sendId: 'p', aboutJobId: 'j1', aboutJob: 'Pike Street clinic · Job 1180' }), sent({ sendId: 'a' })]} token={TOKEN} company="Made-up Plumbing" jobOrder={['j1']} />)
    const blocks = [...block().querySelectorAll('[data-portal-builder]')]
    expect(blocks).toHaveLength(2)
    expect(within(blocks[0] as HTMLElement).getByText('Secrecy on your jobs')).toBeTruthy()
    expect(within(block('j1')).getByText('Pike Street clinic · Job 1180')).toBeTruthy()
    expect(within(block('j1')).getByText('Secrecy on this job')).toBeTruthy()
  })

  it('opens the builder to walk, tells the office once, and drops the New chip', async () => {
    render(<PortalBuilders builders={[sent()]} token={TOKEN} company="Made-up Plumbing" />)
    fireEvent.click(screen.getByRole('button', { name: 'Open the Sub NDA builder' }))
    // The flow's first page: the disclaimer, as published.
    expect(await screen.findByText(SECRECY_PAPER_FIXTURE.notice.title)).toBeTruthy()
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0]?.url).toMatch(/\/functions\/v1\/document-builder-send$/)
    expect(calls[0]?.body).toEqual({ action: 'opened', portalToken: TOKEN, builderKey: 'sub-nda' })
    expect(screen.queryByText('New')).toBeNull()
    // Closing and opening again tells nobody twice.
    fireEvent.click(screen.getByRole('button', { name: 'Close the builder' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open the Sub NDA builder' }))
    await screen.findByText(SECRECY_PAPER_FIXTURE.notice.title)
    expect(calls).toHaveLength(1)
  })

  it('is a look only: the last step has no press of its own, and says so', async () => {
    render(<PortalBuilders builders={[sent()]} token={TOKEN} company="Made-up Plumbing" />)
    fireEvent.click(screen.getByRole('button', { name: 'Open the Sub NDA builder' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: SECRECY_PAPER_FIXTURE.notice.tick }))
    // Walk to the end: every step but the last has a Next.
    for (let i = 0; i < 12; i += 1) {
      const next = screen.queryByRole('button', { name: /^Next/ })
      if (!next) break
      fireEvent.click(next)
    }
    expect(screen.queryByRole('button', { name: /^Next/ })).toBeNull()
    expect(screen.getByText(WALKED_LINK_WORDS.lastStep)).toBeTruthy()
    expect(screen.queryByRole('button', { name: SECRECY_PAPER_FIXTURE.words.confirmPress })).toBeNull()
    expect(screen.queryByRole('button', { name: SECRECY_PAPER_FIXTURE.words.nothingPress })).toBeNull()
  })

  it('says it changed since they opened it, with the day they did', () => {
    render(<PortalBuilders builders={[sent({ changed: true, openedOn: '2026-11-21' })]} token={TOKEN} company="Made-up Plumbing" />)
    expect(screen.getByText('Changed since you opened it')).toBeTruthy()
    expect(screen.getByText('You opened this on Nov 21. You can look. Nothing is sent.')).toBeTruthy()
  })

  it('tells nobody from the sample page', async () => {
    render(<PortalBuilders builders={[sent()]} token="sample" company="Made-up Plumbing" />)
    fireEvent.click(screen.getByRole('button', { name: 'Open the Sub NDA builder' }))
    await screen.findByText(SECRECY_PAPER_FIXTURE.notice.title)
    expect(calls).toHaveLength(0)
  })
})

/** Opens the builder, ticks the first page's box and walks to the last step. */
async function walkToTheEnd() {
  fireEvent.click(screen.getByRole('button', { name: 'Open the Sub NDA builder' }))
  fireEvent.click(await screen.findByRole('checkbox', { name: SECRECY_PAPER_FIXTURE.notice.tick }))
  for (let i = 0; i < 12; i += 1) {
    const next = screen.queryByRole('button', { name: /^Next/ })
    if (!next) break
    fireEvent.click(next)
  }
  expect(screen.queryByRole('button', { name: /^Next/ })).toBeNull()
}
const picksCalls = () => calls.filter((c) => c.url.endsWith('/submit-portal-request'))
const SEND_PRESS = 'Send these picks to Made-up Plumbing'

describe('PortalBuilders, a builder that lets a GC send their picks (step 10)', () => {
  it('says so on the block, and the walk ends on a press that names who the picks go to', async () => {
    render(<PortalBuilders builders={[sent({ canSendPicks: true, picksSentOn: '2026-11-24' })]} token={TOKEN} company="Made-up Plumbing" />)
    expect(screen.getByText('You sent your picks on Nov 24. You can send your picks to Made-up Plumbing at the end. Nothing is set until they confirm.')).toBeTruthy()
    await walkToTheEnd()
    expect((screen.getByRole('button', { name: SEND_PRESS }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.getByText('Nothing is set until Made-up Plumbing confirms.')).toBeTruthy()
    // The look-only line is not here, and nothing was sent by walking.
    expect(screen.queryByText(WALKED_LINK_WORDS.lastStep)).toBeNull()
    expect(picksCalls()).toHaveLength(0)
  })

  it('sends the picks as they stand, once, and then says they went', async () => {
    render(<PortalBuilders builders={[sent({ canSendPicks: true })]} token={TOKEN} company="Made-up Plumbing" />)
    await walkToTheEnd()
    fireEvent.click(screen.getByRole('button', { name: SEND_PRESS }))
    expect(await screen.findByText('Sent on Nov 28. Made-up Plumbing will read your picks. Nothing is set until Made-up Plumbing confirms.')).toBeTruthy()
    expect(picksCalls()).toHaveLength(1)
    const body = picksCalls()[0]?.body as Record<string, unknown>
    expect(body).toMatchObject({ token: TOKEN, kind: 'builder_picks', sendId: 's1', revision: 2 })
    expect(typeof body.noticeReadAt).toBe('string')
    const settings = body.settings as { off: boolean; basis: string; topics: Record<string, string> }
    expect(settings.off).toBe(false)
    expect(Object.keys(settings.topics)).toEqual(SECRECY_PAPER_FIXTURE.topics.map((t) => t.key))
    // The same picks do not go twice by a second tap.
    const press = screen.getByRole('button', { name: SEND_PRESS }) as HTMLButtonElement
    expect(press.disabled).toBe(true)
    fireEvent.click(press)
    expect(picksCalls()).toHaveLength(1)
    expect(document.querySelector('[data-portal-builder-picks="sent"]')).not.toBeNull()
  })

  it('says a refusal the page knows under the press, in the function\u2019s own words', async () => {
    picksAnswer = { status: 409, json: { error: 'This builder changed since you opened it. Reload the page to see the new one.', code: 'changed' } }
    render(<PortalBuilders builders={[sent({ canSendPicks: true })]} token={TOKEN} company="Made-up Plumbing" />)
    await walkToTheEnd()
    fireEvent.click(screen.getByRole('button', { name: SEND_PRESS }))
    expect(await screen.findByText('This builder changed since you opened it. Reload the page to see the new one. Your picks were not sent.')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says any other refusal by its class, never the server\u2019s words, and offers the office\u2019s number', async () => {
    picksAnswer = { status: 500, json: { error: 'relation "document_builder_picks" does not exist' } }
    render(<PortalBuilders builders={[sent({ canSendPicks: true })]} token={TOKEN} company="Made-up Plumbing" phone="555-0100" />)
    await walkToTheEnd()
    fireEvent.click(screen.getByRole('button', { name: SEND_PRESS }))
    expect(await screen.findByText('Your picks were not sent.')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Please call the office.')
    expect(document.body.textContent).not.toContain('document_builder_picks')
    // The press is live again.
    expect((screen.getByRole('button', { name: SEND_PRESS }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('with no signal says so and offers Try again, which sends the same picks', async () => {
    picksAnswer = 'no signal'
    render(<PortalBuilders builders={[sent({ canSendPicks: true })]} token={TOKEN} company="Made-up Plumbing" />)
    await walkToTheEnd()
    fireEvent.click(screen.getByRole('button', { name: SEND_PRESS }))
    const alert = await screen.findByRole('alert')
    picksAnswer = { status: 200, json: { ok: true, sentOn: '2026-11-28' } }
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/^Sent on Nov 28\./)).toBeTruthy()
    expect(picksCalls()).toHaveLength(2)
    expect(picksCalls()[1]?.body?.settings).toEqual(picksCalls()[0]?.body?.settings)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('sends nothing from the sample page: the press is dead and says it is a preview', async () => {
    render(<PortalBuilders builders={[sent({ canSendPicks: true })]} token="sample" company="Made-up Plumbing" />)
    await walkToTheEnd()
    const press = screen.getByRole('button', { name: SEND_PRESS }) as HTMLButtonElement
    expect(press.disabled).toBe(true)
    expect(screen.getByText(PICKS_PREVIEW_NOTE)).toBeTruthy()
    fireEvent.click(press)
    expect(calls).toHaveLength(0)
  })
})
