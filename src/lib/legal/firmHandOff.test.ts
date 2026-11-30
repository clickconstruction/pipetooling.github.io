import { describe, expect, it } from 'vitest'
import { coveredBy, handOffButton, handOffDoneWords, handOffErrorWords, handOffHold, handOffWords, receiverName, retireHold, retireReadyWords, retireWithHandOffHold, type HandOffInput } from './firmHandOff'

const COVERAGE = new Map([
  ['Travis', { first: 'sedge', also: [] }],
  ['Williamson', { first: 'sedge', also: [] }],
  ['Bell', { first: 'sedge', also: [] }],
  ['Hays', { first: 'sedge', also: [] }],
  ['Comal', { first: 'alamo', also: ['sedge'] }],
  ['Bexar', { first: 'alamo', also: [] }],
])
const CASES = [
  { name: 'Brund & Assoc.', county: 'Williamson', stand: 'eyes' as const },
  { name: 'RLC-Dunmere Mallin', county: 'Williamson', stand: 'eyes' as const },
  { name: 'Hadlow Construction', county: 'Bell', stand: 'gave' as const },
  { name: 'The Rowan Corner', county: 'Travis', stand: 'firm' as const },
]
const base: HandOffInput = {
  firmId: 'sedge',
  firmName: 'Sedge',
  coverage: COVERAGE,
  picked: ['Williamson', 'Bell'],
  receiver: { kind: 'firm', id: 'alamo', name: 'Alamo' },
  liveMatters: [{ payerName: 'The Rowan Corner' }],
  cases: CASES,
  retire: false,
}

describe('firmHandOff (v2.6233)', () => {
  it('says what happens, one sentence each: where releases go, what the giver keeps, what stays, who reads the new firm', () => {
    expect(coveredBy(COVERAGE, 'sedge')).toEqual(['Bell', 'Comal', 'Hays', 'Travis', 'Williamson'])
    expect(handOffWords(base)).toEqual([
      'New releases in Bell County and Williamson County go to Alamo. Alamo is first call there.',
      'Sedge keeps Comal County, Hays County and Travis County.',
      'The Rowan Corner stays with Sedge until it closes.',
      'Brund & Assoc. and RLC-Dunmere Mallin, in review there, read Alamo as their firm from now on. This sends no email.',
    ])
  })

  it('all of it to a new firm, retired with it, reads so', () => {
    const all = { ...base, picked: coveredBy(COVERAGE, 'sedge'), receiver: { kind: 'new' as const, name: 'Hill Country Recovery' }, liveMatters: [], retire: true }
    const words = handOffWords(all)
    expect(words[1]).toBe('Sedge keeps no county.')
    expect(words[words.length - 1]).toBe('Sedge is retired. Its link stops working, its people stop getting emails, and its history stays.')
    expect(handOffButton(all)).toBe('Hand off 5 counties to Hill Country Recovery')
  })

  it('nothing to say before a county is ticked; the button says what is missing and stays dead', () => {
    expect(handOffWords({ ...base, picked: [] })).toEqual([])
    expect(handOffHold({ picked: [], receiver: null })).toBe('Pick the counties that move.')
    expect(handOffHold({ picked: ['Bell'], receiver: null })).toBe('Pick the firm that takes them.')
    expect(handOffHold({ picked: ['Bell'], receiver: { kind: 'new', name: ' ' } })).toBe('Give the new firm a name.')
    expect(handOffHold({ picked: ['Bell'], receiver: { kind: 'firm', id: 'alamo', name: 'Alamo' } })).toBeNull()
    expect(handOffButton({ picked: [], receiver: null })).toBe('Hand off counties')
    expect(handOffButton({ picked: ['Bell'], receiver: { kind: 'firm', id: 'alamo', name: 'Alamo' } })).toBe('Hand off 1 county to Alamo')
    expect(receiverName({ kind: 'new', name: '' })).toBe('the new firm')
  })

  it('retire with the hand-off waits for every county and for the live accounts', () => {
    expect(retireWithHandOffHold('Sedge', false, [])).toBe('Tick every county to retire Sedge with them.')
    expect(retireWithHandOffHold('Sedge', true, [{ payerName: 'The Rowan Corner' }])).toBe('The Rowan Corner is still with Sedge.')
    expect(retireWithHandOffHold('Sedge', true, [{ payerName: 'A' }, { payerName: 'B' }])).toBe('2 accounts are still with Sedge.')
    expect(retireWithHandOffHold('Sedge', true, [])).toBeNull()
  })

  it('retire on its own: counties first, accounts next, never the only firm', () => {
    expect(retireHold('Sedge', 5, [{ payerName: 'The Rowan Corner' }], 1)).toBe('Hand off its 5 counties first. The Rowan Corner is still with Sedge.')
    expect(retireHold('Sedge', 1, [], 1)).toBe('Hand off its 1 county first.')
    expect(retireHold('Sedge', 0, [], 0)).toBe('Sedge is the only firm. Replace it with a new firm instead.')
    expect(retireHold('Sedge', 0, [], 1)).toBeNull()
    expect(retireReadyWords('Sedge')).toBe('Sedge covers no county and holds no live matter. Its link stops working, its people stop getting emails, and its history stays.')
  })

  it('the toast and the refusals', () => {
    expect(handOffDoneWords(['Williamson', 'Bell'], 'Alamo', 'Sedge', false)).toBe('Bell County and Williamson County went to Alamo.')
    expect(handOffDoneWords(['Hays'], 'Hill Country', 'Sedge', true)).toBe('Hays County went to Hill Country. Sedge is retired.')
    expect(handOffErrorWords({ message: 'Could not find the function public.legal_hand_off_counties(p_counties, p_from_firm) in the schema cache', code: 'PGRST202' })).toBe('Handing off needs a database update that is not live yet. Ask a dev to push it, then try again.')
    expect(handOffErrorWords({ message: 'timeout' })).toBe('Could not finish: timeout')
  })
})
