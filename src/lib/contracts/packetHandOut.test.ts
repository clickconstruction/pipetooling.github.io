/**
 * What a packet hands a person (punch list #459, step 6): its papers in use, never a template it holds.
 */
import { describe, expect, it } from 'vitest'
import { assignAskWords, assignedWords, handedOut, isHandedOut, keptBackNames, keptBackWords, packetHandOut } from './packetHandOut'
import { TEMPLATE_TAG } from './templateShelf'

/** Every name here is made up. */
const BOOK = [
  { id: 'a', template_id: 'p1', document_name: 'Safety rules', tags: [] as string[] },
  { id: 'b', template_id: 'p1', document_name: 'Sub agreement, the starting words', tags: ['subs', TEMPLATE_TAG] },
  { id: 'c', template_id: 'p1', document_name: 'Tool policy', tags: null },
  { id: 'd', template_id: 'p2', document_name: 'Sub agreement, the starting words', tags: [TEMPLATE_TAG] },
  { id: 'e', template_id: 'p2', document_name: 'Secrecy agreement' },
]

describe('packetHandOut', () => {
  it('hands out a paper in use and keeps a template back', () => {
    expect(isHandedOut({ tags: ['subs'] })).toBe(true)
    expect(isHandedOut({ tags: null })).toBe(true)
    expect(isHandedOut({})).toBe(true)
    expect(isHandedOut({ tags: ['subs', TEMPLATE_TAG] })).toBe(false)
    // The tag is read as the shelf reads it: a stray space or a capital is the same tag.
    expect(isHandedOut({ tags: [' Shelf:Template '] })).toBe(false)
  })

  it('lists the library without its templates, in the order it came', () => {
    expect(handedOut(BOOK).map((d) => d.id)).toEqual(['a', 'c', 'e'])
  })

  it('splits one packet into what it hands out and what it keeps', () => {
    const p1 = packetHandOut(BOOK, 'p1')
    expect(p1.handed.map((d) => d.id)).toEqual(['a', 'c'])
    expect(p1.kept.map((d) => d.id)).toEqual(['b'])
    const p2 = packetHandOut(BOOK, 'p2')
    expect(p2.handed.map((d) => d.id)).toEqual(['e'])
    expect(p2.kept.map((d) => d.id)).toEqual(['d'])
    expect(packetHandOut(BOOK, 'p9')).toEqual({ handed: [], kept: [] })
  })

  it('names what is kept back once each', () => {
    expect(keptBackNames(BOOK)).toEqual(['Sub agreement, the starting words'])
    expect(keptBackNames(handedOut(BOOK))).toEqual([])
  })

  it('says how many templates stay, and nothing when none do', () => {
    expect(keptBackWords(0)).toBe('')
    expect(keptBackWords(1)).toBe('1 template stays in the library.')
    expect(keptBackWords(3)).toBe('3 templates stay in the library.')
  })

  it('asks before an assignment with what the person gets and what stays', () => {
    expect(assignAskWords('New hire', 'Dana Whitlow', { handed: 2, kept: 0 })).toBe('Assign the New hire packet to Dana Whitlow? Its documents appear as unsent until you send them.')
    expect(assignAskWords('New hire', 'Dana Whitlow', { handed: 2, kept: 1 })).toBe('Assign the New hire packet to Dana Whitlow? Its documents appear as unsent until you send them. 1 template stays in the library.')
    expect(assignAskWords('Starting words', 'Dana Whitlow', { handed: 0, kept: 2 })).toBe('Assign the Starting words packet to Dana Whitlow? It holds no paper to hand out. 2 templates stay in the library.')
  })

  it('says what an assignment did', () => {
    expect(assignedWords('New hire', { handed: 2, kept: 1 })).toBe('New hire assigned. Send each document from Contracts.')
    expect(assignedWords('Starting words', { handed: 0, kept: 2 })).toBe('Starting words assigned. It handed out no paper.')
  })
})
