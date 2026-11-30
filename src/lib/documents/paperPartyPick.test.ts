/**
 * Send a paper's second window, Who is it with?: what it lists for what is typed, the pick each row makes, and what the
 * email window says about the party and the signer. Every name, company and address here is made up.
 */
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import {
  PARTY_CHIPS,
  UNLISTED_ROW_TITLE,
  keepSignerWords,
  ADDRESS_NOT_CHECKED,
  KNOWN_ADDRESS_PRESS_AGAIN,
  addressLookUpVerdict,
  knownAddressRefusal,
  knownAddressWords,
  partyFindAsksCustomers,
  partyFindHint,
  partyNameToKeep,
  partyRows,
  partySaysLine,
  partySigningFor,
  repName,
  rosterRowSub,
  sendPartyHint,
  sendWindowPartyOfPick,
  PAST_SIGNER_WORDS,
  pastSignerPeople,
  type PartyPastSigner,
  TRADE_COMPANIES_NONE,
  TRADE_MAIN_CONTACT,
  partyBusinessTag,
  tradeCompanyPeople,
  type PartyLists,
  type PartyPick,
} from './paperPartyPick'

const lists: PartyLists = {
  roster: [
    { name: 'Pat Tallman', sub: false },
    { name: 'Ortega Mechanical', sub: true },
    { name: 'Priya Nair', sub: false },
  ],
  customerPeople: [
    { id: 'cp1', name: 'Dana Ruiz', email: 'dana@ridgeway.example', customerId: 'c1', customerName: 'Ridgeway Builders' },
    { id: 'cp2', name: 'Avery Tall', email: null, customerId: 'c3', customerName: 'Dalton Property Group' },
  ],
  supplyHouses: [
    { id: 'h1', name: 'Tallgrass Supply Co.' },
    { id: 'h2', name: 'Cedar Pipe and Supply' },
  ],
  reps: [
    { id: 'r1', name: 'Lena Park', label: 'Branch manager', email: 'lena@tallgrass.example', houseId: 'h1', houseName: 'Tallgrass Supply Co.' },
    { id: 'r2', name: null, label: 'Credit desk', email: 'credit@tallgrass.example', houseId: 'h1', houseName: 'Tallgrass Supply Co.' },
  ],
  tradeCompanies: [],
  tradePeople: [],
  customers: [],
}

/** Two trade companies: one with a main contact and a person on file, one with nobody named. */
const trades: Pick<PartyLists, 'tradeCompanies' | 'tradePeople'> = {
  tradeCompanies: [
    { id: 't1', name: 'Juniper Trenching', contactName: 'Odell Brandt', email: 'odell@juniper.example' },
    { id: 't2', name: 'Alder Fire Sprinkler', contactName: '', email: '' },
  ],
  tradePeople: [{ id: 'tp1', name: 'Mira Castellan', role: 'Estimator', email: 'mira@juniper.example', companyId: 't1' }],
}
const tradeTitles = (typed: string, chip: Parameters<typeof partyRows>[2] = 'trade', over: Partial<PartyLists> = {}) =>
  partyRows({ ...lists, ...trades, ...over }, typed, chip).map((r) => `${r.title} | ${r.sub} | ${r.tag}`)

const titles = (typed: string, chip: Parameters<typeof partyRows>[2] = 'all', customers: PartyLists['customers'] = []) =>
  partyRows({ ...lists, customers }, typed, chip).map((r) => `${r.title} | ${r.sub} | ${r.tag}`)

