import { beforeEach, describe, expect, it, vi } from 'vitest'

const sent = vi.hoisted(() => ({ calls: [] as Array<[string, Record<string, unknown>]> }))

vi.mock('../supabase', () => ({
  supabase: {
    functions: {
      invoke: (name: string, opts: { body: Record<string, unknown> }) => {
        sent.calls.push([name, opts.body])
        return Promise.resolve({ data: { ok: true, messageId: 'm-sent-1' }, error: null })
      },
    },
  },
}))

import type { EmailFileAsk } from '../documents/emailFileAsks'
import { supabaseReplyIo } from './replyIo'

const followUp = { addNote: vi.fn(), logCall: vi.fn(() => Promise.resolve('m-call-new')) }
const io = supabaseReplyIo(followUp)
const email = {
  contactId: '0f6a3c2e-1b7d-4e55-9a0c-3f2b8d1e4a01',
  channelId: '7c1d9e44-2a6b-4f03-8e5d-6b0a2c9f1d02',
  jobKey: 'bid:b3e8f0a1-9c2d-4e7f-a6b5-1d0c3e2f4a03',
  draft: { subject: 'Boerne Retail Shell: addendum 2 and the plans', greeting: 'Greg,', body: 'Here is addendum 2.', signature: ['Rosa'], footer: 'Click Construction.' },
}

beforeEach(() => {
  sent.calls.length = 0
})

describe('an email from the reply box (cut 3, its files cut 7e)', () => {
  it('sends the words alone as before when it has no files', async () => {
    await expect(io.sendEmail(email)).resolves.toBe('m-sent-1')
    expect(sent.calls[0]![0]).toBe('messages-email')
    expect(sent.calls[0]![1]).not.toHaveProperty('files')
    expect(sent.calls[0]![1]).toMatchObject({ subject: email.draft.subject, tie: { column: 'bid_id' } })
  })

  it('sends its files as the function takes them', async () => {
    const files: EmailFileAsk[] = [{ key: 'drive:drv-addendum-2', source: 'drive', ref: 'drvAddendum2000', path: null, name: 'Addendum 2.pdf', mime: '', way: 'file', page: null }]
    await io.sendEmail({ ...email, files })
    expect(sent.calls[0]![1].files).toEqual(files)
    await io.sendEmail({ ...email, files: [] })
    expect(sent.calls[1]![1]).not.toHaveProperty('files')
  })
})

describe('a text from the send window (cut 5, its link lines punch list #501 step 6a)', () => {
  const text = { contactId: '0f6a3c2e-1b7d-4e55-9a0c-3f2b8d1e4a01', channelId: '7c1d9e44-2a6b-4f03-8e5d-6b0a2c9f1d02', jobKey: 'pipeline:b3e8f0a1-9c2d-4e7f-a6b5-1d0c3e2f4a03', body: 'Here are 2 photos.', held: false }

  it('sends the words alone as before when it has no link lines', async () => {
    await expect(io.sendText(text)).resolves.toBe('m-sent-1')
    expect(sent.calls[0]![0]).toBe('quo-send')
    expect(Object.keys(sent.calls[0]![1]).sort()).toEqual(['body', 'channelId', 'contactId', 'held', 'tie'])
    await io.sendText({ ...text, links: [] })
    expect(sent.calls[1]![1]).not.toHaveProperty('links')
  })

  it('sends its link lines as the function takes them', async () => {
    const links = [{ text: 'Open them here: ', link: 'https://example.test/ph/BwcHBwcHBwcHBwcHBwcHBw' }]
    await io.sendText({ ...text, links })
    expect(sent.calls[0]![1].links).toEqual(links)
    expect(sent.calls[0]![1]).toMatchObject({ body: 'Here are 2 photos.', held: false, tie: { column: 'jobs_ledger_id' } })
  })
})

describe('the wait line’s words (v2.5538)', () => {
  it('reads whole, with the link’s words inside, and keeps every sentence plain', async () => {
    const { plainWordsFailures } = await import('../plainWords')
    const { TEXTS_WAIT, TEXTS_WAIT_HREF, TEXTS_WAIT_OTHERS, TEXTS_WAIT_PARTS } = await import('./replyIo')
    expect(TEXTS_WAIT).toBe(`${TEXTS_WAIT_PARTS.before}${TEXTS_WAIT_PARTS.link}${TEXTS_WAIT_PARTS.after}`)
    expect(TEXTS_WAIT).toContain('It is the first card on Settings → Phone and texts. Nothing else there is needed first.')
    expect(TEXTS_WAIT_HREF).toBe('/settings?tab=settings-phone-texts')
    expect(TEXTS_WAIT_OTHERS).toContain('the owner or a dev')
    for (const w of [TEXTS_WAIT, TEXTS_WAIT_OTHERS]) expect(plainWordsFailures(w), w).toEqual([])
  })
})

describe('a call the office made, logged from the reply box (punch list #140 PR 7)', () => {
  it('goes to Follow up’s own log_call with the job and the day as the presses take them', async () => {
    await expect(io.logCall('c-greg', { said: 'Thursday works', day: { ymd: '2026-10-23', words: null }, theirMove: true }, 'project:p1')).resolves.toBe('m-call-new')
    expect(followUp.logCall).toHaveBeenCalledWith('c-greg', 'Thursday works', { kind: 'project', id: 'p1' }, { ymd: '2026-10-23', words: null })
    await io.logCall('c-greg', { said: 'no answer', day: null, theirMove: false }, null)
    expect(followUp.logCall).toHaveBeenLastCalledWith('c-greg', 'no answer', null, null)
  })
})
