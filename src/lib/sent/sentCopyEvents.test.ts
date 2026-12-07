// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { SENT_COPY_FILED_EVENT, announceSentCopy, onSentCopyFiled } from './sentCopyEvents'

describe('a filed copy is announced to the lists that are open (finding 1020)', () => {
  it('hands a listener the jobs the copy is about, until it stops listening', () => {
    const heard = vi.fn()
    const stop = onSentCopyFiled(heard)
    announceSentCopy(['j1', 'j2'])
    announceSentCopy([])
    expect(heard.mock.calls).toEqual([[['j1', 'j2']], [[]]])
    stop()
    announceSentCopy(['j1'])
    expect(heard).toHaveBeenCalledTimes(2)
  })

  it('reads an event with no list, or a list of something else, as about no job', () => {
    const heard = vi.fn()
    const stop = onSentCopyFiled(heard)
    window.dispatchEvent(new Event(SENT_COPY_FILED_EVENT))
    window.dispatchEvent(new CustomEvent(SENT_COPY_FILED_EVENT, { detail: ['j1', 7, null] }))
    expect(heard.mock.calls).toEqual([[[]], [['j1']]])
    stop()
  })
})