describe('the chips', () => {
  it('are All, Team, Subs, Customers, Supply houses and Trade companies', () => {
    expect(PARTY_CHIPS.map((c) => c.label)).toEqual(['All', 'Team', 'Subs', 'Customers', 'Supply houses', 'Trade companies'])
  })

  it('the find box asks the database for customers at two letters, under All and Customers', () => {
    expect(partyFindAsksCustomers('t', 'all')).toBe(false)
    expect(partyFindAsksCustomers('ta', 'all')).toBe(true)
    expect(partyFindAsksCustomers('ta', 'customers')).toBe(true)
    expect(partyFindAsksCustomers('tall', 'supply')).toBe(false)
    expect(partyFindAsksCustomers('tall', 'team')).toBe(false)
  })

  it('says how a customer is found while nothing is typed', () => {
    expect(partyFindHint('', 'customers')).toBe('Type a customer’s name to find them.')
    expect(partyFindHint('', 'all')).toBe('Type a name to find a customer, a supply house or a trade company.')
    expect(partyFindHint('ta', 'all')).toBe('')
    expect(partyFindHint('', 'team')).toBe('')
  })

  it('under Trade companies says where one is added, only once the read answered none', () => {
    expect(partyFindHint('', 'trade', 0)).toBe(TRADE_COMPANIES_NONE)
    expect(partyFindHint('jun', 'trade', 0)).toBe(TRADE_COMPANIES_NONE)
    // While the lists read, and when the app keeps one, nothing is said.
    expect(partyFindHint('', 'trade', null)).toBe('')
    expect(partyFindHint('', 'trade')).toBe('')
    expect(partyFindHint('', 'trade', 2)).toBe('')
    expect(partyFindHint('', 'supply', 0)).toBe('')
    expect(plainWordsFailures(TRADE_COMPANIES_NONE)).toEqual([])
    expect(plainWordsFailures(partyFindHint('', 'all'))).toEqual([])
  })
})

describe('a trade company in Who is it with? (punch list #439)', () => {
  it('Trade companies lists every company with its main contact and its people, then the company for someone not listed', () => {
    expect(tradeTitles('').slice(0, -1)).toEqual([
      'Alder Fire Sprinkler | No one on file. You name the signer next. | Trade company',
      'Mira Castellan | Estimator · Juniper Trenching | Trade company',
      `Odell Brandt | ${TRADE_MAIN_CONTACT} · Juniper Trenching | Trade company`,
      'Juniper Trenching | Someone not listed. You name the signer next. | Trade company',
    ])
  })

  it('with nothing typed under All the trade companies stay folded away, as the supply houses do', () => {
    expect(tradeTitles('', 'all')).toEqual(titles(''))
  })

  it('a typed word under All finds the company with its people', () => {
    expect(tradeTitles('juniper', 'all')).toEqual([
      'Mira Castellan | Estimator · Juniper Trenching | Trade company',
      `Odell Brandt | ${TRADE_MAIN_CONTACT} · Juniper Trenching | Trade company`,
      'Juniper Trenching | Someone not listed. You name the signer next. | Trade company',
      `${UNLISTED_ROW_TITLE} | Type their name and email next. | Not on a list`,
    ])
  })

  it('a person’s name or title finds that person alone', () => {
    expect(tradeTitles('mira', 'all').slice(0, -1)).toEqual(['Mira Castellan | Estimator · Juniper Trenching | Trade company'])
    expect(tradeTitles('estimator', 'all').slice(0, -1)).toEqual(['Mira Castellan | Estimator · Juniper Trenching | Trade company'])
    expect(tradeTitles('odell', 'all').slice(0, -1)).toEqual([`Odell Brandt | ${TRADE_MAIN_CONTACT} · Juniper Trenching | Trade company`])
  })

  it('the other chips list no trade company', () => {
    for (const chip of ['team', 'subs', 'customers', 'supply'] as const) expect(tradeTitles('juniper', chip).join('\n')).not.toContain('Juniper')
  })

  it('a person on file signs for the company, found through their own row there', () => {
    const row = partyRows({ ...lists, ...trades }, 'mira', 'trade')[0]
    expect(row?.key).toBe('gc_company_people:tp1')
    expect(row?.tone).toBe('outside')
    expect(row?.pick).toEqual({
      kind: 'record',
      business: { table: 'gc_companies', id: 't1', name: 'Juniper Trenching', party: 'trade' },
      record: { table: 'gc_company_people', id: 'tp1' },
      signer: { name: 'Mira Castellan', title: 'Estimator', email: 'mira@juniper.example' },
    })
  })

  it('the main contact signs on the company’s own record, and the paper gives them no title', () => {
    const row = partyRows({ ...lists, ...trades }, 'odell', 'trade')[0]
    expect(row?.key).toBe('gc_companies:t1:contact')
    expect(row?.pick).toEqual({
      kind: 'record',
      business: { table: 'gc_companies', id: 't1', name: 'Juniper Trenching', party: 'trade' },
      record: { table: 'gc_companies', id: 't1' },
      signer: { name: 'Odell Brandt', title: '', email: 'odell@juniper.example' },
    })
    // The email window keeps nobody: the signer is on the company's record already.
    if (row?.pick.kind === 'record') expect(sendWindowPartyOfPick(row.pick)).toEqual({ name: 'Juniper Trenching', unlisted: false, keepWith: null })
  })

  it('the company picked alone has its signer named next, and offers to keep them there', () => {
    const row = partyRows({ ...lists, ...trades }, 'alder', 'trade')[0]
    expect(row?.pick).toEqual({ kind: 'record', business: { table: 'gc_companies', id: 't2', name: 'Alder Fire Sprinkler', party: 'trade' }, record: { table: 'gc_companies', id: 't2' }, signer: null })
    if (row?.pick.kind === 'record') expect(sendWindowPartyOfPick(row.pick)).toEqual({ name: 'Alder Fire Sprinkler', unlisted: false, keepWith: 'Alder Fire Sprinkler' })
  })

  it('a main contact who is also on file is offered once, as the person on file', () => {
    const company = { id: 't1', name: 'Juniper Trenching', contactName: 'odell brandt', email: '' }
    const byName = tradeCompanyPeople(company, [{ id: 'tp2', name: 'Odell Brandt', role: 'Owner', email: null, companyId: 't1' }])
    expect(byName.map((p) => `${p.table}:${p.id}:${p.title}`)).toEqual(['gc_company_people:tp2:Owner'])
    const byAddress = tradeCompanyPeople({ ...company, contactName: 'O. Brandt', email: 'Odell@Juniper.example' }, [{ id: 'tp2', name: 'Odell Brandt', role: '', email: 'odell@juniper.example', companyId: 't1' }])
    expect(byAddress.map((p) => p.id)).toEqual(['tp2'])
    // Two people with no address on file are two people.
    const apart = tradeCompanyPeople({ ...company, contactName: 'Odell Brandt', email: '' }, [{ id: 'tp3', name: 'Mira Castellan', role: '', email: '', companyId: 't1' }])
    expect(apart.map((p) => p.name)).toEqual(['Mira Castellan', 'Odell Brandt'])
  })

  it('someone on file at another company, or with no name, is not listed under this one', () => {
    const people = tradeCompanyPeople({ id: 't2', name: 'Alder Fire Sprinkler', contactName: '', email: '' }, [
      { id: 'tp1', name: 'Mira Castellan', role: 'Estimator', email: null, companyId: 't1' },
      { id: 'tp9', name: '  ', role: '', email: null, companyId: 't2' },
    ])
    expect(people).toEqual([])
  })

  it('every row has its own key, with the main contact beside the company’s own row', () => {
    const rows = partyRows({ ...lists, ...trades }, '', 'trade')
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length)
  })

  it('the tag names the kind of business', () => {
    expect(partyBusinessTag({ party: 'customer' })).toBe('Customer')
    expect(partyBusinessTag({ party: 'supply_house' })).toBe('Supply house')
    expect(partyBusinessTag({ party: 'trade' })).toBe('Trade company')
  })

  it('the paper says who signs for the trade company', () => {
    expect(partySaysLine({ name: 'Juniper Trenching' }, '', 'Mira Castellan', 'Estimator')).toBe('Mira Castellan, Estimator, signing for Juniper Trenching')
  })
})

