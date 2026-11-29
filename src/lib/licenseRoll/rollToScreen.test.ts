import { describe, expect, it } from 'vitest'
import type { EveryoneRow } from './everyone'
import { ROLL_SOURCE, candidateFromRoll, onBoardWords, rollCandidateNotes, rollLicenseWords } from './rollToScreen'

/** A made-up row: no person, company or number here is off the state's file. */
const row = (over: Partial<EveryoneRow> = {}): EveryoneRow => ({
  id: 'r1',
  source: 'tsbpe',
  license_class: 'journeyman',
  license_number: ' 90001 ',
  status: 'current',
  licensed_on: '2015-04-02',
  expires_on: '2027-09-30',
  last_name: 'SAMPLE',
  first_name: 'JORDAN',
  middle_name: 'Q',
  suffix: '',
  name_key: 'sample|jordan',
  zip: '78155',
  county: 'GUADALUPE',
  endorsements: [],
  company: '',
  insurance_ends_on: null,
  ours: false,
  first_seen_on: '2026-11-21',
  gone_on: null,
  business_address: '',
  business_city: '',
  business_state: '',
  business_phone: '',
  ...over,
})

describe('rollLicenseWords', () => {
  it('reads the class and the number, as the card keeps them', () => {
    expect(rollLicenseWords(row())).toBe('Journeyman 90001')
    expect(rollLicenseWords(row({ license_class: 'responsible_master', license_number: '40002' }))).toBe('Responsible master 40002')
  })
})

describe('candidateFromRoll', () => {
  it('makes a card on Screen under Unsorted, named as a person writes it, with no number', () => {
    expect(candidateFromRoll(row(), { userId: 'u1', masterUserId: 'owner' }, 7)).toEqual({
      master_user_id: 'owner',
      created_by: 'u1',
      name: 'Jordan Q. Sample',
      phone_number: null,
      email: null,
      trade: 'Plumbing',
      source: ROLL_SOURCE,
      notes: "From the state roll: Journeyman 90001, current, expires Sep 30, 2027. County on the state's row: Guadalupe.",
      license: 'Journeyman 90001',
      status: 'active',
      role_id: null,
      rank_order: 7,
    })
  })
})

describe('rollCandidateNotes', () => {
  it('says a lapsed license is lapsed', () => {
    expect(rollCandidateNotes(row({ status: 'expired', expires_on: '2024-01-31' }))).toContain('lapsed, expires Jan 31, 2024.')
  })

  it('names the company a responsible master answers for, and the phone the state lists for it', () => {
    const notes = rollCandidateNotes(row({ license_class: 'responsible_master', company: 'SAMPLE PLUMBING LLC', business_phone: '8305550144' }))
    expect(notes).toContain('Answers for Sample Plumbing LLC.')
    expect(notes).toContain("The company's phone, as the state lists it: (830) 555-0144.")
  })

  it('names no company for anyone else, whatever the row holds', () => {
    expect(rollCandidateNotes(row({ company: 'SAMPLE PLUMBING LLC', business_phone: '8305550144' }))).not.toContain('Answers for')
  })
})

describe('onBoardWords', () => {
  it('says where the card stands', () => {
    expect(onBoardWords({ status: 'active' })).toBe('On the Hiring board already, on Screen.')
    expect(onBoardWords({ status: 'calling' })).toBe('On the Hiring board already, in Interview.')
    expect(onBoardWords({ status: 'trial' })).toBe('On the Hiring board already, on a Try-out.')
    expect(onBoardWords({ status: 'hired' })).toBe('On the Hiring board already, hired.')
    expect(onBoardWords({ status: 'passed' })).toBe('On the Hiring board already, passed on.')
  })
})

describe('candidateFromRoll with what a search found (punch list #454)', () => {
  it('adds the checked finds to the notes, after the state’s facts, and still writes no phone', () => {
    const line = 'Found by a search and checked by Marcy on Sat, Nov 28, 2026: phone (210) 555-0142 (the company’s line, which reaches the employer first). Source: https://permits.example/p/1'
    const card = candidateFromRoll(row(), { userId: 'u1', masterUserId: 'owner' }, 7, [line])
    expect(card.phone_number).toBeNull()
    expect(card.email).toBeNull()
    expect(card.notes.startsWith(rollCandidateNotes(row()))).toBe(true)
    expect(card.notes.endsWith(line)).toBe(true)
  })
  it('writes the same notes as before when nothing is checked', () => {
    expect(candidateFromRoll(row(), { userId: 'u1', masterUserId: 'owner' }, 7, []).notes).toBe(rollCandidateNotes(row()))
  })
})
