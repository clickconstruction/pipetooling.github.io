import { describe, expect, it } from 'vitest'
import { WAIT_TAKE_OFF_LABEL, waitTakeOffAsk } from './waitTakeOff'

/** Every name is made up. */
const delivery = { kind: 'delivery' as const, title: ' ZZ Test cast iron ', lineIds: ['a', 'b'] }

describe('taking a wait off the schedule asks first (finding 1097)', () => {
  it('names the wait, what stops waiting on it, and that it cannot be put back', () => {
    const ask = waitTakeOffAsk(delivery, { count: 0, newest: null })
    expect(ask).toEqual({ title: 'Take “ZZ Test cast iron” off the schedule?', message: 'The 2 lines it holds stop waiting on it. It cannot be put back.', confirmLabel: 'Take it off' })
    expect(waitTakeOffAsk({ ...delivery, lineIds: ['a'] }, { count: 0, newest: null }).message).toBe('The one line it holds stops waiting on it. It cannot be put back.')
    expect(waitTakeOffAsk({ ...delivery, lineIds: [], title: ' ' }, { count: 0, newest: null })).toMatchObject({ title: 'Take this off the schedule?', message: 'It holds no work. It cannot be put back.' })
    expect(WAIT_TAKE_OFF_LABEL).not.toMatch(/^(ok|yes|confirm)$/i)
  })

  it('says the arrival goes with it when there is one, with who said what', () => {
    expect(waitTakeOffAsk(delivery, { count: 1, newest: { answer: 'short', by: 'Ana Reyes' } }).message).toBe(
      'The 2 lines it holds stop waiting on it. Ana Reyes said some of it is missing. That goes with it: the hour, the place and the ticket’s photo. It cannot be put back.',
    )
    expect(waitTakeOffAsk(delivery, { count: 3, newest: { answer: 'all', by: ' ' } }).message).toBe(
      'The 2 lines it holds stop waiting on it. Someone on site said all of it is here. 3 answers are kept in all. That goes with it: the hour, the place and the ticket’s photo. It cannot be put back.',
    )
  })

  it('says what may go when the arrivals could not be read, and nothing of arrivals for a permit', () => {
    expect(waitTakeOffAsk(delivery, null).message).toBe('The 2 lines it holds stop waiting on it. If someone on site said this load came, what they said goes with it. It cannot be put back.')
    expect(waitTakeOffAsk({ kind: 'permit', title: 'ZZ Test permit', lineIds: ['a'] }, null).message).toBe('The one line it holds stops waiting on it. It cannot be put back.')
  })
})