describe('the rows', () => {
  it('with nothing typed, All is the roster, and Someone not in any list is last', () => {
    expect(titles('')).toEqual(['Ortega Mechanical | Signs for themselves | Sub', 'Pat Tallman | Signs for themselves | Staff', 'Priya Nair | Signs for themselves | Staff', `${UNLISTED_ROW_TITLE} | Type their name and email next. | Not on a list`])
  })

  it('Team and Subs split the roster', () => {
    expect(titles('', 'team').slice(0, -1)).toEqual(['Pat Tallman | Signs for themselves | Staff', 'Priya Nair | Signs for themselves | Staff'])
    expect(titles('', 'subs').slice(0, -1)).toEqual(['Ortega Mechanical | Signs for themselves | Sub'])
  })

  it('Supply houses lists every house with its reps, then the house for someone not listed', () => {
    expect(titles('', 'supply').slice(0, -1)).toEqual([
      'Cedar Pipe and Supply | No one on file. You name the signer next. | Supply house',
      'Credit desk | Tallgrass Supply Co. | Supply house',
      'Lena Park | Branch manager · Tallgrass Supply Co. | Supply house',
      'Tallgrass Supply Co. | Someone not listed. You name the signer next. | Supply house',
    ])
  })

  it('a typed word finds a company with its people, a customer the database found, and the roster', () => {
    expect(titles('tall', 'all', [{ id: 'c2', name: 'Tallgrass Homes' }])).toEqual([
      'Credit desk | Tallgrass Supply Co. | Supply house',
      'Lena Park | Branch manager · Tallgrass Supply Co. | Supply house',
      'Tallgrass Supply Co. | Someone not listed. You name the signer next. | Supply house',
      // A person on file whose own name holds the word brings their customer's row with them alone.
      'Avery Tall | Dalton Property Group | Customer',
      'Tallgrass Homes | No one on file. You name the signer next. | Customer',
      'Pat Tallman | Signs for themselves | Staff',
      `${UNLISTED_ROW_TITLE} | Type their name and email next. | Not on a list`,
    ])
  })

  it('a person’s name finds that person alone, without their company’s other people', () => {
    expect(titles('lena')).toEqual(['Lena Park | Branch manager · Tallgrass Supply Co. | Supply house', `${UNLISTED_ROW_TITLE} | Type their name and email next. | Not on a list`])
  })

  it('a customer the database found lists the people on file there', () => {
    expect(titles('ridge', 'customers', [{ id: 'c1', name: 'Ridgeway Builders' }])).toEqual([
      'Dana Ruiz | Ridgeway Builders | Customer',
      'Ridgeway Builders | Someone not listed. You name the signer next. | Customer',
      `${UNLISTED_ROW_TITLE} | Type their name and email next. | Not on a list`,
    ])
  })

  it('Someone not in any list is always there, whatever is typed', () => {
    expect(titles('zzzz no such')).toEqual([`${UNLISTED_ROW_TITLE} | Type their name and email next. | Not on a list`])
  })

  it('every row has its own key', () => {
    const rows = partyRows({ ...lists, customers: [{ id: 'c1', name: 'Ridgeway Builders' }] }, 'r', 'all')
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length)
  })

  it('a label that is only part of a rep’s name is no title', () => {
    const rows = partyRows({ ...lists, reps: [{ id: 'r9', name: 'Lena Park', label: 'Lena', email: 'lena@tallgrass.example', houseId: 'h1', houseName: 'Tallgrass Supply Co.' }] }, 'lena', 'supply')
    expect(rows[0]?.sub).toBe('Tallgrass Supply Co.')
    expect(rows[0]?.pick).toMatchObject({ signer: { name: 'Lena Park', title: '' } })
  })

  it('a desk with no name is named by its label', () => {
    expect(repName({ name: null, label: 'Credit desk' })).toBe('Credit desk')
    expect(repName({ name: ' Lena Park ', label: 'Lena' })).toBe('Lena Park')
    expect(repName({ name: null, label: null })).toBe('A desk')
  })
})

