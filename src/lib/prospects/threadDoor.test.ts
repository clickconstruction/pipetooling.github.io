import { describe, expect, it } from 'vitest'
import { threadHref, waitingOnUs } from './threadDoor'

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
