import { describe, expect, it, vi } from 'vitest'
import { CONTRACT_LINK_GONE_WORDS } from './contractAcceptLink'
import { CONTRACT_SIGN_UNCONFIRMED_WORDS, SIGN_RESEND_PAUSE_MS, sendOnceMore, signGoneWords } from './contractSignResend'

const lost = new TypeError('Load failed')
const noAnswer = (e: unknown) => e === lost

function setUp(answers: Array<'lost' | 'boom' | string>) {
  const pauses: number[] = []
  let losts = 0
  const send = vi.fn(async () => {
    const next = answers.shift()
    if (next === 'lost') throw lost
    if (next === 'boom') throw new Error('boom')
    return next as string
  })
  const run = () => sendOnceMore(send, { noAnswer, pause: async (ms) => void pauses.push(ms), onLost: () => void (losts += 1) })
  return { send, run, pauses, losts: () => losts }
}

describe('sendOnceMore (finding 715)', () => {
  it('an answered send is sent once, with no pause', async () => {
    const t = setUp(['signed'])
    expect(await t.run()).toBe('signed')
    expect(t.send).toHaveBeenCalledTimes(1)
    expect(t.pauses).toEqual([])
    expect(t.losts()).toBe(0)
  })

  it('a send refused with no answer is sent once more after the pause, and the page is told it was lost', async () => {
    const t = setUp(['lost', 'signed'])
    expect(await t.run()).toBe('signed')
    expect(t.send).toHaveBeenCalledTimes(2)
    expect(t.pauses).toEqual([SIGN_RESEND_PAUSE_MS])
    expect(t.losts()).toBe(1)
  })

  it('two refusals: the second is thrown as it came, and nothing is sent a third time', async () => {
    const t = setUp(['lost', 'lost', 'signed'])
    await expect(t.run()).rejects.toBe(lost)
    expect(t.send).toHaveBeenCalledTimes(2)
    expect(t.pauses).toEqual([SIGN_RESEND_PAUSE_MS])
    expect(t.losts()).toBe(2)
  })

  it('an error that is not a lost connection is thrown at once and never sent again', async () => {
    const t = setUp(['boom', 'signed'])
    await expect(t.run()).rejects.toThrow('boom')
    expect(t.send).toHaveBeenCalledTimes(1)
    expect(t.pauses).toEqual([])
    expect(t.losts()).toBe(0)
  })

  it('a lost send and then another kind of error: thrown, and counted lost once', async () => {
    const t = setUp(['lost', 'boom'])
    await expect(t.run()).rejects.toThrow('boom')
    expect(t.send).toHaveBeenCalledTimes(2)
    expect(t.losts()).toBe(1)
  })
})

describe('signGoneWords', () => {
  it('a 404 with every send answered is a replaced link (finding 691)', () => {
    expect(signGoneWords(false)).toBe(CONTRACT_LINK_GONE_WORDS)
  })

  it('a 404 after a send went unanswered never says the link is dead: the signature may be on file (finding 698)', () => {
    const words = signGoneWords(true)
    expect(words).toBe(CONTRACT_SIGN_UNCONFIRMED_WORDS)
    expect(words).not.toContain('no longer works')
    expect(words).toContain('may already be on file')
    // Plain words: one idea a sentence, none over 20 words.
    for (const sentence of words.split('. ')) expect(sentence.split(' ').length).toBeLessThanOrEqual(20)
  })
})
