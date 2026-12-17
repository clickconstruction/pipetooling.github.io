import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import {
  AI_READ_OFFLINE_MESSAGE,
  NEEDS_MAY_BE_MISSING,
  STEPS_ARE_UNKNOWN,
  aiFailedLines,
  filterCountKnown,
  joinReadStates,
  needsCountState,
  type AiReads,
  type ReadState,
} from './aiBoardReads'

const read: AiReads = { questions: 'read', work: 'read', astra: 'read', progress: 'read' }
const lost = (message = 'offline'): ReadState => ({ kind: 'network', message })
const refused = (message: string): ReadState => ({ kind: 'server', message })

describe('joinReadStates', () => {
  it('a failure wins over a read still out, which wins over an answer', () => {
    const failure = lost()
    expect(joinReadStates('read', 'reading', failure)).toBe(failure)
    expect(joinReadStates('read', 'reading')).toBe('reading')
    expect(joinReadStates('read', 'read')).toBe('read')
  })
})

describe('needsCountState', () => {
  it('is known only when the questions, the robot and Astra have all answered', () => {
    expect(needsCountState(read)).toBe('known')
    for (const name of ['questions', 'work', 'astra'] as const) {
      expect(needsCountState({ ...read, [name]: lost() })).toBe('unread')
      expect(needsCountState({ ...read, [name]: 'reading' })).toBe('reading')
    }
  })
  it('the steps on file do not decide who needs a person', () => {
    expect(needsCountState({ ...read, progress: lost() })).toBe('known')
  })
})

describe('filterCountKnown', () => {
  it('a filter prints its count only when the reads behind it have answered', () => {
    for (const state of [lost(), 'reading'] as const) {
      expect(filterCountKnown('needs', { ...read, questions: state })).toBe(false)
      expect(filterCountKnown('working', { ...read, questions: state })).toBe(true)
      expect(filterCountKnown('working', { ...read, work: state })).toBe(false)
      expect(filterCountKnown('working', { ...read, astra: state })).toBe(false)
    }
    const none: AiReads = { questions: lost(), work: lost(), astra: lost(), progress: lost() }
    for (const onTheBid of ['all', 'late', 'mine'] as const) expect(filterCountKnown(onTheBid, none)).toBe(true)
    expect([filterCountKnown('needs', read), filterCountKnown('working', read)]).toEqual([true, true])
  })
})

describe('aiFailedLines', () => {
  it('says nothing when nothing failed', () => {
    expect(aiFailedLines({ ...read, questions: 'reading' })).toEqual([])
  })
  it('names the one read that failed and what it leaves short', () => {
    const [line] = aiFailedLines({ ...read, questions: lost() })
    expect(line).toMatchObject({ reads: ['questions'], words: 'The robot’s questions could not be read.', effect: NEEDS_MAY_BE_MISSING })
    expect(aiFailedLines({ ...read, progress: lost() })[0]).toMatchObject({ words: 'The steps on file could not be read.', effect: STEPS_ARE_UNKNOWN })
  })
  it('one lost signal is one line, whatever each read said of it', () => {
    const lines = aiFailedLines({ questions: lost('a'), work: lost('b'), astra: lost('c'), progress: lost('d') })
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({
      reads: ['questions', 'work', 'astra', 'progress'],
      words: 'The robot’s questions, the robot’s work, Astra’s work and the steps on file could not be read.',
      effect: `${NEEDS_MAY_BE_MISSING} ${STEPS_ARE_UNKNOWN}`,
    })
    expect(lines[0]!.failures).toHaveLength(4)
  })
  it('keeps two refusals with their own reasons apart, and apart from a lost signal', () => {
    const lines = aiFailedLines({ ...read, questions: refused('No access to questions.'), astra: refused('No access to Astra.'), work: lost() })
    expect(lines.map((l) => l.words)).toEqual([
      'The robot’s questions could not be read.',
      'The robot’s work could not be read.',
      'Astra’s work could not be read.',
    ])
  })
  it('is in plain words', () => {
    const all = aiFailedLines({ questions: lost(), work: lost(), astra: lost(), progress: lost() })[0]!
    expect([all.words, all.effect, AI_READ_OFFLINE_MESSAGE].flatMap(plainWordsFailures)).toEqual([])
  })
})