describe('a sub under their company (punch list #403, step 6)', () => {
  const withCompany: PartyLists = { ...lists, roster: [...lists.roster, { name: 'Lee Sample', sub: true, company: 'ZZ Sample Mechanical LLC' }] }
  const rows = (typed: string, chip: Parameters<typeof partyRows>[2] = 'all') => partyRows(withCompany, typed, chip).map((r) => `${r.title} | ${r.sub} | ${r.tag}`)

  it('finds a worker by the company’s name, and says who they sign for', () => {
    expect(rows('sample mech').slice(0, -1)).toEqual(['Lee Sample | Signs for ZZ Sample Mechanical LLC | Sub'])
    expect(rows('lee', 'subs').slice(0, -1)).toEqual(['Lee Sample | Signs for ZZ Sample Mechanical LLC | Sub'])
    expect(rows('sample', 'team').slice(0, -1)).toEqual([])
  })

  it('a person with no company signs for themselves', () => {
    expect(rosterRowSub('')).toBe('Signs for themselves')
    expect(rosterRowSub('  ZZ Sample Mechanical LLC ')).toBe('Signs for ZZ Sample Mechanical LLC')
  })
})

describe('a pick', () => {
  const pick = (title: string, typed = '', chip: Parameters<typeof partyRows>[2] = 'supply'): PartyPick => partyRows(lists, typed, chip).find((r) => r.title === title)!.pick

  it('a person on the roster is their own paper, filed under their name', () => {
    expect(pick('Pat Tallman', '', 'all')).toEqual({ kind: 'roster', personName: 'Pat Tallman' })
  })

  it('a rep names the supply house as the party and the rep as the signer', () => {
    expect(pick('Lena Park')).toEqual({
      kind: 'record',
      business: { table: 'supply_houses', id: 'h1', name: 'Tallgrass Supply Co.', party: 'supply_house' },
      record: { table: 'supply_house_contacts', id: 'r1' },
      signer: { name: 'Lena Park', title: 'Branch manager', email: 'lena@tallgrass.example' },
    })
  })

  it('a company picked alone has no signer yet', () => {
    expect(pick('Tallgrass Supply Co.')).toEqual({ kind: 'record', business: { table: 'supply_houses', id: 'h1', name: 'Tallgrass Supply Co.', party: 'supply_house' }, record: { table: 'supply_houses', id: 'h1' }, signer: null })
  })

  it('the last row is someone on no list', () => {
    expect(pick(UNLISTED_ROW_TITLE)).toEqual({ kind: 'unlisted' })
  })
})

