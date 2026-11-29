import { describe, expect, it } from 'vitest'
import { scheduleCardHead, stagesThatReadAlike } from './scheduleCardHead'

const stage = (id: string, part: string, name: string, job: string) => ({ id, part, name, job })

describe('the Schedule look’s card head (finding 475)', () => {
  it('a site with one job a part keeps the short head: the part and the stage', () => {
    const stages = [stage('a', 'Lodge', 'Top Out', 'J2101'), stage('b', 'Lodge', 'Trim Set', 'J2101'), stage('c', 'Bunkhouse', 'Top Out', 'J2102')]
    const alike = stagesThatReadAlike(stages)
    expect([...alike]).toEqual([])
    expect(stages.map((s) => scheduleCardHead(s, alike.has(s.id)))).toEqual(['Lodge · Top Out', 'Lodge · Trim Set', 'Bunkhouse · Top Out'])
  })

  it('two jobs on one part with the same stage each name their job, and no other card does', () => {
    const stages = [stage('a', 'Lodge', 'Top Out', 'J2101'), stage('b', 'Lodge', 'Top Out', 'J2103'), stage('c', 'Lodge', 'Trim Set', 'J2101'), stage('d', 'Bunkhouse', 'Top Out', 'J2102')]
    const alike = stagesThatReadAlike(stages)
    expect([...alike].sort()).toEqual(['a', 'b'])
    expect(stages.map((s) => scheduleCardHead(s, alike.has(s.id)))).toEqual(['Lodge · Top Out · J2101', 'Lodge · Top Out · J2103', 'Lodge · Trim Set', 'Bunkhouse · Top Out'])
  })

  it('reads a part and a stage alike whatever their case or the space around them', () => {
    const alike = stagesThatReadAlike([stage('a', 'Lodge ', 'Top Out', 'J2101'), stage('b', 'lodge', ' top out', 'J2103')])
    expect([...alike].sort()).toEqual(['a', 'b'])
  })

  it('a site that is one part heads a card with the stage, and with the job only when two cards share it', () => {
    expect(scheduleCardHead(stage('a', '', 'Top Out', 'J2101'), false)).toBe('Top Out')
    expect(scheduleCardHead(stage('a', '', 'Top Out', 'J2101'), true)).toBe('Top Out · J2101')
  })

  it('a job with no label adds nothing, never a dangling dot', () => {
    expect(scheduleCardHead(stage('a', 'Lodge', 'Top Out', ' '), true)).toBe('Lodge · Top Out')
  })
})
