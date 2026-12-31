import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import {
  besideOffered,
  parseRobotsBeside,
  personHasBeside,
  ROBOT_WAY_WORDS,
  ROBOT_WAYS,
  ROBOTS_BESIDE_DEFAULTS,
  robotsBesideLiveWords,
  robotsBesidePeopleWords,
  robotWayChoices,
  robotWayChoiceShown,
  robotWayColumnOf,
  robotWayColumns,
  robotWayOf,
  robotWayToast,
  serializeRobotsBeside,
  settledRobotWay,
  startingRobotWay,
  withPersonBeside,
} from './robotWay'

describe('the words of the three ways', () => {
  it('every sentence a first-timer reads is plain', () => {
    for (const way of ROBOT_WAYS) {
      const w = ROBOT_WAY_WORDS[way]
      expect(plainWordsFailures(w.sentence)).toEqual([])
      expect(plainWordsFailures(w.means)).toEqual([])
      expect(plainWordsFailures(robotWayToast(way))).toEqual([])
    }
    for (const live of [true, false]) expect(plainWordsFailures(robotsBesideLiveWords(live))).toEqual([])
    for (const [total, off] of [[0, 0], [1, 0], [4, 0], [4, 1]] as const) expect(plainWordsFailures(robotsBesidePeopleWords(total, off))).toEqual([])
  })

  it('names the three as the drawing does', () => {
    expect(ROBOT_WAYS.map((w) => ROBOT_WAY_WORDS[w].name)).toEqual(['Show me Astra’s suggestions', 'Compare after I bid', 'I’ll bid it myself'])
  })

  it('says how many people are switched on', () => {
    expect(robotsBesidePeopleWords(4, 0)).toBe('All 4 people who bid are switched on.')
    expect(robotsBesidePeopleWords(4, 1)).toBe('3 of 4 people who bid are switched on.')
    expect(robotsBesidePeopleWords(1, 0)).toBe('The 1 person who bids is switched on.')
  })
})

describe('the settings row', () => {
  it('a missing or broken row is on for everyone with live bids off', () => {
    for (const raw of [null, undefined, '', 'not json', '[]', '7', 'null']) {
      expect(parseRobotsBeside(raw)).toEqual(ROBOTS_BESIDE_DEFAULTS)
    }
  })

  it('reads the two switches and drops what is not a person', () => {
    expect(parseRobotsBeside('{"liveBids":true,"off":["u1","u1"," ",3,"u2"]}')).toEqual({ liveBids: true, off: ['u1', 'u2'] })
    expect(parseRobotsBeside('{"liveBids":"yes"}')).toEqual({ liveBids: false, off: [] })
  })

  it('never hands back the shared default list', () => {
    const a = parseRobotsBeside(null)
    a.off.push('u1')
    expect(parseRobotsBeside(null).off).toEqual([])
  })

  it('saves the people in a steady order', () => {
    expect(serializeRobotsBeside({ liveBids: false, off: ['b', 'a', 'b'] })).toBe('{"liveBids":false,"off":["a","b"]}')
    expect(parseRobotsBeside(serializeRobotsBeside({ liveBids: true, off: ['z'] }))).toEqual({ liveBids: true, off: ['z'] })
  })

  it('switches one person and leaves the rest', () => {
    const off = withPersonBeside({ liveBids: true, off: ['u1'] }, 'u2', false)
    expect(off).toEqual({ liveBids: true, off: ['u1', 'u2'] })
    expect(withPersonBeside(off, 'u1', true)).toEqual({ liveBids: true, off: ['u2'] })
    expect(withPersonBeside(off, 'u2', false).off).toEqual(['u1', 'u2'])
    expect(personHasBeside(off, 'u2')).toBe(false)
    expect(personHasBeside(off, 'u3')).toBe(true)
    expect(personHasBeside(off, null)).toBe(false)
  })
})