describe('what the email window says', () => {
  const company = sendWindowPartyOfPick({ kind: 'record', business: { table: 'customers', id: 'c2', name: 'Tallgrass Homes', party: 'customer' }, record: { table: 'customers', id: 'c2' }, signer: null })
  const rep = sendWindowPartyOfPick({
    kind: 'record',
    business: { table: 'supply_houses', id: 'h1', name: 'Tallgrass Supply Co.', party: 'supply_house' },
    record: { table: 'supply_house_contacts', id: 'r1' },
    signer: { name: 'Lena Park', title: 'Branch manager', email: 'lena@tallgrass.example' },
  })
  const unlisted = sendWindowPartyOfPick({ kind: 'unlisted' })

  it('a pick becomes what the window shows', () => {
    expect(rep).toEqual({ name: 'Tallgrass Supply Co.', unlisted: false, keepWith: null })
    expect(company).toEqual({ name: 'Tallgrass Homes', unlisted: false, keepWith: 'Tallgrass Homes' })
    expect(unlisted).toEqual({ name: '', unlisted: true, keepWith: null })
  })

  it('names the paper and the party under the title', () => {
    expect(sendPartyHint('Mutual secrecy agreement', rep)).toBe('Mutual secrecy agreement · Tallgrass Supply Co.')
    expect(sendPartyHint('Mutual secrecy agreement', unlisted)).toBe('Mutual secrecy agreement · not on a list')
  })

  it('says what the paper will say', () => {
    expect(partySaysLine(rep, '', 'Lena Park', 'Branch manager')).toBe('Lena Park, Branch manager, signing for Tallgrass Supply Co.')
    expect(partySaysLine(unlisted, 'Haddad Engineering', 'Noor Haddad', 'Structural engineer')).toBe('Noor Haddad, Structural engineer, signing for Haddad Engineering')
    // Someone on no list with no company signs for themselves.
    expect(partySaysLine(unlisted, '', 'Noor Haddad', '')).toBe('Noor Haddad')
    expect(partySaysLine(company, '', '', 'Owner')).toBe('')
  })

  it('freezes the party’s name: the business, else the typed company, else the signer', () => {
    expect(partyNameToKeep(rep, 'ignored', 'Lena Park')).toBe('Tallgrass Supply Co.')
    expect(partyNameToKeep(unlisted, ' Haddad Engineering ', 'Noor Haddad')).toBe('Haddad Engineering')
    expect(partyNameToKeep(unlisted, '', ' Noor Haddad ')).toBe('Noor Haddad')
    expect(partySigningFor(unlisted, '', 'Noor Haddad')).toBeNull()
    expect(partySigningFor(company, '', 'Wren Castillo')).toBe('Tallgrass Homes')
  })

  it('the tick names who is kept with whom', () => {
    expect(keepSignerWords(' Wren Castillo ', 'Tallgrass Homes')).toBe('Keep Wren Castillo with Tallgrass Homes')
    expect(keepSignerWords('', 'Tallgrass Homes')).toBe('')
  })

  it('an address the app already knows is named, so nobody is added twice', () => {
    expect(knownAddressWords({ name: 'Lena Park', party: 'supply_house' })).toBe('The app already keeps this address: Lena Park, at a supply house. The paper goes to that record, and nobody is added twice.')
    expect(knownAddressWords({ name: 'Noor Haddad', party: 'none' })).toBe('The app already keeps this address: Noor Haddad. The paper goes to that record, and nobody is added twice.')
    expect(knownAddressWords(null)).toBe('')
    expect(knownAddressRefusal({ name: 'Lena Park', party: 'supply_house' })).toBeNull()
    expect(knownAddressRefusal(null)).toBeNull()
  })

  it('an address that is someone on the roster is refused: they are picked from the list', () => {
    expect(knownAddressRefusal({ name: 'Pat Tallman', party: 'person' })).toBe('This address is Pat Tallman, who is on the roster. Close this and pick them from the list.')
    expect(knownAddressWords({ name: 'Pat Tallman', party: 'person' })).toBe('')
  })
})

