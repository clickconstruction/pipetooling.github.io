import { describe, expect, it } from 'vitest'
import { deckCallLine, threadHref, threadLineFailed, waitingOnUs } from './threadDoor'

describe('threadHref', () => {
  it('opens the thread window over Messages', () => {
    expect(threadHref('ct-1')).toBe('/messages?thread=ct-1')
  })
})

describe('waitingOnUs', () => {
  const threads = [
    { prospect_id: 'p1', state: 'waiting' },
    { prospect_id: 'p2', state: 'done' },
    { prospect_id: 'p3', state: 'snoozed' },
    { prospect_id: 's1', state: 'waiting' },
    { prospect_id: null, state: 'waiting' },
  ]
  it('counts the lane’s people whose thread is in Waiting', () => {
    expect(waitingOnUs(threads, (id) => id.startsWith('p'))).toBe(1)
    expect(waitingOnUs(threads, (id) => id.startsWith('s'))).toBe(1)
    expect(waitingOnUs([], () => true)).toBe(0)
  })
})

describe('deckCallLine', () => {
  it('an Answered with the caller’s words is a logged call', () => {
    expect(deckCallLine('answered', '  Send plans Thursday ')).toEqual({ kind: 'call', said: 'Send plans Thursday' })
  })

  it('an Answered with nothing typed is a team note, since a logged call carries their words', () => {
    expect(deckCallLine('answered', '')).toEqual({ kind: 'note', body: 'Called from Prospects. They answered.' })
    expect(deckCallLine('answered', null)).toEqual({ kind: 'note', body: 'Called from Prospects. They answered.' })
  })

  it('a call nobody picked up is a team note, with what was typed', () => {
    expect(deckCallLine('didnt_answer', '')).toEqual({ kind: 'note', body: 'Called from Prospects. No answer.' })
    expect(deckCallLine('didnt_answer', 'Left a voicemail')).toEqual({ kind: 'note', body: 'Called from Prospects. No answer. Left a voicemail' })
  })

  it('says the call is kept when the thread does not take its line', () => {
    expect(threadLineFailed('Only the office team can log a call.')).toBe('The call is on the deck. Their Messages thread did not take it: Only the office team can log a call.')
  })
})
