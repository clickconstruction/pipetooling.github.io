/**
 * The certificate check's send-back and its email (punch list #416): the record first, then the email, the mail
 * service's own reason kept when the email does not go, and the email alone sent again. Every name here is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('../supabase', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }))
const sendGcTradeEmail = vi.fn()
vi.mock('../gc/tradeEmailIo', () => ({ sendGcTradeEmail: (...args: unknown[]) => sendGcTradeEmail(...args) }))

import { emailCertificateBack, sendCertificateBack } from './certificatesIo'

const ASK = { paperId: 'c1', sheetId: 'sheet-cedar', projectId: 'cedar', companyId: 'capped', job: 'Cedar Park Medical Office', missing: ['It is for work at 410 Sample Street.'] }
const WENT = { ok: true as const, companyId: 'capped', messageId: 'm1', emailSendLogId: null, to: ['office@capped.test'], already: false }

beforeEach(() => {
  rpc.mockReset()
  sendGcTradeEmail.mockReset()
  rpc.mockResolvedValue({ error: null })
})

describe('a certificate sent back', () => {
  it('keeps the record, then emails the company the lines it did not show', async () => {
    sendGcTradeEmail.mockResolvedValue(WENT)
    expect(await sendCertificateBack(ASK)).toEqual({ ok: true, value: { emailed: true, emailWords: '' } })
    expect(rpc).toHaveBeenCalledWith('document_builder_coi_send_back', { p_paper_id: 'c1', p_sheet_id: 'sheet-cedar', p_missing: ASK.missing })
    expect(sendGcTradeEmail).toHaveBeenCalledTimes(1)
    expect(sendGcTradeEmail.mock.calls[0]?.[0]).toMatchObject({ companyId: 'capped', kind: 'coi', projectId: 'cedar', lang: 'en', subject: 'Your certificate of insurance for Cedar Park Medical Office needs a change' })
  })

  it('says the mail service\'s own reason when the email does not go, and the record still stands', async () => {
    sendGcTradeEmail.mockResolvedValue({ ok: false, key: 'sendFailed', detail: 'Invalid `to` field.' })
    expect(await sendCertificateBack(ASK)).toEqual({ ok: true, value: { emailed: false, emailWords: 'It is marked as sent back. The email did not go out. The mail service said: Invalid `to` field.' } })
  })

  it('sends no email when the record is refused', async () => {
    rpc.mockResolvedValue({ error: { message: 'That company is not on a trade of this job.' } })
    const res = await sendCertificateBack(ASK)
    expect(res.ok).toBe(false)
    expect(sendGcTradeEmail).not.toHaveBeenCalled()
  })
})

describe('the email alone, sent again', () => {
  it('writes no record, and sends under a key of its own each time', async () => {
    sendGcTradeEmail.mockResolvedValue(WENT)
    expect(await emailCertificateBack(ASK)).toEqual({ emailed: true, reason: '' })
    expect(await emailCertificateBack(ASK)).toEqual({ emailed: true, reason: '' })
    expect(rpc).not.toHaveBeenCalled()
    const keys = sendGcTradeEmail.mock.calls.map((c) => (c[0] as { key: string }).key)
    expect(keys.every((k) => k.startsWith('c1:coi-back:'))).toBe(true)
    expect(new Set(keys).size).toBe(2)
  })

  it('hands back the reason when it does not go again', async () => {
    sendGcTradeEmail.mockResolvedValue({ ok: false, key: 'noEmail', detail: null })
    expect(await emailCertificateBack(ASK)).toEqual({ emailed: false, reason: 'No one at the company has an email for this kind of message. Call them.' })
  })
})
