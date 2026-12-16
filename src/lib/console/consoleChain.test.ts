import { describe, expect, it } from 'vitest'
import { STAGE_META, STAGE_ORDER } from '../bridge/stageFlow'
import { CONSOLE_CHAIN, CONSOLE_READERS, ROBOT_STATE_WORDS, bandOfStage, consoleSteps, readersUsed } from './consoleChain'
import { countedWords } from './consoleLoad'
import { plainSentence } from '../valuesInPlace'

describe('the chain, from Prospects to Paid', () => {
  it('is eight bands in the order the work moves, with Hires and Subs right above Build', () => {
    expect(CONSOLE_CHAIN.map((b) => b.key)).toEqual(['prospects', 'market', 'sales', 'hires', 'subs', 'build', 'bill', 'collect'])
    expect(CONSOLE_CHAIN.map((b) => b.kind)).toEqual(['before', 'bridge', 'bridge', 'side', 'side', 'bridge', 'bridge', 'bridge'])
  })

  it('holds the Bridge’s five steps in the Bridge’s order and by the Bridge’s names', () => {
    const bridge = CONSOLE_CHAIN.filter((b) => b.kind === 'bridge')
    expect(bridge.map((b) => b.stage)).toEqual([...STAGE_ORDER])
    for (const b of bridge) expect(b.name).toBe(STAGE_META[b.stage!].name)
    for (const stage of STAGE_ORDER) expect(bandOfStage(stage)?.stage).toBe(stage)
    expect(CONSOLE_CHAIN.filter((b) => b.kind !== 'bridge').every((b) => b.stage === null)).toBe(true)
  })

  it('is forty-eight steps, the owner’s answer to call 1', () => {
    expect(CONSOLE_CHAIN.map((b) => b.steps.length)).toEqual([4, 7, 7, 4, 4, 8, 6, 8])
    expect(consoleSteps()).toHaveLength(48)
  })

  it('draws Prospects, Hires and Subs in the owner’s four steps', () => {
    for (const key of ['prospects', 'hires', 'subs'] as const) {
      expect(CONSOLE_CHAIN.find((b) => b.key === key)!.steps.map((s) => s.name)).toEqual(['Identify', 'Decide', 'Contact', 'Ours'])
    }
  })

  it('keys every step once, under its band', () => {
    const keys = consoleSteps().map(({ step }) => step.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const { band, step } of consoleSteps()) expect(step.key.startsWith(`${band.key}.`)).toBe(true)
  })
})

describe('the two sides of a step', () => {
  it('gives every person’s line a press named for the page it opens, at an address of the app', () => {
    for (const { step } of consoleSteps()) {
      if (step.people.kind !== 'line') continue
      expect(step.people.door, step.key).not.toBeNull()
      expect(step.people.door!.to.startsWith('/'), step.key).toBe(true)
      expect(step.people.door!.label.trim().length, step.key).toBeGreaterThan(3)
    }
  })

  it('gives no robot a press: a robot’s line is not worked by a person', () => {
    for (const { step } of consoleSteps()) if (step.robots.kind === 'line') expect(step.robots.door, step.key).toBeNull()
  })

  it('says one of a thing and many of it on every line', () => {
    for (const { step } of consoleSteps()) {
      for (const side of [step.robots, step.people]) {
        if (side.kind !== 'line') continue
        expect(side.unit[0], step.key).not.toBe(side.unit[1])
        expect(side.unit.every((u) => u.trim() !== '' && u === u.trim()), step.key).toBe(true)
      }
    }
  })

  it('has one step that is a fact and not a line, and it has no robot', () => {
    const facts = consoleSteps().filter(({ step }) => step.people.kind === 'fact')
    expect(facts.map(({ step }) => step.key)).toEqual(['build.work'])
    expect(facts[0]!.step.robots.kind).toBe('none')
  })

  it('shows a side empty where no robot works: Contact, Ours, and Subs whole', () => {
    const robots = (key: string) => consoleSteps().find(({ step }) => step.key === key)!.step.robots.kind
    for (const key of ['prospects.contact', 'prospects.ours', 'sales.send', 'build.crew', 'build.hours', 'bill.ready']) expect(robots(key), key).toBe('none')
    expect(CONSOLE_CHAIN.find((b) => b.key === 'subs')!.steps.every((s) => s.robots.kind === 'none')).toBe(true)
  })
})

describe('the readers', () => {
  it('uses every reader it names, and names every reader it uses', () => {
    expect([...readersUsed()].sort()).toEqual([...CONSOLE_READERS].sort())
    expect(new Set(CONSOLE_READERS).size).toBe(CONSOLE_READERS.length)
  })

  it('reads one count in one place: no two sides share a reader', () => {
    const seen = new Map<string, string>()
    for (const { step } of consoleSteps()) {
      for (const side of [step.robots, step.people]) {
        if ((side.kind !== 'line' && side.kind !== 'note') || side.reader == null) continue
        expect(seen.get(side.reader), `${side.reader} on ${step.key}`).toBeUndefined()
        seen.set(side.reader, step.key)
      }
    }
  })

  it('says how many of its lines are counted today', () => {
    expect(plainSentence(countedWords(CONSOLE_CHAIN))).toBe('41 of 57 lines counted')
  })

  it('has a word for every state a robot can be in', () => {
    expect(Object.values(ROBOT_STATE_WORDS)).toEqual(['On time', 'Running', 'In line', 'Stopped', 'Waiting on a person'])
  })
})