describe('a press of Send email and the address look-up', () => {
  it('sends when nobody holds the address', () => {
    expect(addressLookUpVerdict(null, false)).toEqual({ kind: 'send' })
    expect(addressLookUpVerdict(null, true)).toEqual({ kind: 'send' })
  })

  it('refuses someone on the roster, whether or not the window had named them', () => {
    const pat = { name: 'Pat Tallman', party: 'person' as const }
    expect(addressLookUpVerdict(pat, false)).toEqual({ kind: 'hold', why: 'This address is Pat Tallman, who is on the roster. Close this and pick them from the list.' })
    expect(addressLookUpVerdict(pat, true)).toEqual(addressLookUpVerdict(pat, false))
  })

  it('names who holds the address and holds once, when the press came before the window named them', () => {
    const lena = { name: 'Lena Park', party: 'supply_house' as const }
    expect(addressLookUpVerdict(lena, false)).toEqual({
      kind: 'hold',
      why: 'The app already keeps this address: Lena Park, at a supply house. The paper goes to that record, and nobody is added twice. Press Send email again to send it to them.',
    })
  })

  it('sends to someone the window had already named', () => {
    expect(addressLookUpVerdict({ name: 'Lena Park', party: 'supply_house' }, true)).toEqual({ kind: 'send' })
    expect(addressLookUpVerdict({ name: 'Noor Haddad', party: 'none' }, true)).toEqual({ kind: 'send' })
  })

  it('keeps its words plain', () => {
    for (const words of [ADDRESS_NOT_CHECKED, KNOWN_ADDRESS_PRESS_AGAIN]) expect(plainWordsFailures(words), words).toEqual([])
  })
})

