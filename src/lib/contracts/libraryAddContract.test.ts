import { describe, expect, it } from 'vitest'
import { ADD_CONTRACT_WORDS, BODY_FORMAT_HINT, NEW_PACKET, NEW_PAPER_FORMAT, PAPER_FACTS_WORDS, addContractRefusal, paperFactsSummary, companyHoldersByPaper, editPacketWords, libraryDeleteStaysWords, librarySavedWords, packetDeleteStaysWords, packetDeletedWords, packetSavedWords, startingPacket } from './libraryAddContract'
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

describe('the delete confirm counts the companies that hold a copy too (finding 620)', () => {
  const PARTY = 'party:c0000000-0000-4000-8000-000000000001'
  const TRADE = 'gc-company:c0000000-0000-4000-8000-000000000002'

  it('counts each company once by its stored name, whatever number of copies it holds, and never a person', () => {
    const held = companyHoldersByPaper([
      { person_name: PARTY, document_name: 'ZZ Test vendor NDA' },
      { person_name: PARTY, document_name: 'ZZ Test vendor NDA' },
      { person_name: TRADE, document_name: 'ZZ Test vendor NDA' },
      { person_name: 'ZZ Test Learner', document_name: 'ZZ Test vendor NDA' },
      { person_name: TRADE, document_name: 'ZZ Test handbook' },
      { person_name: null, document_name: 'ZZ Test handbook' },
    ])
    expect([...held]).toEqual([
      ['ZZ Test vendor NDA', 2],
      ['ZZ Test handbook', 1],
    ])
  })

  it('a paper only a company holds is never said to be held by nobody', () => {
    expect(libraryDeleteStaysWords(0, 1)).toBe('1 company holds a copy of this paper. Every copy stays, signed or not. Only the library’s entry goes.')
    expect(libraryDeleteStaysWords(0, 2)).toBe('2 companies hold a copy of this paper. Every copy stays, signed or not. Only the library’s entry goes.')
  })

  it('names people and companies together', () => {
    expect(libraryDeleteStaysWords(1, 1)).toBe('1 person and 1 company hold a copy of this paper. Every copy stays, signed or not. Only the library’s entry goes.')
    expect(libraryDeleteStaysWords(3, 2)).toBe('3 people and 2 companies hold a copy of this paper. Every copy stays, signed or not. Only the library’s entry goes.')
  })

  it('with no company the line is as it was, and with nobody at all it still says nobody', () => {
    expect(libraryDeleteStaysWords(3, 0)).toBe(libraryDeleteStaysWords(3))
    expect(libraryDeleteStaysWords(1, null)).toBe(libraryDeleteStaysWords(1))
    expect(libraryDeleteStaysWords(0, 0)).toBe('Nobody holds a copy of this paper.')
    expect(libraryDeleteStaysWords(null, 4)).toBe(libraryDeleteStaysWords(null))
  })

  it('its sentences are plain', () => {
    for (const words of [libraryDeleteStaysWords(0, 1), libraryDeleteStaysWords(3, 2)]) expect(plainWordsFailures(words), words).toEqual([])
  })
})

describe('a packet’s delete (finding 621)', () => {
  it('says it is done, by the packet’s name', () => {
    expect(packetDeletedWords(' ZZ Test papers ')).toBe('ZZ Test papers is deleted.')
    expect(packetDeletedWords('')).toBe('The packet is deleted.')
  })

  it('its confirm says the packet’s papers leave the library with it, and that copies stay', () => {
    expect(packetDeleteStaysWords(3)).toBe('Its 3 papers leave the Contract library with it. Copies people already hold stay on file. This cannot be undone.')
    expect(packetDeleteStaysWords(1)).toBe('Its 1 paper leaves the Contract library with it. Copies people already hold stay on file. This cannot be undone.')
    expect(packetDeleteStaysWords(0)).toBe('It holds no paper. Copies people already hold stay on file. This cannot be undone.')
  })

  it('its sentences are plain, with no dash inside one', () => {
    for (const words of [packetDeleteStaysWords(3), packetDeleteStaysWords(0), packetDeletedWords('ZZ Test papers')]) expect(plainWordsFailures(words), words).toEqual([])
  })
})

describe('the Edit form names the paper’s packet and points to where it is set (finding 621f)', () => {
  it('names the packet, and says the Packets tab sets it', () => {
    expect(editPacketWords(' ZZ Test papers ')).toEqual({ packet: 'ZZ Test papers', where: 'The Packets tab sets which packets hold a paper.' })
    expect(editPacketWords(null)).toEqual({ packet: null, where: 'The Packets tab sets which packets hold a paper.' })
    expect(plainWordsFailures(editPacketWords('x').where)).toEqual([])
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

describe('the words first, and the facts in a fold (punch list #459, step 2)', () => {
  it('a new paper’s words start on plain text (finding 666)', () => {
    expect(NEW_PAPER_FORMAT).toBe('plain')
  })

  it('the fold’s own line says what is in it, so folding hides nothing', () => {
    expect(paperFactsSummary({ audience: 'staff', tags: 0, secrecy: false, format: 'plain', hasLink: false, hasVersionDate: false })).toBe('For staff, no tags, kept as plain text.')
    expect(paperFactsSummary({ audience: 'sub', tags: 1, secrecy: true, format: 'html', hasLink: true, hasVersionDate: true })).toBe('For subs, 1 tag, a secrecy agreement, a link to its file, a version date set by hand, kept as HTML.')
    expect(paperFactsSummary({ audience: 'customer', tags: 3, secrecy: false, format: 'markdown', hasLink: false, hasVersionDate: false })).toBe('For a customer, 3 tags, kept as Markdown.')
  })

  it('the words a first-timer reads are plain', () => {
    for (const words of [BODY_FORMAT_HINT, PAPER_FACTS_WORDS.heading, paperFactsSummary({ audience: 'staff', tags: 0, secrecy: false, format: 'plain', hasLink: false, hasVersionDate: false })]) expect(plainWordsFailures(words), words).toEqual([])
  })
})
