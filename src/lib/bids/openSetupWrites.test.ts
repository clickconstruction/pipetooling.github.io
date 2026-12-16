import { describe, expect, it } from 'vitest'
import { isRobotCopy, openSetupHeld } from './openSetupWrites'

const ROBOT = 'robot-1'
const OTHER_ROBOT = 'robot-2'
const PERSON = 'person-1'
const twins: ReadonlySet<string> = new Set([ROBOT, OTHER_ROBOT])

describe('a robot’s copy', () => {
  it('is a bid that names the bid it was made from, whoever holds it', () => {
    expect(isRobotCopy({ twin_source_bid_id: 'b1', project_name: 'ZZ Shadow LAKESIDE', created_by: ROBOT }, twins)).toBe(true)
    expect(isRobotCopy({ twin_source_bid_id: 'b1', project_name: 'ZZ Shadow LAKESIDE', created_by: ROBOT }, new Set())).toBe(true)
  })

  it('is a ZZ bid a robot made or holds, for a copy made before the stamp was kept and for a backtest', () => {
    expect(isRobotCopy({ project_name: 'ZZ Twin LAKESIDE (backtest)', created_by: ROBOT }, twins)).toBe(true)
    expect(isRobotCopy({ project_name: 'zz shadow lakeside', created_by: PERSON, estimator_id: ROBOT }, twins)).toBe(true)
  })

  it('is not a person’s own ZZ Test bid, a real bid a robot is assigned to, or no bid at all', () => {
    expect(isRobotCopy({ project_name: 'ZZ Test Lakeside', created_by: PERSON, estimator_id: PERSON }, twins)).toBe(false)
    expect(isRobotCopy({ project_name: 'Lakeside Apartments', created_by: PERSON, estimator_id: ROBOT }, twins)).toBe(false)
    expect(isRobotCopy(null, twins)).toBe(false)
    expect(isRobotCopy(undefined, twins)).toBe(false)
  })
})

describe('the tab’s own setup', () => {
  const copy = { twin_source_bid_id: 'b1', project_name: 'ZZ Shadow LAKESIDE', created_by: ROBOT, estimator_id: ROBOT }

  it('is held on a robot’s copy a person opens', () => {
    expect(openSetupHeld(copy, twins, PERSON)).toBe(true)
  })

  it('is held on a robot’s copy another robot opens, and when nobody is signed in', () => {
    expect(openSetupHeld(copy, twins, OTHER_ROBOT)).toBe(true)
    expect(openSetupHeld(copy, twins, null)).toBe(true)
  })

  it('is made for the robot whose copy it is, by who made it or by its estimator', () => {
    expect(openSetupHeld(copy, twins, ROBOT)).toBe(false)
    expect(openSetupHeld({ ...copy, created_by: PERSON, estimator_id: ROBOT }, twins, ROBOT)).toBe(false)
  })

  it('is made on a person’s bid, a ZZ Test bid and a real bid a robot is assigned to', () => {
    expect(openSetupHeld({ project_name: 'Lakeside Apartments', created_by: PERSON }, twins, PERSON)).toBe(false)
    expect(openSetupHeld({ project_name: 'ZZ Test Lakeside', created_by: PERSON }, twins, 'person-2')).toBe(false)
    expect(openSetupHeld({ project_name: 'Lakeside Apartments', created_by: PERSON, estimator_id: ROBOT }, twins, PERSON)).toBe(false)
    expect(openSetupHeld(null, twins, PERSON)).toBe(false)
  })
})