describe('who is offered Show me Astra’s suggestions', () => {
  const on = { liveBids: false, off: [] as string[] }

  it('a ZZ bid only, while live bids are off', () => {
    expect(besideOffered({ settings: on, userId: 'u1', projectName: 'ZZ Test clinic' })).toBe(true)
    expect(besideOffered({ settings: on, userId: 'u1', projectName: '  zz test' })).toBe(true)
    expect(besideOffered({ settings: on, userId: 'u1', projectName: 'Ridgeway medical office' })).toBe(false)
    expect(besideOffered({ settings: on, userId: 'u1', projectName: 'ZZZ Corp' })).toBe(false)
    expect(besideOffered({ settings: on, userId: 'u1', projectName: '' })).toBe(false)
  })

  it('every bid once live bids are on', () => {
    expect(besideOffered({ settings: { liveBids: true, off: [] }, userId: 'u1', projectName: 'Ridgeway medical office' })).toBe(true)
  })

  it('never a person switched off, a robot or nobody', () => {
    expect(besideOffered({ settings: { liveBids: true, off: ['u1'] }, userId: 'u1', projectName: 'ZZ Test' })).toBe(false)
    expect(besideOffered({ settings: { liveBids: true, off: [] }, userId: 'u1', projectName: 'ZZ Test', isDigitalTwin: true })).toBe(false)
    expect(besideOffered({ settings: { liveBids: true, off: [] }, userId: null, projectName: 'ZZ Test' })).toBe(false)
  })
})

describe('the way of a bid', () => {
  it('a bid made before the column reads Compare after I bid', () => {
    expect(robotWayOf({})).toBe('blind')
    expect(robotWayOf({ robot_opt_out: false, robot_way: null })).toBe('blind')
    expect(robotWayOf({ robot_way: 'something else' })).toBe('blind')
    expect(robotWayColumnOf({})).toBe('blind')
  })

  it('the opt-out is I’ll bid it myself, whatever the way', () => {
    expect(robotWayOf({ robot_opt_out: true, robot_way: 'beside' })).toBe('left')
    expect(robotWayColumnOf({ robot_way: 'beside' })).toBe('beside')
    expect(robotWayOf({ robot_opt_out: false, robot_way: 'beside' })).toBe('beside')
  })

  it('a new bid starts Show me Astra’s suggestions only where it is offered', () => {
    expect(startingRobotWay(true)).toBe('beside')
    expect(startingRobotWay(false)).toBe('blind')
  })

  it('Show me Astra’s suggestions is saved only where it is offered', () => {
    expect(settledRobotWay('beside', true)).toBe('beside')
    expect(settledRobotWay('beside', false)).toBe('blind')
    expect(settledRobotWay('blind', true)).toBe('blind')
  })

  it('a press writes both columns, and leaving keeps the way the bid had', () => {
    expect(robotWayColumns('beside', 'blind')).toEqual({ robot_opt_out: false, robot_way: 'beside' })
    expect(robotWayColumns('blind', 'beside')).toEqual({ robot_opt_out: false, robot_way: 'blind' })
    expect(robotWayColumns('left', 'beside')).toEqual({ robot_opt_out: true, robot_way: 'beside' })
    expect(robotWayColumns('left', 'blind')).toEqual({ robot_opt_out: true, robot_way: 'blind' })
  })
})

describe('what the form and the sheet draw', () => {
  it('three presses where Show me Astra’s suggestions is offered or already chosen', () => {
    expect(robotWayChoices(true, 'blind', 'blind')).toEqual(['beside', 'blind', 'left'])
    expect(robotWayChoices(false, 'beside', 'beside')).toEqual(['beside', 'blind', 'left'])
    expect(robotWayChoices(false, 'left', 'beside')).toEqual(['beside', 'blind', 'left'])
    expect(robotWayChoices(false, 'blind', 'blind')).toEqual(['blind', 'left'])
  })

  it('a bid it is not offered on reads as it did', () => {
    expect(robotWayChoiceShown(false, null)).toBe(false)
    expect(robotWayChoiceShown(false, { robot_way: 'blind' })).toBe(false)
    expect(robotWayChoiceShown(false, { robot_way: 'beside' })).toBe(true)
    expect(robotWayChoiceShown(true, null)).toBe(true)
  })
})