describe('a company’s past signers in Who is it with? (finding 616)', () => {
  const house = { table: 'supply_houses' as const, id: 'h2', name: 'Cedar Pipe and Supply', party: 'supply_house' as const }
  const past: PartyPastSigner[] = [
    { table: 'supply_houses', businessId: 'h2', name: 'Noor Haddad', title: 'Branch manager', email: 'noor@cedarpipe.example', signed: true },
    { table: 'supply_houses', businessId: 'h2', name: 'Sam Placeholder', title: '', email: 'sam@cedarpipe.example', signed: false },
    { table: 'supply_houses', businessId: 'h1', name: 'Lee Example', title: '', email: 'lee@tallgrass.example', signed: true },
  ]
  const rows = (typed: string, chip: Parameters<typeof partyRows>[2] = 'supply', over: Partial<PartyLists> = {}) => partyRows({ ...lists, pastSigners: past, ...over }, typed, chip)
  const words = (typed: string, chip: Parameters<typeof partyRows>[2] = 'supply') => rows(typed, chip).map((r) => `${r.title} | ${r.sub} | ${r.tag}`)

  it('a company with nobody on file offers who signed or was sent its papers, and its own row stops saying nobody', () => {
    expect(words('cedar').slice(0, -1)).toEqual([
      'Noor Haddad | Signed before · Branch manager · Cedar Pipe and Supply | Supply house',
      'Sam Placeholder | Sent before · Cedar Pipe and Supply | Supply house',
      'Cedar Pipe and Supply | Someone not listed. You name the signer next. | Supply house',
    ])
  })

  it('a past signer sits after the people on file, and is found by their own name alone', () => {
    expect(words('tallgrass').slice(0, -1)).toEqual([
      'Credit desk | Tallgrass Supply Co. | Supply house',
      'Lena Park | Branch manager · Tallgrass Supply Co. | Supply house',
      'Lee Example | Signed before · Tallgrass Supply Co. | Supply house',
      'Tallgrass Supply Co. | Someone not listed. You name the signer next. | Supply house',
    ])
    expect(words('noor', 'all').slice(0, -1)).toEqual(['Noor Haddad | Signed before · Branch manager · Cedar Pipe and Supply | Supply house'])
  })

  it('the pick is the company’s own record with them as the signer, marked so the email window offers to keep them', () => {
    const row = rows('noor')[0]
    expect(row?.key).toBe('supply_houses:h2:past:noor@cedarpipe.example')
    expect(row?.pick).toEqual({ kind: 'record', business: house, record: { table: 'supply_houses', id: 'h2' }, signer: { name: 'Noor Haddad', title: 'Branch manager', email: 'noor@cedarpipe.example' }, pastSigner: true })
    if (row?.pick.kind === 'record') expect(sendWindowPartyOfPick(row.pick)).toEqual({ name: 'Cedar Pipe and Supply', unlisted: false, keepWith: 'Cedar Pipe and Supply' })
    // A person on file is kept already: no tick, as before.
    const onFile = rows('lena')[0]
    if (onFile?.pick.kind === 'record') {
      expect(onFile.pick).not.toHaveProperty('pastSigner')
      expect(sendWindowPartyOfPick(onFile.pick).keepWith).toBeNull()
    }
  })

  it('someone on file already, by name or by address, is not offered twice', () => {
    const onFile = [{ name: 'Lena Park', email: 'lena@tallgrass.example' }]
    const tall = { table: 'supply_houses' as const, id: 'h1', name: 'Tallgrass Supply Co.', party: 'supply_house' as const }
    const same: PartyPastSigner[] = [
      { table: 'supply_houses', businessId: 'h1', name: 'lena park', title: '', email: '', signed: true },
      { table: 'supply_houses', businessId: 'h1', name: 'L. Park', title: '', email: 'Lena@Tallgrass.example', signed: false },
    ]
    expect(pastSignerPeople(tall, onFile, same)).toEqual([])
  })

  it('one row a person: a signature wins over a copy that was only sent, and a paper with no name is nobody', () => {
    const twice: PartyPastSigner[] = [
      { table: 'supply_houses', businessId: 'h2', name: 'Noor Haddad', title: '', email: 'noor@cedarpipe.example', signed: false },
      { table: 'supply_houses', businessId: 'h2', name: 'Noor Haddad', title: 'Branch manager', email: 'noor@cedarpipe.example', signed: true },
      { table: 'supply_houses', businessId: 'h2', name: '  ', title: '', email: 'nobody@cedarpipe.example', signed: true },
    ]
    const people = pastSignerPeople(house, [], twice)
    expect(people.map((p) => `${p.name} | ${p.says} | ${p.title}`)).toEqual([`Noor Haddad | ${PAST_SIGNER_WORDS.signed} | Branch manager`])
  })

  it('a customer and a trade company offer theirs too, and another company’s are never mixed in', () => {
    const mixed: PartyPastSigner[] = [
      { table: 'customers', businessId: 'c1', name: 'Wren Castillo', title: '', email: 'wren@ridgeway.example', signed: true },
      { table: 'gc_companies', businessId: 't2', name: 'Noor Haddad', title: 'Owner', email: '', signed: false },
      // The same id in another list is another company.
      { table: 'supply_houses', businessId: 'c1', name: 'Sam Placeholder', title: '', email: '', signed: true },
    ]
    const customer = partyRows({ ...lists, pastSigners: mixed, customers: [{ id: 'c1', name: 'Ridgeway Builders' }] }, 'ridge', 'customers').map((r) => `${r.title} | ${r.sub}`)
    expect(customer.slice(0, -1)).toEqual(['Dana Ruiz | Ridgeway Builders', 'Wren Castillo | Signed before · Ridgeway Builders', 'Ridgeway Builders | Someone not listed. You name the signer next.'])
    const trade = partyRows({ ...lists, ...trades, pastSigners: mixed }, 'alder', 'trade').map((r) => `${r.title} | ${r.sub}`)
    expect(trade.slice(0, -1)).toEqual(['Noor Haddad | Sent before · Owner · Alder Fire Sprinkler', 'Alder Fire Sprinkler | Someone not listed. You name the signer next.'])
  })

  it('with no past signers read the list is what it was, and every row keeps its own key', () => {
    expect(partyRows({ ...lists, pastSigners: [] }, '', 'supply')).toEqual(partyRows(lists, '', 'supply'))
    const all = rows('', 'supply')
    expect(new Set(all.map((r) => r.key)).size).toBe(all.length)
  })
})
