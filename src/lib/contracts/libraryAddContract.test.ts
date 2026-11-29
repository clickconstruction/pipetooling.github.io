import { describe, expect, it } from 'vitest'
import { ADD_CONTRACT_WORDS, NEW_PACKET, addContractRefusal, libraryDeleteStaysWords, librarySavedWords, packetSavedWords, startingPacket } from './libraryAddContract'
import { plainWordsFailures } from '../plainWords'

describe('the packet pick opens on nobody’s packet (finding 518)', () => {
  it('picks the one packet when there is one, and nothing when there are more or none', () => {
    expect(startingPacket([{ id: 'p1' }])).toBe('p1')
    expect(startingPacket([{ id: 'p1' }, { id: 'p2' }])).toBe('')
    expect(startingPacket([])).toBe('')
  })
})

describe('why Add Contract’s Save cannot go', () => {
  const base = { packet: 'p1', newPacketName: '', documentName: 'ZZ Test site rules', packetNames: ['ZZ Test papers', 'Onboarding'], namesInPacket: ['ZZ Test handbook'] }

  it('goes when a packet is picked and the name is new to it', () => {
    expect(addContractRefusal(base)).toBeNull()
  })

  it('asks for a packet first, then the paper’s name', () => {
    expect(addContractRefusal({ ...base, packet: '' })).toBe('Pick a packet for this paper.')
    expect(addContractRefusal({ ...base, documentName: '  ' })).toBe('Enter a document name.')
  })

  it('refuses a name the picked packet already has, without case', () => {
    expect(addContractRefusal({ ...base, documentName: ' zz test HANDBOOK ' })).toBe('A document with this name already exists for that packet.')
  })

  it('a new packet needs a name no packet has (finding 519)', () => {
    expect(addContractRefusal({ ...base, packet: NEW_PACKET })).toBe('Enter the new packet’s name.')
    expect(addContractRefusal({ ...base, packet: NEW_PACKET, newPacketName: 'onboarding ' })).toBe('A packet named onboarding is already here. Pick it from the list.')
    // A new packet holds no paper yet, so no name is taken in it.
    expect(addContractRefusal({ ...base, packet: NEW_PACKET, newPacketName: 'ZZ Test vendors', documentName: 'ZZ Test handbook' })).toBeNull()
  })

  it('the value for a new packet can never be a packet’s id', () => {
    expect(NEW_PACKET).not.toMatch(/^[0-9a-f]{8}-/)
  })
})

describe('what a save says (finding 521)', () => {
  it('names the paper, and the packet a new one went into', () => {
    expect(librarySavedWords('added', 'ZZ Test site rules', 'ZZ Test papers')).toBe('ZZ Test site rules is in the library, in ZZ Test papers.')
    expect(librarySavedWords('added', 'ZZ Test site rules')).toBe('ZZ Test site rules is in the library.')
    expect(librarySavedWords('saved', ' ZZ Test site rules ')).toBe('ZZ Test site rules is saved.')
    expect(librarySavedWords('deleted', 'ZZ Test site rules')).toBe('ZZ Test site rules is deleted from the library.')
    expect(librarySavedWords('saved', '')).toBe('The paper is saved.')
    expect(packetSavedWords('ZZ Test papers')).toBe('ZZ Test papers is saved.')
    expect(packetSavedWords(' ')).toBe('The packet is saved.')
  })
})

describe('the delete confirm says what stays (finding 527)', () => {
  it('counts the people who hold a copy, and says the copies stay', () => {
    expect(libraryDeleteStaysWords(3)).toBe('3 people hold a copy of this paper. Those copies stay, signed or not. Only the library’s entry goes.')
    expect(libraryDeleteStaysWords(1)).toBe('1 person holds a copy of this paper. That copy stays, signed or not. Only the library’s entry goes.')
    expect(libraryDeleteStaysWords(0)).toBe('Nobody holds a copy of this paper.')
  })

  it('says the rule alone when the window does not know the count', () => {
    expect(libraryDeleteStaysWords(null)).toBe('Copies people already hold stay, signed ones too. Only the library’s entry goes.')
    expect(libraryDeleteStaysWords(undefined)).toBe(libraryDeleteStaysWords(null))
  })
})

describe('the words pass the plain-words rules', () => {
  it('each line a person reads', () => {
    const lines = [
      ADD_CONTRACT_WORDS.newPacketHint,
      addContractRefusal({ packet: '', newPacketName: '', documentName: '', packetNames: [], namesInPacket: [] })!,
      addContractRefusal({ packet: NEW_PACKET, newPacketName: 'Onboarding', documentName: 'x', packetNames: ['Onboarding'], namesInPacket: [] })!,
      librarySavedWords('added', 'ZZ Test site rules', 'ZZ Test papers'),
      libraryDeleteStaysWords(3),
      libraryDeleteStaysWords(null),
    ]
    for (const line of lines) expect(plainWordsFailures(line), line).toEqual([])
  })
})
