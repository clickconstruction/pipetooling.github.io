import { describe, expect, it } from 'vitest'
import { emailFileRows, KEEP_FILE_BYTES } from '../emailIn/emailLine'
import type { EmailFile, EmailIn, GmailPart } from '../emailIn/gmailMessage'
import { GC_OFFICE_TEAM } from '../gc/access'
import { buildLedgerPrefixMap } from '../ledgerDisplayPrefixes'
import { plainWordsFailures } from '../plainWords'
import { MY_MAIL_REFUSAL_WORDS, type MyMailJobChip, type MyMailRow } from './contract'
import { orFilter } from './gmailMineFakes'
import { guessJob, type MyMailGuessFacts } from './mailGuess'
import {
  bidIsOpen,
  columnNotPushed,
  contactJobsOf,
  contactsByAddress,
  conversationGuess,
  conversationJobs,
  conversationWhy,
  customerOpenJobs,
  domainCustomers,
  domainFilter,
  fencedQuery,
  filledRow,
  FOLLOW_ROWS_PER_RUN,
  FOLLOW_WINDOW_DAYS,
  followPeople,
  followSince,
  followWindow,
  gcProjectIsOpen,
  gmailRefusal,
  isDuplicateKey,
  isFollowRequest,
  isTagTie,
  knownLines,
  knownOwnLines,
  MY_MAIL_EML_MIME,
  MY_MAIL_FOLLOW_GONE,
  MY_MAIL_HTML_MAX,
  MY_MAIL_OFFICE_ROLES,
  MY_MAIL_QUERY_MAX,
  MY_MAIL_REFUSAL_STATUS,
  leftOutOfTab,
  myMailAddressKey,
  myMailBodyHtml,
  myMailEmlPath,
  myMailFileList,
  myMailFilePath,
  myMailFileRow,
  myMailGuessAsks,
  myMailGuessFacts,
  myMailHiddenLabelIds,
  myMailHiddenLabels,
  myMailJobs,
  myMailLineRow,
  myMailOurDomains,
  myMailParties,
  myMailQuery,
  myMailTagEventKey,
  myMailTagEventRow,
  myMailTagEventWords,
  tagAllFiled,
  myMailTaggedBy,
  MAIL_SAVED_BODY,
  MAIL_SAVED_BATCH_MINUTES,
  MAIL_SAVED_CHANNEL,
  MAIL_SAVED_TEMPLATE,
  mailSavedBatchSince,
  mailSavedFacts,
  mailSavedTitle,
  MY_MAIL_TAGGED_PAGE,
  inAskedBoxes,
  taggedNextToken,
  taggedOffset,
  LABEL_CLEANUP_PER_RUN,
  LABEL_CLEANUP_TRIES,
  labelCleanupCounts,
  labelCleanupDue,
  labelCleanupMarked,
  labelCleanupReason,
  oldLabelId,
  onWorkspace,
  readLabelCleanup,
  SEAT_UNTAG_WORDS,
  seatMayUntag,
  seatTagRecord,
  seatTagsOf,
  untagHeldWhy,
  untagPlanPreview,
  myMailTagRecord,
  myMailTeam,
  neverRead,
  newestMailAt,
  orphanCopies,
  parseMyMailRequest,
  pipelineIsOpen,
  planFollow,
  PLACED_LINE_WORDS,
  placedByAppWords,
  placedLineWords,
  planUntag,
  planUntagSweep,
  sentFollowQuery,
  sentPlacement,
  sentSince,
  safeFileName,
  stoppedRefusal,
  tagRowJob,
  tokenRefusal,
  wantsGuess,
  withTies,
  type MyMailFollowLine,
  type MyMailFollowUserRow,
  type MyMailLine,
  type MyMailPageFacts,
  type MyMailPipelineRow,
} from './mineFunction'
import { planTag, type MyMailTagStep } from './tagPlan'

// Made-up people and jobs: Marisol Vega (the estimator whose box it is), Dale Okafor at Ridgeway Builders (4 Elm Ct,
// JP1077), Priya Nair at the Cedar Bend HOA (the clubhouse bid, BP523), the Harbor clinic GC project (#42).
const MARISOL = 'u-marisol'
const ELM = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a01'
const HARBOR = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a02'
const CLUB = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a03'
const CLINIC = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a04'
const MILL = '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a05'
const prefixes = buildLedgerPrefixMap([{ id: 'st-plumb', ledger_job_prefix: 'JP', ledger_bid_prefix: 'BP' }])

const pipeline = (id: string, hcp: string, name: string, over: Partial<MyMailPipelineRow> = {}): MyMailPipelineRow => ({
  id,
  hcp_number: hcp,
  click_number: '',
  job_name: name,
  service_type_id: 'st-plumb',
  status: 'working',
  customer_id: 'cust-ridgeway',
  gc_customer_id: null,
  ...over,
})

const row = (gmailId: string, over: Partial<MyMailRow> = {}): MyMailRow => ({
  gmailId,
  threadId: `t-${gmailId}`,
  direction: 'in',
  who: { name: 'Dale Okafor', address: 'dale@ridgeway.example' },
  subject: 'Thursday',
  snippet: '',
  at: '2026-11-01T15:12:00.000Z',
  files: 0,
  folded: null,
  tagged: null,
  guess: null,
  inMessages: null,
  ...over,
})

describe('parseMyMailRequest: what the tab may ask', () => {
  it('reads a list, To tag when no view is named, the search trimmed and the labels once each in Gmail’s order', () => {
    expect(parseMyMailRequest({ action: 'list' })).toEqual({ action: 'list', view: 'toTag' })
    expect(parseMyMailRequest({ action: 'list', view: 'all', q: '  from:dale  ', pageToken: '0589483613', labels: ['SENT', 'INBOX', 'SENT'] })).toEqual({
      action: 'list',
      view: 'all',
      q: 'from:dale',
      pageToken: '0589483613',
      labels: ['INBOX', 'SENT'],
    })
    expect(parseMyMailRequest({ action: 'list', view: 'tagged', labels: [], q: '', pageToken: null })).toEqual({ action: 'list', view: 'tagged' })
  })

  it('refuses a list it cannot read: a view, a label or a page token it does not know, a search too long', () => {
    expect(parseMyMailRequest({ action: 'list', view: 'inbox' })).toBeNull()
    expect(parseMyMailRequest({ action: 'list', labels: ['DRAFT'] })).toBeNull()
    expect(parseMyMailRequest({ action: 'list', labels: 'INBOX' })).toBeNull()
    expect(parseMyMailRequest({ action: 'list', pageToken: '../../x' })).toBeNull()
    expect(parseMyMailRequest({ action: 'list', q: 42 })).toBeNull()
    expect(parseMyMailRequest({ action: 'list', q: 'x'.repeat(MY_MAIL_QUERY_MAX + 1) })).toBeNull()
  })

  it('reads an open, a tag and an untag by Gmail’s ids alone, and a job by its kind and uuid, lower-case', () => {
    expect(parseMyMailRequest({ action: 'open', gmailId: '18c2f0a9b3d4e5f6' })).toEqual({ action: 'open', gmailId: '18c2f0a9b3d4e5f6' })
    expect(parseMyMailRequest({ action: 'tag', threadId: '18c2f0a9b3d4e5f6', job: { kind: 'pipeline', id: ELM.toUpperCase() } })).toEqual({
      action: 'tag',
      threadId: '18c2f0a9b3d4e5f6',
      job: { kind: 'pipeline', id: ELM },
    })
    expect(parseMyMailRequest({ action: 'untag', threadId: '18c2f0a9b3d4e5f6' })).toEqual({ action: 'untag', threadId: '18c2f0a9b3d4e5f6' })
  })

  it('refuses an id that is not Gmail’s, a job that is not one, an action it does not know, and no body at all', () => {
    expect(parseMyMailRequest({ action: 'open', gmailId: 'a/b' })).toBeNull()
    expect(parseMyMailRequest({ action: 'open' })).toBeNull()
    expect(parseMyMailRequest({ action: 'tag', threadId: 't1', job: { kind: 'customer', id: ELM } })).toBeNull()
    expect(parseMyMailRequest({ action: 'tag', threadId: 't1', job: { kind: 'bid', id: 'BP523' } })).toBeNull()
    expect(parseMyMailRequest({ action: 'tag', threadId: 't1' })).toBeNull()
    expect(parseMyMailRequest({ action: 'untag', threadId: '' })).toBeNull()
    expect(parseMyMailRequest({ action: 'delete', threadId: 't1' })).toBeNull()
    expect(parseMyMailRequest(null)).toBeNull()
    expect(parseMyMailRequest('list')).toBeNull()
  })
})

describe('myMailQuery: the Gmail search a page reads', () => {
  const FENCE = '-in:drafts -in:spam -in:trash -in:chats'

  it('reads the Inbox and Sent, never Drafts, Spam, Trash or Chats, and no view names a label of the app’s', () => {
    // A tag puts no label on a mail (v2.7035): what is tagged is the database's own record alone, in every view.
    expect(myMailQuery({ view: 'toTag' })).toBe(`(in:inbox OR in:sent) ${FENCE}`)
    expect(myMailQuery({ view: 'all' })).toBe(`(in:inbox OR in:sent) ${FENCE}`)
    expect(myMailQuery({ view: 'tagged', q: 'water heater' })).toBe(`(in:inbox OR in:sent) ${FENCE} (water heater)`)
    for (const view of ['toTag', 'tagged', 'all'] as const) expect(myMailQuery({ view })).not.toContain('ClickTooling')
  })

  it('pages Tagged by a count of our own, a page of conversations at a time', () => {
    expect([taggedOffset(undefined), taggedOffset(null), taggedOffset(''), taggedOffset('15'), taggedOffset('page-2'), taggedOffset('-3'), taggedOffset('1234567')]).toEqual([0, 0, 0, 15, 0, 0, 0])
    expect(taggedNextToken(0, MY_MAIL_TAGGED_PAGE)).toBe(String(MY_MAIL_TAGGED_PAGE))
    expect(taggedNextToken(15, MY_MAIL_TAGGED_PAGE)).toBe(String(15 + MY_MAIL_TAGGED_PAGE))
    expect(taggedNextToken(15, MY_MAIL_TAGGED_PAGE - 1)).toBeNull()
    expect(taggedNextToken(0, 0)).toBeNull()
  })

  it('shows every mail of a tagged conversation, an archived one too, unless one box alone is asked for', () => {
    expect(inAskedBoxes([], undefined)).toBe(true)
    expect(inAskedBoxes(['CATEGORY_PERSONAL'], ['INBOX', 'SENT'])).toBe(true)
    expect(inAskedBoxes(['INBOX'], ['SENT'])).toBe(false)
    expect(inAskedBoxes(['SENT', 'IMPORTANT'], ['SENT'])).toBe(true)
    expect(inAskedBoxes(undefined, ['INBOX'])).toBe(false)
  })

  it('reads one box when one is asked for, and leaves out each label the person named, once, its quotes dropped', () => {
    expect(myMailQuery({ view: 'all', labels: ['SENT'], hidden: ['Personal', ' personal ', 'Kids "soccer"', '  '] })).toBe(`in:sent ${FENCE} -label:"Personal" -label:"Kids soccer"`)
  })

  it('puts the person’s own search in a group of its own, so it can never reach past the fence', () => {
    expect(myMailQuery({ view: 'all', q: 'from:dale OR from:priya' })).toBe(`(in:inbox OR in:sent) ${FENCE} (from:dale OR from:priya)`)
    expect(fencedQuery('x) OR (in:drafts')).toBe('(x OR in:drafts)')
    expect(fencedQuery('{in:drafts in:spam}')).toBe('(in:drafts in:spam)')
    expect(fencedQuery('subject:"water heater"')).toBe('(subject:"water heater")')
    expect(fencedQuery('"water heater')).toBe('(water heater)')
    expect(fencedQuery(' ( ) ')).toBe('')
  })

  it('reads the labels a person leaves out, and finds their Gmail ids by the name whole, case-blind', () => {
    expect(myMailHiddenLabels([' Personal ', '', 'Kids', 42, null])).toEqual(['Personal', 'Kids'])
    expect(myMailHiddenLabels(null)).toEqual([])
    const labels = [
      { id: 'INBOX', name: 'INBOX' },
      { id: 'Label_7', name: 'personal' },
      { id: 'Label_8', name: 'Personal/Taxes' },
      { id: 'Label_9', name: 'Kids "soccer"' },
    ]
    // The name whole: a nested label under it is its own label, and a hidden label Gmail does not hold is none.
    expect(myMailHiddenLabelIds(labels, ['Personal', 'Kids "soccer"', 'Gone'])).toEqual(['Label_7', 'Label_9'])
    expect(myMailHiddenLabelIds(labels, [])).toEqual([])
    expect(myMailHiddenLabelIds(undefined, ['Personal'])).toEqual([])
  })

  it('knows a draft, a mail in Spam or Trash and a chat by their labels', () => {
    expect(neverRead(['INBOX', 'CATEGORY_PERSONAL'])).toBe(false)
    expect(neverRead(['SENT', 'DRAFT'])).toBe(true)
    expect(neverRead(['SPAM'])).toBe(true)
    expect(neverRead(['TRASH'])).toBe(true)
    expect(neverRead(['CHAT'])).toBe(true)
    expect(neverRead(['toString'])).toBe(false)
    expect(neverRead(undefined)).toBe(false)
  })

  it('leaves out of the tab what is never read, and a mail under a label the person leaves out, by Gmail’s id', () => {
    expect(leftOutOfTab(['INBOX', 'Label_7'], ['Label_7'])).toBe(true)
    expect(leftOutOfTab(['INBOX', 'Label_8'], ['Label_7'])).toBe(false)
    expect(leftOutOfTab(['SENT', 'DRAFT'], [])).toBe(true)
    expect(leftOutOfTab(['INBOX'], [])).toBe(false)
    // The id, never the name: a label named like a hidden one is not it.
    expect(leftOutOfTab(['Personal'], ['Label_7'])).toBe(false)
    expect(leftOutOfTab(undefined, ['Label_7'])).toBe(false)
  })
})

describe('the refusals: their statuses and their words', () => {
  it('gives every refusal its status', () => {
    expect(Object.keys(MY_MAIL_REFUSAL_STATUS).sort()).toEqual(Object.keys(MY_MAIL_REFUSAL_WORDS).sort())
    expect(MY_MAIL_REFUSAL_STATUS).toMatchObject({ signIn: 401, readOnly: 403, officeOnly: 403, off: 403, imitated: 403, offWorkspace: 403, badRequest: 400, notFound: 404, google: 502 })
  })

  it('reads an address Google will not hand the app as off the Workspace, with Google’s reason after ours', () => {
    const r = tokenRefusal('Google token exchange failed (401): Client is unauthorized to retrieve access tokens using this method, or client not authorized for any of the scopes requested.')
    expect(r).toEqual({
      ok: false,
      error: 'offWorkspace',
      words: `${MY_MAIL_REFUSAL_WORDS.offWorkspace} Google said: Client is unauthorized to retrieve access tokens using this method, or client not authorized for any of the scopes requested.`,
    })
    expect(tokenRefusal('Google token exchange failed (400): Invalid email or User ID')).toMatchObject({ error: 'offWorkspace', words: `${MY_MAIL_REFUSAL_WORDS.offWorkspace} Google said: Invalid email or User ID.` })
    expect(tokenRefusal('Google token exchange failed (403): admin_policy_enforced').error).toBe('offWorkspace')
  })

  it('reads any other failure at the token step as Google’s own', () => {
    expect(tokenRefusal('Google token exchange failed (503): backendError')).toEqual({ ok: false, error: 'google', words: `${MY_MAIL_REFUSAL_WORDS.google} Google said: backendError.` })
    expect(tokenRefusal('error sending request for url (https://oauth2.googleapis.com/token)')).toMatchObject({ error: 'google', words: `${MY_MAIL_REFUSAL_WORDS.google} The reason: error sending request for url (https://oauth2.googleapis.com/token).` })
  })

  it('reads a mail Gmail no longer has as not there, and any other Gmail failure as Google’s, with Gmail’s reason', () => {
    expect(gmailRefusal({ status: 404, message: 'Gmail /messages/abc failed (404): Requested entity was not found.' }, true)).toEqual({ ok: false, error: 'notFound', words: MY_MAIL_REFUSAL_WORDS.notFound })
    expect(gmailRefusal({ status: 404, message: 'Gmail /history failed (404): Not Found' })).toMatchObject({ error: 'google' })
    expect(gmailRefusal({ status: 429, message: 'Gmail /messages/abc failed (429): User-rate limit exceeded' }, true)).toEqual({ ok: false, error: 'google', words: `${MY_MAIL_REFUSAL_WORDS.google} Gmail said: User-rate limit exceeded.` })
  })

  it('says what stopped, that what was done stays, and the database’s reason, our part in plain words', () => {
    const r = stoppedRefusal('The tag stopped partway. A line could not be written.', 'permission denied for table messages')
    expect(r).toEqual({ ok: false, error: 'google', words: 'The tag stopped partway. A line could not be written. What was done stays. Try again in a minute. The database said: permission denied for table messages.' })
    expect(plainWordsFailures('The tag stopped partway. A line could not be written. What was done stays. Try again in a minute.')).toEqual([])
    expect(stoppedRefusal('The app could not finish that.', 'boom', 'The reason').words).toBe('The app could not finish that. What was done stays. Try again in a minute. The reason: boom.')
  })
})

/** Text as Gmail sends a part's bytes: base64url of its bytes. */
const b64url = (bytes: Uint8Array): string => {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const utf8 = (text: string) => b64url(new TextEncoder().encode(text))

describe('the mail, for the reader', () => {
  const html: GmailPart = { mimeType: 'text/html', headers: [{ name: 'Content-Type', value: 'text/html; charset="UTF-8"' }], body: { data: utf8('<p>Owner wants the <b>50-gal</b>.</p>') } }
  const plain: GmailPart = { mimeType: 'text/plain', headers: [{ name: 'Content-Type', value: 'text/plain; charset="UTF-8"' }], body: { data: utf8('Owner wants the 50-gal.') } }

  it('answers the HTML part of a mail as sent, and none for a plain mail', () => {
    expect(myMailBodyHtml({ payload: { mimeType: 'multipart/alternative', parts: [plain, html] } })).toBe('<p>Owner wants the <b>50-gal</b>.</p>')
    expect(myMailBodyHtml({ payload: { mimeType: 'multipart/mixed', parts: [plain] } })).toBeNull()
    expect(myMailBodyHtml({})).toBeNull()
  })

  it('reads the HTML by its charset, and leaves out an HTML file sent as an attachment', () => {
    const latin = { mimeType: 'text/html', headers: [{ name: 'Content-Type', value: 'text/html; charset=ISO-8859-1' }], body: { data: b64url(new Uint8Array([0x3c, 0x70, 0x3e, 0x43, 0x61, 0x66, 0xe9, 0x3c, 0x2f, 0x70, 0x3e])) } }
    expect(myMailBodyHtml({ payload: latin })).toBe('<p>Café</p>')
    const attached: GmailPart = { ...html, filename: 'invoice.html', headers: [{ name: 'Content-Disposition', value: 'attachment; filename="invoice.html"' }] }
    expect(myMailBodyHtml({ payload: { mimeType: 'multipart/mixed', parts: [plain, attached] } })).toBeNull()
  })

  it('leaves a body longer than an open answers to its words', () => {
    const long = { mimeType: 'text/html', body: { data: utf8(`<p>${'x'.repeat(MY_MAIL_HTML_MAX)}</p>`) } }
    expect(myMailBodyHtml({ payload: long })).toBeNull()
  })

  it('draws a header’s addresses with their names, and the files the row counts, a signature’s logo left out', () => {
    expect(myMailParties([{ name: ' Dale Okafor ', address: 'dale@ridgeway.example ' }, { name: null, address: 'ap@harlanfreight.example' }])).toEqual([
      { name: 'Dale Okafor', address: 'dale@ridgeway.example' },
      { name: '', address: 'ap@harlanfreight.example' },
    ])
    const files: EmailFile[] = [
      { partId: '1', name: 'elm-ct-spec-sheet.pdf', mime: 'application/pdf', size: 212_000, attachmentId: 'a1', data: null, inline: false },
      { partId: '2', name: 'logo.png', mime: 'image/png', size: 4_100, attachmentId: 'a2', data: null, inline: true },
    ]
    expect(myMailFileList({ files })).toEqual([{ name: 'elm-ct-spec-sheet.pdf', mime: 'application/pdf', size: 212_000 }])
  })
})

describe('which jobs are open, and their chips', () => {
  it('holds a bid open until it has an outcome, a GC project until it is closed or lost, a Pipeline job until it is paid', () => {
    expect(bidIsOpen({ outcome: null })).toBe(true)
    expect(bidIsOpen({ outcome: ' ' })).toBe(true)
    expect(bidIsOpen({ outcome: 'won' })).toBe(false)
    expect(bidIsOpen({ outcome: 'started_or_complete' })).toBe(false)
    expect(gcProjectIsOpen({ stage: 'building', lost_on: null })).toBe(true)
    expect(gcProjectIsOpen({ stage: 'Closed', lost_on: null })).toBe(false)
    expect(gcProjectIsOpen({ stage: 'bidding', lost_on: '2026-10-02' })).toBe(false)
    expect(pipelineIsOpen({ status: 'billed' })).toBe(true)
    expect(pipelineIsOpen({ status: 'paid' })).toBe(false)
  })

  it('draws each job’s chip as the app numbers it, and says whether it is open', () => {
    const got = myMailJobs({
      bids: [{ id: CLUB, bid_number: '523', project_name: 'Cedar Bend clubhouse', service_type_id: 'st-plumb', outcome: null }],
      projects: [{ id: CLINIC, project_number: '42', name: 'Harbor clinic', stage: 'closed', lost_on: null }],
      pipeline: [pipeline(ELM, '1077', '4 Elm Ct'), pipeline(HARBOR, '1081', '19 Harbor Ln', { status: 'paid' })],
      prefixes,
    })
    expect(got.chips).toEqual({
      [`bid:${CLUB}`]: { kind: 'bid', id: CLUB, key: `bid:${CLUB}`, num: 'BP523', name: 'Cedar Bend clubhouse' },
      [`project:${CLINIC}`]: { kind: 'project', id: CLINIC, key: `project:${CLINIC}`, num: '#42', name: 'Harbor clinic' },
      [`pipeline:${ELM}`]: { kind: 'pipeline', id: ELM, key: `pipeline:${ELM}`, num: 'JP1077', name: '4 Elm Ct' },
      [`pipeline:${HARBOR}`]: { kind: 'pipeline', id: HARBOR, key: `pipeline:${HARBOR}`, num: 'JP1081', name: '19 Harbor Ln' },
    })
    expect(got.open).toEqual({ [`bid:${CLUB}`]: true, [`project:${CLINIC}`]: false, [`pipeline:${ELM}`]: true, [`pipeline:${HARBOR}`]: false })
    expect(got.jobs.map((j) => j.key)).toEqual([`bid:${CLUB}`, `project:${CLINIC}`, `pipeline:${ELM}`, `pipeline:${HARBOR}`])
  })
})

describe('the facts a page’s guesses read', () => {
  const elmChip: MyMailJobChip = { kind: 'pipeline', id: ELM, key: `pipeline:${ELM}`, num: 'JP1077', name: '4 Elm Ct' }

  it('asks for the parties’ addresses, the subjects’ numbers and the domains worth asking about', () => {
    const asks = myMailGuessAsks(
      [
        row('a', { who: { name: 'Dale', address: ' Dale@Ridgeway.example ' }, subject: 'Re: JP1077 water heater' }),
        row('b', { who: { name: '', address: 'ana.ruiz@gmail.com' }, subject: '(no subject)' }),
        row('c', { who: { name: 'Rosa', address: 'rosa@clickplumbing.example' }, subject: 'BP523 and #42' }),
        row('d', { who: { name: '', address: 'not-an-address' } }),
      ],
      myMailOurDomains(['marisol@clickplumbing.example', 'team@noreply.clicktooling.example']),
    )
    expect(asks).toEqual({ addresses: ['dale@ridgeway.example', 'ana.ruiz@gmail.com', 'rosa@clickplumbing.example'], numbers: ['1077', '523', '42'], domains: ['ridgeway.example'] })
  })

  it('writes a domain filter for PostgREST, a domain it cannot name safely left out', () => {
    expect(domainFilter(['email'], ['ridgeway.example', 'cedar-bend.example'])).toBe('email.ilike.*@ridgeway.example,email.ilike.*@cedar-bend.example')
    expect(domainFilter(['contact_info->>email', 'billing_email'], ['ridgeway.example', 'x),id.eq.1'])).toBe('contact_info->>email.ilike.*@ridgeway.example,billing_email.ilike.*@ridgeway.example')
  })

  it('folds the reads into maps: the contacts on an address, a contact’s jobs with its star', () => {
    expect(contactsByAddress([{ contact_id: 'c-dale', key: 'dale@ridgeway.example' }, { contact_id: 'c-dale', value: 'Dale@Ridgeway.example' }, { contact_id: 'c-dale-2', key: 'dale@ridgeway.example' }])).toEqual({
      'dale@ridgeway.example': ['c-dale', 'c-dale-2'],
    })
    expect(
      contactJobsOf([
        { contact_id: 'c-dale', bid_id: null, project_id: null, jobs_ledger_id: ELM, is_default: false },
        { contact_id: 'c-dale', bid_id: null, project_id: null, jobs_ledger_id: ELM, is_default: true },
        { contact_id: 'c-dale', bid_id: CLUB, project_id: null, jobs_ledger_id: null, is_default: null },
        { contact_id: 'c-odd', bid_id: null, project_id: null, jobs_ledger_id: null },
      ]),
    ).toEqual({ 'c-dale': [{ key: `pipeline:${ELM}`, star: true }, { key: `bid:${CLUB}`, star: false }] })
  })

  it('finds the customers on a domain by their own emails and their people’s, and a customer with no name says nothing', () => {
    expect(
      domainCustomers(
        ['ridgeway.example', 'cedarbend.example'],
        [
          { id: 'cust-ridgeway', name: 'Ridgeway Builders', contact_info: { email: 'office@ridgeway.example' }, billing_email: 'ap@ridgeway.example' },
          { id: 'cust-cedar', name: 'Cedar Bend HOA', contact_info: null, billing_email: null },
          { id: 'cust-blank', name: ' ', contact_info: { email: 'x@cedarbend.example' } },
        ],
        [
          { customer_id: 'cust-cedar', email: 'Priya@CedarBend.example' },
          { customer_id: 'cust-ridgeway', email: 'dale@ridgeway.example' },
          { customer_id: 'cust-gone', email: 'old@cedarbend.example' },
        ],
      ),
    ).toEqual({ 'ridgeway.example': [{ customerId: 'cust-ridgeway', name: 'Ridgeway Builders' }], 'cedarbend.example': [{ customerId: 'cust-cedar', name: 'Cedar Bend HOA' }] })
  })

  it('lists each customer’s open Pipeline jobs, as the billed customer and as the GC', () => {
    expect(
      customerOpenJobs([
        pipeline(ELM, '1077', '4 Elm Ct'),
        pipeline(HARBOR, '1081', '19 Harbor Ln', { status: 'paid' }),
        pipeline('j-3', '1090', '7 Mill Rd', { customer_id: 'cust-owner', gc_customer_id: 'cust-ridgeway' }),
      ]),
    ).toEqual({ 'cust-ridgeway': [`pipeline:${ELM}`, 'pipeline:j-3'], 'cust-owner': ['pipeline:j-3'] })
  })

  const page = (over: Partial<MyMailPageFacts> = {}): MyMailPageFacts => ({
    ...myMailJobs({ bids: [], projects: [], pipeline: [pipeline(ELM, '1077', '4 Elm Ct'), pipeline(HARBOR, '1081', '19 Harbor Ln')], prefixes }),
    contactsByAddress: {},
    contactJobs: {},
    domainCustomers: {},
    customerOpenJobs: {},
    ...over,
  })

  it('guesses from the party’s one contact and its star, and from nothing when two contacts hold the address', () => {
    const facts = page({ contactsByAddress: { 'dale@ridgeway.example': ['c-dale'] }, contactJobs: { 'c-dale': [{ key: `pipeline:${ELM}`, star: true }, { key: `pipeline:${HARBOR}`, star: false }] } })
    const dale = row('a')
    expect(guessJob(dale, myMailGuessFacts(dale, facts))).toEqual({ ...elmChip, why: 'Dale Okafor is on this job' })
    const two = page({ contactsByAddress: { 'dale@ridgeway.example': ['c-dale', 'c-dale-2'] }, contactJobs: facts.contactJobs })
    expect(myMailGuessFacts(dale, two).partyJobs).toEqual([])
    expect(guessJob(dale, myMailGuessFacts(dale, two))).toBeNull()
  })

  it('marks the party’s own jobs as theirs for the subject, so a job’s name in it counts', () => {
    const facts = page({ contactsByAddress: { 'dale@ridgeway.example': ['c-dale'] }, contactJobs: { 'c-dale': [{ key: `pipeline:${HARBOR}`, star: false }, { key: `pipeline:${ELM}`, star: false }] } })
    const named = row('a', { subject: 'Re: 4 Elm Ct water heater' })
    expect(guessJob(named, myMailGuessFacts(named, facts))).toEqual({ ...elmChip, why: 'the subject names 4 Elm Ct' })
  })

  it('guesses from a customer’s domain with one open job, and not from one with two', () => {
    const one = page({ domainCustomers: { 'ridgeway.example': [{ customerId: 'cust-ridgeway', name: 'Ridgeway Builders' }] }, customerOpenJobs: { 'cust-ridgeway': [`pipeline:${ELM}`] } })
    const ana = row('a', { who: { name: 'Ana Ruiz', address: 'ana@ridgeway.example' } })
    expect(guessJob(ana, myMailGuessFacts(ana, one))).toEqual({ ...elmChip, why: 'ridgeway.example is Ridgeway Builders' })
    const two = page({ domainCustomers: one.domainCustomers, customerOpenJobs: { 'cust-ridgeway': [`pipeline:${ELM}`, `pipeline:${HARBOR}`] } })
    expect(guessJob(ana, myMailGuessFacts(ana, two))).toBeNull()
  })

  it('does not suggest or auto-file for the last customer left after filtering open jobs', () => {
    const ana = row('a', { who: { name: 'Ana Ruiz', address: 'ana@ridgeway.example' } })
    const companies = [{ customerId: 'first', name: 'Builders' }, { customerId: 'second', name: 'Builders' }]
    for (const first of [[], [`pipeline:${ELM}`], [`pipeline:${ELM}`, 'pipeline:other']]) {
      for (const customers of [companies, [...companies].reverse()]) {
        const facts = myMailGuessFacts(ana, page({
          domainCustomers: { 'ridgeway.example': customers },
          customerOpenJobs: { first, second: [`pipeline:${HARBOR}`] },
        }))
        expect(guessJob(ana, facts)).toBeNull()
        expect(sentPlacement(ana.who, facts)).toBeNull()
      }
    }
  })

  it('fills a row with its tag, its line and its guess, and draws no guess on a tagged row', () => {
    const line = { id: 'm-1', bid_id: null, project_id: null, jobs_ledger_id: ELM }
    expect(filledRow(row('a'), { tagged: elmChip, line, guess: { ...elmChip, why: 'x' } })).toMatchObject({ tagged: { ...elmChip, messageId: 'm-1' }, inMessages: { messageId: 'm-1', jobKey: `pipeline:${ELM}` }, guess: null })
    expect(filledRow(row('a'), { tagged: null, line: null, guess: { ...elmChip, why: 'x' } })).toMatchObject({ tagged: null, inMessages: null, guess: { why: 'x' } })
    expect(filledRow(row('a'), { tagged: elmChip, line: null, guess: null }).tagged).toEqual({ ...elmChip, messageId: null })
    // The person's own tag line is theirs: drawn through tagged, never as a line someone else holds.
    const mine = { ...line, mail_user_id: 'u-me' }
    expect(filledRow(row('a'), { tagged: elmChip, line: mine, guess: null }, 'u-me')).toMatchObject({ tagged: { ...elmChip, messageId: 'm-1' }, inMessages: null })
    expect(filledRow(row('a'), { tagged: elmChip, line: { ...line, mail_user_id: 'u-other' }, guess: null }, 'u-me').inMessages).toEqual({ messageId: 'm-1', jobKey: `pipeline:${ELM}` })
  })

  it('wants a guess only on a row not tagged, not folded, and with no line on a job yet', () => {
    expect(wantsGuess(row('a'), { tagKey: null, line: null })).toBe(true)
    expect(wantsGuess(row('a'), { tagKey: null, line: { id: 'm-1', bid_id: null, project_id: null, jobs_ledger_id: null } })).toBe(true)
    expect(wantsGuess(row('a'), { tagKey: `pipeline:${ELM}`, line: null })).toBe(false)
    expect(wantsGuess(row('a', { folded: 'bulk' }), { tagKey: null, line: null })).toBe(false)
    expect(wantsGuess(row('a'), { tagKey: null, line: { id: 'm-1', bid_id: CLUB, project_id: null, jobs_ledger_id: null } })).toBe(false)
  })
})

describe('the thread rule: a conversation already on a job (punch list #263 PR C)', () => {
  const elmChip: MyMailJobChip = { kind: 'pipeline', id: ELM, key: `pipeline:${ELM}`, num: 'JP1077', name: '4 Elm Ct' }
  const clubChip: MyMailJobChip = { kind: 'bid', id: CLUB, key: `bid:${CLUB}`, num: 'BP523', name: 'Cedar Bend clubhouse' }

  it('names the one job a conversation’s held lines are on, and nothing for two different jobs or none', () => {
    expect(
      conversationJobs([
        { threadId: 't-elm', jobKey: null },
        { threadId: 't-elm', jobKey: elmChip.key },
        { threadId: 't-elm', jobKey: elmChip.key },
        { threadId: 't-split', jobKey: elmChip.key },
        { threadId: 't-split', jobKey: clubChip.key },
        { threadId: 't-free', jobKey: null },
      ]),
    ).toEqual({ 't-elm': elmChip.key })
    expect(conversationJobs([])).toEqual({})
  })

  it('guesses that job with the chip and its why, before the subject, the party and the domain; nothing when the chip is not loaded', () => {
    const onJob = { 't-elm': elmChip.key, 't-club': clubChip.key }
    expect(conversationGuess('t-elm', onJob, { [elmChip.key]: elmChip })).toEqual({ ...elmChip, why: 'a mail of this conversation is on JP1077 already' })
    expect(conversationGuess('t-club', onJob, { [elmChip.key]: elmChip })).toBeNull()
    expect(conversationGuess('t-free', onJob, { [elmChip.key]: elmChip })).toBeNull()
    expect(conversationWhy({ num: '', name: 'Cedar Bend clubhouse' })).toBe('a mail of this conversation is on Cedar Bend clubhouse already')
    expect(plainWordsFailures(`${conversationWhy(elmChip)}.`)).toEqual([])
  })
})

describe('the Sent side with no press (punch list #263 PR B)', () => {
  const harbor: MyMailJobChip = { kind: 'pipeline', id: HARBOR, key: `pipeline:${HARBOR}`, num: 'JP1081', name: '19 Harbor Ln' }
  const mill: MyMailJobChip = { kind: 'pipeline', id: MILL, key: `pipeline:${MILL}`, num: 'JP1090', name: '7 Mill Rd' }
  const dale = { name: 'Dale Okafor', address: 'dale@ridgeway.example' }

  it('searches the person’s Sent since the cursor, by the second, never a label they leave out, and names no label of the app’s', () => {
    expect(sentFollowQuery('2026-11-01T00:00:00.000Z', ['Personal', ' personal ', 'Say "hi"'])).toBe(
      'in:sent after:1793491200 -in:drafts -in:spam -in:trash -in:chats -label:"Personal" -label:"Say hi"',
    )
    expect(sentFollowQuery('not a time')).toBe('in:sent after:0 -in:drafts -in:spam -in:trash -in:chats')
    expect(sentSince({ at: '2026-11-01T00:00:00.000Z' }, '2026-11-01T00:00:00.000Z')).toBe(true)
    expect(sentSince({ at: '2026-10-31T23:59:59.000Z' }, '2026-11-01T00:00:00.000Z')).toBe(false)
    expect(sentSince({ at: null }, '2026-11-01T00:00:00.000Z')).toBe(true)
  })

  it('places by the party’s one open job or their domain’s one customer, never by the subject', () => {
    const facts: MyMailGuessFacts = {
      subjectJobs: [{ key: harbor.key, labels: ['1081'], name: '19 Harbor Ln', mine: true }],
      partyJobs: [{ chip: harbor, star: false, open: true }],
      domainJobs: [{ chip: mill, customer: 'Ridgeway Builders' }],
      taggedJob: null,
    }
    expect(sentPlacement(dale, facts)).toEqual({ ...harbor, why: 'Dale Okafor is on this job' })
    expect(sentPlacement(dale, { ...facts, partyJobs: [] })).toEqual({ ...mill, why: 'ridgeway.example is Ridgeway Builders' })
    expect(sentPlacement(dale, { ...facts, partyJobs: [{ chip: harbor, star: false, open: true }, { chip: mill, star: false, open: true }], domainJobs: [] })).toBeNull()
    const starred = { chip: harbor, star: true, open: true }
    const other = { chip: mill, star: false, open: true }
    // Neither a star nor a unique domain match can resolve two open jobs.
    for (const partyJobs of [[starred, other], [other, starred], [{ ...starred, star: false }, other]]) {
      expect(sentPlacement(dale, { ...facts, partyJobs })).toBeNull()
    }
    expect(sentPlacement(dale, { ...facts, partyJobs: [{ ...starred, open: false }, other] })?.key).toBe(mill.key)
    expect(sentPlacement(dale, { ...facts, partyJobs: [{ ...starred, open: false }], domainJobs: [] })).toBeNull()
    // The subject's job alone never places a sent mail.
    expect(sentPlacement(dale, { ...facts, partyJobs: [], domainJobs: [] })).toBeNull()
  })

  it('writes the grey line’s words and the line’s small print in plain words', () => {
    const words = placedByAppWords({ name: 'Wendi Cole', email: 'wendi@clickplumbing.example' }, { name: 'Rusty Vale', address: 'rusty@harborgc.example' }, { num: 'BP523', name: 'Harbor Club' }, 'Rusty Vale is on this job')
    expect(words).toBe("The app put Wendi Cole's mail to Rusty Vale on BP523, since Rusty Vale is on this job. Later mail in it lands here by itself.")
    expect(plainWordsFailures(words)).toEqual([])
    expect(placedByAppWords({ name: '', email: 'wendi@clickplumbing.example' }, { name: '', address: 'rusty@harborgc.example' }, { num: '', name: 'Harbor Club' }, 'harborgc.example is Harbor GC')).toBe(
      "The app put wendi@clickplumbing.example's mail to rusty@harborgc.example on Harbor Club, since harborgc.example is Harbor GC. Later mail in it lands here by itself.",
    )
    expect(placedLineWords('Wendi Cole')).toBe("from Wendi Cole's mail · put here by the app")
    expect(placedLineWords('')).toBe('from their mail · put here by the app')
    for (const w of [PLACED_LINE_WORDS.untagAsk, PLACED_LINE_WORDS.untagged, PLACED_LINE_WORDS.notUntagged]) expect(plainWordsFailures(w), w).toEqual([])
  })
})

describe('what a tag writes', () => {
  const marisolAt = { name: 'Marisol Vega', address: 'marisol@clickplumbing.example' }
  const daleAt = { name: 'Dale Okafor', address: 'dale@ridgeway.example' }
  const spec: EmailFile = { partId: '1', name: 'elm ct / spec sheet.pdf', mime: 'application/pdf', size: 212_000, attachmentId: 'att-spec', data: null, inline: false }
  const mail = (gmailId: string, over: Partial<EmailIn> = {}): EmailIn => ({
    gmailId,
    threadId: 't-elm',
    labels: ['INBOX'],
    at: '2026-11-01T15:12:00.000Z',
    from: daleAt,
    to: [marisolAt],
    cc: [],
    subject: 'Re: 4 Elm Ct water heater',
    text: 'Owner wants the 50-gal.',
    links: [],
    files: [],
    headers: { 'message-id': `<${gmailId}@mail.example>` },
    html: null,
    ...over,
  })
  const elm: MyMailJobChip = { kind: 'pipeline', id: ELM, key: `pipeline:${ELM}`, num: 'JP1077', name: '4 Elm Ct' }

  it('reads the held lines by Message-ID, the person’s own as theirs, the first line of an id standing', () => {
    expect(
      knownLines(
        [
          { id: 'm-box', rfc_message_id: '<a@x>', bid_id: null, project_id: null, jobs_ledger_id: null, mailbox: 'bids', mail_user_id: null },
          { id: 'm-mine', rfc_message_id: ' <b@x> ', bid_id: null, project_id: null, jobs_ledger_id: ELM, mailbox: 'mine', mail_user_id: MARISOL },
          { id: 'm-rosa', rfc_message_id: '<c@x>', bid_id: CLUB, project_id: null, jobs_ledger_id: null, mailbox: 'mine', mail_user_id: 'u-rosa' },
          { id: 'm-twice', rfc_message_id: '<a@x>', bid_id: null, project_id: null, jobs_ledger_id: null },
          { id: 'm-none', rfc_message_id: null, bid_id: null, project_id: null, jobs_ledger_id: null },
        ],
        MARISOL,
      ),
    ).toEqual({
      '<a@x>': { messageId: 'm-box', jobKey: null, mine: false },
      '<b@x>': { messageId: 'm-mine', jobKey: `pipeline:${ELM}`, mine: true },
      '<c@x>': { messageId: 'm-rosa', jobKey: `bid:${CLUB}`, mine: false },
    })
  })

  it('marks a box’s line as the tag’s own tie only while the row records it, on the tag’s job, as the tag stamped it', () => {
    const record = { tied: ['m-box', 'm-moved', 'm-retied'], jobKey: `pipeline:${ELM}`, taggedBy: MARISOL }
    const held = (id: string, over: Partial<Parameters<typeof knownLines>[0][number]> = {}) => ({ id, rfc_message_id: `<${id}@x>`, bid_id: null, project_id: null, jobs_ledger_id: ELM, mailbox: 'bids', mail_user_id: null, tied_by: MARISOL, ...over })
    expect(
      knownLines(
        [held('m-box'), held('m-moved', { jobs_ledger_id: null, bid_id: CLUB }), held('m-retied', { tied_by: 'u-rosa' }), held('m-by-hand'), held('m-mine', { mailbox: 'mine', mail_user_id: MARISOL })],
        MARISOL,
        record,
      ),
    ).toEqual({
      '<m-box@x>': { messageId: 'm-box', jobKey: `pipeline:${ELM}`, mine: false, tagTie: true },
      '<m-moved@x>': { messageId: 'm-moved', jobKey: `bid:${CLUB}`, mine: false },
      '<m-retied@x>': { messageId: 'm-retied', jobKey: `pipeline:${ELM}`, mine: false },
      '<m-by-hand@x>': { messageId: 'm-by-hand', jobKey: `pipeline:${ELM}`, mine: false },
      '<m-mine@x>': { messageId: 'm-mine', jobKey: `pipeline:${ELM}`, mine: true },
    })
  })

  it('finds the person’s own line for a mail with no Message-ID by its Gmail id, in their box alone', () => {
    expect(
      knownOwnLines(
        [
          { id: 'm-mine', gmail_id: 'g-bare', bid_id: null, project_id: null, jobs_ledger_id: ELM, mail_user_id: MARISOL },
          { id: 'm-rosa', gmail_id: 'g-rosa', bid_id: null, project_id: null, jobs_ledger_id: ELM, mail_user_id: 'u-rosa' },
          { id: 'm-twice', gmail_id: 'g-bare', bid_id: CLUB, project_id: null, jobs_ledger_id: null, mail_user_id: MARISOL },
          { id: 'm-none', gmail_id: null, bid_id: null, project_id: null, jobs_ledger_id: null, mail_user_id: MARISOL },
        ],
        MARISOL,
      ),
    ).toEqual({ 'g-bare': { messageId: 'm-mine', jobKey: `pipeline:${ELM}`, mine: true } })
  })

  it('reads the team’s addresses as the bids@ reader does', () => {
    expect(myMailTeam([{ id: MARISOL, name: ' Marisol Vega ', email: 'Marisol@ClickPlumbing.example' }, { id: 'u-x', name: null, email: 'x@clickplumbing.example' }, { id: 'u-none', name: 'No Mail', email: null }])).toEqual({
      'marisol@clickplumbing.example': { userId: MARISOL, name: 'Marisol Vega' },
      'x@clickplumbing.example': { userId: 'u-x', name: 'x@clickplumbing.example' },
    })
  })

  it('writes a tagged line as the bids@ reader writes one, column for column, with the box mine and the person', () => {
    const plan = planTag({ threadId: 't-elm', messages: [mail('g-dale-1'), mail('g-marisol-1', { labels: ['SENT'], from: marisolAt, to: [daleAt] })] }, { userId: MARISOL, address: marisolAt.address, name: 'Marisol Vega' }, elm, { byMessageId: {} })
    const [inStep, outStep] = plan.steps as Extract<MyMailTagStep, { kind: 'write' }>[]
    expect(myMailLineRow(inStep!, plan, { contactId: 'c-dale', channelId: 'ch-dale' }, { kind: 'invitation' })).toEqual({
      invitation: { kind: 'invitation' },
      contact_id: 'c-dale',
      channel_id: 'ch-dale',
      direction: 'in',
      who_user_id: null,
      who_text: "Dale Okafor <dale@ridgeway.example> to Marisol Vega's mail",
      at: '2026-11-01T15:12:00.000Z',
      subject: 'Re: 4 Elm Ct water heater',
      body: 'Owner wants the 50-gal.',
      gmail_thread_id: 't-elm',
      mailbox: 'mine',
      rfc_message_id: '<g-dale-1@mail.example>',
      mail_user_id: MARISOL,
      bid_id: null,
      project_id: null,
      jobs_ledger_id: ELM,
    })
    expect(myMailLineRow(outStep!, plan, { contactId: 'c-dale', channelId: null })).toMatchObject({ invitation: null, direction: 'out', who_user_id: MARISOL, channel_id: null })
  })

  it('copies a file under the person and the mail, keeps the raw mail by the line, and writes each file’s row as the reader does', () => {
    expect(myMailFilePath(MARISOL, 'g-dale-1', '1', 0, spec.name)).toBe('mine/u-marisol/g-dale-1/1-elm ct _ spec sheet.pdf')
    expect(myMailFilePath(MARISOL, 'g-dale-1', '', 3, '')).toBe('mine/u-marisol/g-dale-1/3-file')
    expect(safeFileName('a'.repeat(200)).length).toBe(120)
    expect(myMailEmlPath('m-1')).toBe('mine/m-1.eml')
    expect(MY_MAIL_EML_MIME).toBe('message/rfc822')
    const [copy, big, link] = emailFileRows(
      { files: [{ ...spec, name: 'COI 2026.pdf' }, { ...spec, partId: '2', name: 'plans.zip', mime: 'application/zip', size: KEEP_FILE_BYTES + 1 }], links: ['https://www.dropbox.com/scl/fi/abc/elm-plans.pdf?dl=0'] },
      'trade',
    )
    expect(myMailFileRow(copy!, { path: 'mine/u-marisol/g/1-COI 2026.pdf' })).toEqual({ kind: 'file', name: 'COI 2026.pdf', mime: 'application/pdf', size_bytes: 212_000, gmail_attachment_id: 'att-spec', paper: 'coi', bucket_path: 'mine/u-marisol/g/1-COI 2026.pdf' })
    expect(myMailFileRow(copy!, { left: 'not_copied' })).toMatchObject({ left_in_gmail: 'not_copied' })
    expect(myMailFileRow(copy!)).toMatchObject({ left_in_gmail: 'not_copied' })
    expect(myMailFileRow(big!)).toMatchObject({ kind: 'file', name: 'plans.zip', left_in_gmail: 'too_big' })
    expect(myMailFileRow(link!)).toEqual({ kind: 'link', name: 'elm-plans.pdf', url: 'https://www.dropbox.com/scl/fi/abc/elm-plans.pdf?dl=0', host: 'dropbox' })
  })
})

describe('the owner is told that someone else saved their mail (v2.7068)', () => {
  const row = (by: string | null, job: string, over: Record<string, unknown> = {}) => ({ tagged_by: by, bid_id: null, project_id: null, jobs_ledger_id: job, person_id: null, ...over })
  const names = { 'u-dev': 'Nadia Reyes', 'u-dev-2': 'Omar Diaz' }
  const elm = { key: `pipeline:${ELM}`, words: 'JP1077 4 Elm Ct' }

  it('stands on one kind, shown in the app only, with a batch of half an hour', () => {
    expect([MAIL_SAVED_TEMPLATE, MAIL_SAVED_CHANNEL, MAIL_SAVED_BATCH_MINUTES]).toEqual(['mail_saved_for_you', 'app', 30])
    expect(mailSavedBatchSince('2026-11-12T21:30:00.000Z')).toBe('2026-11-12T21:00:00.000Z')
  })

  it('counts only what someone else saved onto a job: never the owner’s own tag, and never an HR file’s row', () => {
    const facts = mailSavedFacts(
      [row('u-dev', ELM), row('u-dev', ELM), row('u-dev', HARBOR), row(MARISOL, MILL), row(null, MILL), row('u-dev', ELM, { jobs_ledger_id: null, person_id: 'p-1' }), row('u-dev', ELM, { jobs_ledger_id: null })],
      MARISOL,
      names,
      elm,
    )
    expect(facts).toEqual({ savers: ['Nadia Reyes'], conversations: 3, jobs: 2, job: null })
    expect(mailSavedFacts([], MARISOL, names, elm)).toEqual({ savers: [], conversations: 0, jobs: 0, job: null })
  })

  it('says one save by its job, and a batch as one line with its counts', () => {
    const one = mailSavedFacts([row('u-dev', ELM)], MARISOL, names, elm)
    expect(mailSavedTitle(one)).toBe('Nadia Reyes saved a conversation from your mail to JP1077 4 Elm Ct.')
    expect(mailSavedTitle(mailSavedFacts([row('u-dev', ELM), row('u-dev', ELM), row('u-dev', ELM)], MARISOL, names, elm))).toBe('Nadia Reyes saved 3 conversations from your mail to JP1077 4 Elm Ct.')
    // Seventeen saves onto seven jobs in two minutes read as one line.
    const jobs = [ELM, HARBOR, CLUB, CLINIC, MILL, '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a06', '0f6c1a3e-2b4d-4e8f-9a1b-1c2d3e4f5a07']
    const batch = mailSavedFacts(Array.from({ length: 17 }, (_, i) => row('u-dev', jobs[i % 7]!)), MARISOL, names, elm)
    expect(mailSavedTitle(batch)).toBe('Nadia Reyes saved 17 conversations from your mail to 7 jobs.')
    // Two people, a job that is not the one in hand, and nobody named.
    expect(mailSavedTitle(mailSavedFacts([row('u-dev', ELM), row('u-dev-2', ELM)], MARISOL, names, elm))).toBe('Nadia Reyes and Omar Diaz saved 2 conversations from your mail to JP1077 4 Elm Ct.')
    expect(mailSavedTitle(mailSavedFacts([row('u-dev', HARBOR)], MARISOL, names, elm))).toBe('Nadia Reyes saved a conversation from your mail to a job.')
    expect(mailSavedTitle(mailSavedFacts([row('u-gone', ELM)], MARISOL, names, elm))).toBe('A developer saved a conversation from your mail to JP1077 4 Elm Ct.')
    for (const words of [mailSavedTitle(batch), mailSavedTitle(one), MAIL_SAVED_BODY]) expect(plainWordsFailures(words), words).toEqual([])
  })
})

describe('the old Gmail label’s one-time clean-up (v2.7035)', () => {
  const NOW = '2026-11-12T20:00:00.000Z'
  const start = readLabelCleanup(null)

  it('reads its record, and anything unreadable as a clean start', () => {
    expect(start).toEqual({ boxes: {}, finished_at: null })
    expect(readLabelCleanup('not json')).toEqual(start)
    expect(readLabelCleanup(JSON.stringify({ boxes: { a: { at: NOW, outcome: 'deleted', tries: 1 }, b: { at: NOW, outcome: 'bogus', tries: 1 }, c: { outcome: 'none' } }, finished_at: NOW }))).toEqual({
      boxes: { a: { at: NOW, outcome: 'deleted', tries: 1 } },
      finished_at: NOW,
    })
  })

  it('finds the label by its exact name, and no other', () => {
    expect(oldLabelId([{ id: 'INBOX', name: 'INBOX' }, { id: 'Label_9', name: 'Tagged in ClickTooling' }])).toBe('Label_9')
    expect(oldLabelId([{ id: 'Label_3', name: 'tagged in clicktooling' }, { id: 'Label_4', name: 'In ClickTooling' }])).toBeNull()
    expect(oldLabelId(undefined)).toBeNull()
  })

  it('covers the addresses on the Workspace’s own domain, and every address when the domain is not known', () => {
    expect(onWorkspace(' Marisol@ClickPlumbing.example ', 'clickplumbing.example')).toBe(true)
    expect(onWorkspace('robert@douglasmining.example', 'clickplumbing.example')).toBe(false)
    expect(onWorkspace('marisol@notclickplumbing.example', 'clickplumbing.example')).toBe(false)
    expect(onWorkspace('robert@douglasmining.example', null)).toBe(true)
    expect(onWorkspace('', 'clickplumbing.example')).toBe(false)
    expect(onWorkspace(null, null)).toBe(false)
  })

  it('settles a box on an answer, counts the tries of one Google will not open, and leaves it after the last', () => {
    let state = labelCleanupMarked(start, 'a', { outcome: 'deleted' }, NOW)
    state = labelCleanupMarked(state, 'b', { outcome: 'none' }, NOW)
    state = labelCleanupMarked(state, 'c', { outcome: 'failed', reason: 'Google refused dana@example-plumbing.test:\n no such user' }, NOW)
    expect(state.boxes).toEqual({ a: { at: NOW, outcome: 'deleted', tries: 1 }, b: { at: NOW, outcome: 'none', tries: 1 }, c: { at: NOW, outcome: 'failed', tries: 1, reason: 'Google refused (an address) no such user' } })
    // Still due: the one never asked, first, then the one that failed. The settled two are never asked again.
    expect(labelCleanupDue(state, ['a', 'b', 'c', 'd', 'd'])).toEqual(['d', 'c'])
    expect(labelCleanupCounts(state, ['a', 'b', 'c', 'd'])).toEqual({ mailboxes: 4, checked: 3, deleted: 1, none: 1, failed: 1, left: 2 })
    for (let i = 1; i < LABEL_CLEANUP_TRIES; i++) state = labelCleanupMarked(state, 'c', { outcome: 'failed', reason: 'still refused' }, NOW)
    expect(state.boxes.c).toMatchObject({ outcome: 'failed', tries: LABEL_CLEANUP_TRIES })
    expect(labelCleanupDue(state, ['a', 'b', 'c'])).toEqual([])
    expect(labelCleanupCounts(state, ['a', 'b', 'c'])).toEqual({ mailboxes: 3, checked: 3, deleted: 1, none: 1, failed: 1, left: 0 })
    // A box that failed and then opened is settled by its answer.
    expect(labelCleanupMarked(labelCleanupMarked(start, 'e', { outcome: 'failed', reason: 'x' }, NOW), 'e', { outcome: 'deleted' }, NOW).boxes.e).toEqual({ at: NOW, outcome: 'deleted', tries: 2 })
  })

  it('takes a run’s worth at a time, and keeps a reason to one short line with no address', () => {
    const ids = Array.from({ length: LABEL_CLEANUP_PER_RUN + 4 }, (_, i) => `u-${i}`)
    expect(labelCleanupDue(start, ids)).toEqual(ids.slice(0, LABEL_CLEANUP_PER_RUN))
    const reason = labelCleanupReason(`Delegation denied for <olive@clickplumbing.example> ${'x'.repeat(400)}`)
    expect(reason.startsWith('Delegation denied for <(an address)> ')).toBe(true)
    expect(reason).toHaveLength(160)
  })
})

describe('the seat’s untag: only a tag the seat made, and nothing left that shows who was written to', () => {
  const BOX = 'marisol@clickplumbing.example'
  const call = (over: Record<string, unknown> = {}, at = '2026-11-09T21:05:00.000Z', dev: string | null = 'u-dev') => ({
    user_id: dev,
    created_at: at,
    args: { tag: { account: BOX, thread_id: 't-elm', job: { jobs_ledger_id: ELM }, ...over }, plan_hash: 'abc' },
  })
  const onElm = { bid_id: null, project_id: null, jobs_ledger_id: ELM, placed_by_app: false }

  it('reads the seat’s tags of one conversation off its call log, newest first, by box and thread alone', () => {
    const tags = seatTagsOf(
      [
        call(),
        call({ job: { bid_id: CLUB.toUpperCase() } }, '2026-11-10T09:00:00.000Z', 'u-dev-2'),
        // Another conversation, another box, a tag onto an HR file, a job that is no uuid, and a call with no tag at all.
        call({ thread_id: 't-other' }),
        call({ account: 'rosa@clickplumbing.example' }),
        call({ job: undefined, person: { person_id: '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d' } }),
        call({ job: { jobs_ledger_id: 'not-a-uuid' } }),
        { user_id: 'u-dev', created_at: null, args: null },
      ],
      ` ${BOX.toUpperCase()} `,
      't-elm',
    )
    expect(tags).toEqual([
      { jobKey: `bid:${CLUB}`, devId: 'u-dev-2', at: '2026-11-10T09:00:00.000Z' },
      { jobKey: `pipeline:${ELM}`, devId: 'u-dev', at: '2026-11-09T21:05:00.000Z' },
    ])
    expect(seatTagsOf([call()], '', 't-elm')).toEqual([])
  })

  it('lets the seat untag only a conversation its own tag put on the job it is on now', () => {
    const tags = seatTagsOf([call()], BOX, 't-elm')
    expect(seatMayUntag(onElm, tags)).toEqual({ ok: true, devId: 'u-dev' })
    // No row, a person's own tag (nothing in the log), one the person moved to another job since, and one the app placed.
    expect(seatMayUntag(null, tags)).toEqual({ ok: false, words: SEAT_UNTAG_WORDS.notTagged })
    expect(seatMayUntag(onElm, [])).toEqual({ ok: false, words: SEAT_UNTAG_WORDS.notTheSeats })
    expect(seatMayUntag({ ...onElm, jobs_ledger_id: HARBOR }, tags)).toEqual({ ok: false, words: SEAT_UNTAG_WORDS.notTheSeats })
    expect(seatMayUntag({ ...onElm, placed_by_app: true }, tags)).toEqual({ ok: false, words: SEAT_UNTAG_WORDS.placedByApp })
    for (const w of Object.values(SEAT_UNTAG_WORDS)) expect(plainWordsFailures(w), w).toEqual([])
  })

  it('reads a row tagged before the dev was stamped as the dev’s, so the lines the seat tied come off', () => {
    const old = { tied: ['m-seat'], jobKey: `pipeline:${ELM}`, taggedBy: MARISOL }
    const line = { id: 'm-seat', bid_id: null, project_id: null, jobs_ledger_id: ELM, mail_user_id: null, tied_by: 'u-dev' }
    expect(isTagTie(line, old, MARISOL)).toBe(false)
    expect(seatTagRecord(old, MARISOL, 'u-dev')).toEqual({ ...old, taggedBy: 'u-dev' })
    expect(isTagTie(line, seatTagRecord(old, MARISOL, 'u-dev'), MARISOL)).toBe(true)
    // A row that already names someone else keeps them, and so does one with no dev on record.
    expect(seatTagRecord({ ...old, taggedBy: 'u-dev-2' }, MARISOL, 'u-dev')).toEqual({ ...old, taggedBy: 'u-dev-2' })
    expect(seatTagRecord(old, MARISOL, null)).toBe(old)
    expect(seatTagRecord(null, MARISOL, 'u-dev')).toBeNull()
  })

  const TAGGED = '2026-11-09T21:05:00.000Z'
  const tie = (id: string, contact: string, over: Record<string, unknown> = {}) => ({ id, contact_id: contact, bid_id: null, project_id: null, jobs_ledger_id: ELM, is_default: false, created_at: '2026-11-09T21:05:02.000Z', ...over })

  it('clears the ties and the unknown contacts the tag made once they keep no line, and counts what it leaves', () => {
    const sweep = planUntagSweep({
      jobKey: `pipeline:${ELM}`,
      taggedAt: TAGGED,
      contacts: [
        { id: 'c-new', kind: 'unknown', created_at: '2026-11-09T21:05:01.000Z' },
        { id: 'c-dale', kind: 'customer', created_at: '2026-03-01T00:00:00.000Z' },
        { id: 'c-old-unknown', kind: 'unknown', created_at: '2026-10-01T00:00:00.000Z' },
        { id: 'c-named-since', kind: 'trade', created_at: '2026-11-09T21:05:01.000Z' },
        { id: 'c-busy', kind: 'unknown', created_at: '2026-11-09T21:05:01.000Z' },
      ],
      ties: [
        tie('j-new', 'c-new'),
        tie('j-dale', 'c-dale'),
        // Made before the tag, and the person's star: both stay, though the person keeps no line on the job.
        tie('j-old', 'c-old-unknown', { created_at: '2026-10-01T00:00:00.000Z' }),
        tie('j-star', 'c-named-since', { is_default: true }),
        // Another job's tie is never the tag's to take, and a person who keeps a line on the job keeps the tie.
        tie('j-harbor', 'c-dale', { jobs_ledger_id: HARBOR, is_default: true, created_at: '2026-03-01T00:00:00.000Z' }),
        tie('j-busy', 'c-busy'),
      ],
      onJob: { 'c-busy': 1 },
      lines: { 'c-dale': 40, 'c-busy': 1 },
    })
    expect(sweep).toEqual({ ties: ['j-dale', 'j-new'], tiesLeft: 2, contacts: ['c-new'], contactsLeftEmpty: 2 })
  })

  it('takes the clock’s slack before the tag and no further, and takes nothing when the tag has no time', () => {
    const one = (taggedAt: string | null, made: string) =>
      planUntagSweep({ jobKey: `pipeline:${ELM}`, taggedAt, contacts: [{ id: 'c-new', kind: 'unknown', created_at: made }], ties: [tie('j-new', 'c-new', { created_at: made })], onJob: {}, lines: {} })
    expect(one(TAGGED, '2026-11-09T21:04:30.000Z')).toEqual({ ties: ['j-new'], tiesLeft: 0, contacts: ['c-new'], contactsLeftEmpty: 0 })
    expect(one(TAGGED, '2026-11-09T21:03:59.000Z')).toEqual({ ties: [], tiesLeft: 1, contacts: [], contactsLeftEmpty: 1 })
    expect(one(null, '2026-11-09T21:05:01.000Z')).toEqual({ ties: [], tiesLeft: 1, contacts: [], contactsLeftEmpty: 1 })
    // A contact whose only tie on another job stays is never taken.
    expect(
      planUntagSweep({ jobKey: `pipeline:${ELM}`, taggedAt: TAGGED, contacts: [{ id: 'c-new', kind: 'unknown', created_at: TAGGED }], ties: [tie('j-harbor', 'c-new', { jobs_ledger_id: HARBOR })], onJob: {}, lines: {} }),
    ).toEqual({ ties: [], tiesLeft: 0, contacts: [], contactsLeftEmpty: 1 })
  })

  it('reads the plan back in one order, each held line with the first thing that holds it', () => {
    const kept = { promised: ['m-2'], highlighted: ['m-2', 'm-3'], owed: ['m-4'] }
    expect(['m-2', 'm-3', 'm-4', 'm-1'].map((id) => untagHeldWhy(id, kept))).toEqual(['promise', 'highlight', 'owed', null])
    const sweep = { ties: ['j-new'], tiesLeft: 0, contacts: ['c-new'], contactsLeftEmpty: 1 }
    expect(
      untagPlanPreview({ threadId: 't-elm', account: BOX, jobKey: `pipeline:${ELM}`, taggedAt: TAGGED, plan: { remove: ['m-9', 'm-1'], keep: ['m-4', 'm-2'], untie: ['m-box-2', 'm-box-1'] }, kept, files: 3, keptForMatter: 1, greyLine: true, sweep }),
    ).toEqual({
      ok: true,
      plan: true,
      threadId: 't-elm',
      account: BOX,
      jobKey: `pipeline:${ELM}`,
      taggedAt: TAGGED,
      remove: ['m-1', 'm-9'],
      held: [
        { id: 'm-2', why: 'promise' },
        { id: 'm-4', why: 'owed' },
      ],
      untie: ['m-box-1', 'm-box-2'],
      files: 3,
      keptForMatter: 1,
      greyLine: true,
      sweep,
    })
  })

  it('takes the seat’s `as` and `plan` on an untag, and nothing else in them', () => {
    expect(parseMyMailRequest({ action: 'untag', threadId: '18c2f0a9b3d4e5f6', as: ` ${BOX.toUpperCase()} `, plan: true })).toEqual({ action: 'untag', threadId: '18c2f0a9b3d4e5f6', plan: true, as: BOX })
    expect(parseMyMailRequest({ action: 'untag', threadId: '18c2f0a9b3d4e5f6', as: BOX, plan: false })).toEqual({ action: 'untag', threadId: '18c2f0a9b3d4e5f6', as: BOX })
    expect(parseMyMailRequest({ action: 'untag', threadId: '18c2f0a9b3d4e5f6', plan: 'yes' })).toBeNull()
    expect(parseMyMailRequest({ action: 'untag', threadId: '18c2f0a9b3d4e5f6', as: 'nobody' })).toBeNull()
  })
})

describe('planUntag: what an untag removes', () => {
  const boxLine = (id: string, over: Partial<MyMailLine> = {}): MyMailLine => ({ id, bid_id: null, project_id: null, jobs_ledger_id: ELM, mail_user_id: null, tied_by: MARISOL, ...over })

  it('removes the person’s own lines, and unties a box’s line only when the row records it as the tag’s own tie', () => {
    const record = { tied: ['m-box-tied', 'm-box-office', 'm-box-elsewhere', 'm-box-untied', 'm-gone'], jobKey: `pipeline:${ELM}`, taggedBy: MARISOL }
    const plan = planUntag({
      userId: MARISOL,
      record,
      own: [{ id: 'm-mine-1' }, { id: 'm-mine-2' }, { id: 'm-mine-1' }],
      tied: [
        boxLine('m-box-tied'),
        // Recorded, but tied again since by Rosa, moved to the clubhouse bid, or untied: each is someone's own placing.
        boxLine('m-box-office', { tied_by: 'u-rosa' }),
        boxLine('m-box-elsewhere', { jobs_ledger_id: null, bid_id: CLUB }),
        boxLine('m-box-untied', { jobs_ledger_id: null }),
      ],
    })
    expect(plan).toEqual({ remove: ['m-mine-1', 'm-mine-2'], keep: [], untie: ['m-box-tied'] })
  })

  it('never unties a line the person tied by hand before the tag, which the row does not record', () => {
    // Marisol tied the box's line to 4 Elm Ct on the thread herself, then tagged the conversation onto the same job.
    const byHand = boxLine('m-box-by-hand')
    expect(planUntag({ userId: MARISOL, record: { tied: [], jobKey: `pipeline:${ELM}`, taggedBy: MARISOL }, own: [], tied: [byHand] }).untie).toEqual([])
    expect(isTagTie(byHand, { tied: [], jobKey: `pipeline:${ELM}`, taggedBy: MARISOL }, MARISOL)).toBe(false)
    expect(isTagTie(byHand, { tied: ['m-box-by-hand'], jobKey: `pipeline:${ELM}`, taggedBy: MARISOL }, MARISOL)).toBe(true)
  })

  it('unties what the dev seat tied for the person and what the person tied since, and never a line a third person placed', () => {
    // The dev tagged the conversation from Marisol's box through the seat: the row names the dev, the box stays hers.
    const record = { tied: ['m-seat', 'm-hers', 'm-rosa'], jobKey: `pipeline:${ELM}`, taggedBy: 'u-dev' }
    const lines = [boxLine('m-seat', { tied_by: 'u-dev' }), boxLine('m-hers'), boxLine('m-rosa', { tied_by: 'u-rosa' })]
    expect(lines.map((l) => isTagTie(l, record, MARISOL))).toEqual([true, true, false])
    expect(planUntag({ userId: MARISOL, record, own: [], tied: lines }).untie).toEqual(['m-seat', 'm-hers'])
    // A row whose tagger is gone falls back on the box's person alone.
    expect(isTagTie(boxLine('m-seat', { tied_by: 'u-dev' }), { ...record, taggedBy: null }, MARISOL)).toBe(false)
    expect(isTagTie(boxLine('m-hers'), { ...record, taggedBy: null }, MARISOL)).toBe(true)
  })

  it('keeps a line the office keeps something on, a promise or a highlight, and removes the rest', () => {
    const plan = planUntag({ userId: MARISOL, record: null, own: [{ id: 'm-mine-1' }, { id: 'm-promised' }, { id: 'm-highlighted' }], kept: ['m-promised', 'm-highlighted', 'm-not-mine'] })
    expect(plan).toEqual({ remove: ['m-mine-1'], keep: ['m-promised', 'm-highlighted'], untie: [] })
  })

  it('unties nothing when no tag row is left to say which job it tied', () => {
    expect(planUntag({ userId: MARISOL, record: null, own: [{ id: 'm-1' }], tied: [boxLine('m-box')] })).toEqual({ remove: ['m-1'], keep: [], untie: [] })
    expect(planUntag({ userId: MARISOL, record: { tied: ['m-box'], jobKey: null, taggedBy: MARISOL }, own: [], tied: [boxLine('m-box')] }).untie).toEqual([])
  })

  it('reads the row’s record of its ties, and adds more once each', () => {
    expect(myMailTagRecord({ tied_line_ids: ['m-1', 'm-1', '', 'm-2'], bid_id: null, project_id: null, jobs_ledger_id: ELM, tagged_by: MARISOL })).toEqual({ tied: ['m-1', 'm-2'], jobKey: `pipeline:${ELM}`, taggedBy: MARISOL })
    // A row read before the column was pushed records none.
    expect(myMailTagRecord({ bid_id: CLUB, project_id: null, jobs_ledger_id: null })).toEqual({ tied: [], jobKey: `bid:${CLUB}`, taggedBy: null })
    expect(myMailTagRecord(null)).toBeNull()
    expect(withTies(['m-1', 'm-2'], ['m-2', 'm-3'])).toEqual(['m-1', 'm-2', 'm-3'])
    expect(withTies(null, ['m-1'])).toEqual(['m-1'])
  })

  it('names the copies no line holds, and a duplicate row as Postgres’s unique violation', () => {
    expect(orphanCopies(['mine/u/g/1-a.pdf', 'mine/u/g/2-b.pdf', 'mine/u/g/1-a.pdf'], ['mine/u/g/2-b.pdf', null])).toEqual(['mine/u/g/1-a.pdf'])
    expect(orphanCopies(['mine/u/g/1-a.pdf'], ['mine/u/g/1-a.pdf'])).toEqual([])
    expect(['23505', '23503', null].map(isDuplicateKey)).toEqual([true, false, false])
  })

  it('keys an address as the database keys it', () => {
    expect(myMailAddressKey(' Dale@Ridgeway.Example ')).toBe('dale@ridgeway.example')
    expect(myMailAddressKey('nobody')).toBe('')
    expect(myMailAddressKey(null)).toBe('')
  })
})

describe('the tag’s grey line on the thread', () => {
  it('is the app’s own event in the other party’s thread, keyed by the tag’s row and on its job', () => {
    expect(myMailTagEventKey('tag-1')).toBe('mytag:tag-1')
    expect(
      myMailTagEventRow({ tagRowId: 'tag-1', who: { name: ' Marisol Vega ', email: 'marisol@clickplumbing.example' }, contactId: 'c-dale', jobColumns: { bid_id: null, project_id: null, jobs_ledger_id: ELM } }),
    ).toEqual({
      contact_id: 'c-dale',
      channel: 'event',
      direction: 'team',
      who_text: 'The app',
      body: 'Marisol Vega saved this conversation from their mail. Later mail in it lands here by itself.',
      quo_id: 'mytag:tag-1',
      bid_id: null,
      project_id: null,
      jobs_ledger_id: ELM,
    })
  })

  it('says the mail is old and nobody was asked when every mail the tag wrote was filed (v2.7027, punch list #324)', () => {
    const marisol = { name: 'Marisol Vega', email: 'marisol@clickplumbing.example' }
    const dev = { name: 'Nadia Reyes', email: 'nadia@clickplumbing.example' }
    const own = myMailTagEventWords(marisol, null, true)
    expect(own).toBe('Marisol Vega saved this conversation from their mail. This is old mail, filed for the record. Nothing went on Follow up. Later mail in it lands here by itself.')
    const seat = myMailTagEventWords(marisol, dev, true)
    expect(seat).toBe("Nadia Reyes saved this conversation from Marisol Vega's mail, through the dev seat. This is old mail, filed for the record. Nothing went on Follow up. Later mail in it lands here by itself.")
    for (const words of [own, seat]) expect(plainWordsFailures(words)).toEqual([])
    expect(myMailTagEventRow({ tagRowId: 'r1', who: marisol, contactId: 'c-dale', jobColumns: { bid_id: null, project_id: null, jobs_ledger_id: 'j1' }, filed: true }).body).toBe(own)
    expect(tagAllFiled({ lines: 3, filed: 3 })).toBe(true)
    expect(tagAllFiled({ lines: 3, filed: 2 })).toBe(false)
    expect(tagAllFiled({ lines: 0, filed: 0 })).toBe(false)
  })

  it('names the dev and the dev seat when the tag came through the seat, never the person as the one who tagged', () => {
    const marisol = { name: 'Marisol Vega', email: 'marisol@clickplumbing.example' }
    const dev = { name: ' Nadia Reyes ', email: 'nadia@clickplumbing.example' }
    const words = myMailTagEventWords(marisol, dev)
    expect(words).toBe("Nadia Reyes saved this conversation from Marisol Vega's mail, through the dev seat. Later mail in it lands here by itself.")
    expect(plainWordsFailures(words)).toEqual([])
    // No names: the addresses. The dev's own box through the seat: their mail, and still the seat.
    expect(myMailTagEventWords({ name: '', email: marisol.email }, { name: '', email: dev.email })).toBe(
      "nadia@clickplumbing.example saved this conversation from marisol@clickplumbing.example's mail, through the dev seat. Later mail in it lands here by itself.",
    )
    expect(myMailTagEventWords({ name: 'Nadia Reyes', email: 'Nadia@ClickPlumbing.example' }, dev)).toBe('Nadia Reyes saved this conversation from their mail, through the dev seat. Later mail in it lands here by itself.')
    // A person's own press reads as it always has, with no seat or a null one.
    expect(myMailTagEventWords(marisol, null)).toBe(myMailTagEventWords(marisol))
    expect(myMailTagEventWords(marisol)).toBe('Marisol Vega saved this conversation from their mail. Later mail in it lands here by itself.')
    // The row carries the seat's words, and the app's own words still win when it placed the conversation itself.
    const row = { tagRowId: 'tag-1', who: marisol, contactId: 'c-dale', jobColumns: { bid_id: null, project_id: null, jobs_ledger_id: ELM } }
    expect(myMailTagEventRow({ ...row, seat: dev }).body).toBe(words)
    expect(myMailTagEventRow({ ...row, seat: dev, words: 'The app put it here.' }).body).toBe('The app put it here.')
  })

  it('stamps whoever made the tag, and keeps the first tagger on a second tag onto the same job', () => {
    const onElm = { tied: [], jobKey: `pipeline:${ELM}`, taggedBy: MARISOL }
    // A first tag: the person on their own press, the dev through the seat.
    expect(myMailTaggedBy(MARISOL, `pipeline:${ELM}`, { record: null, placedByApp: false })).toBe(MARISOL)
    expect(myMailTaggedBy('u-dev', `pipeline:${ELM}`, { record: null, placedByApp: false })).toBe('u-dev')
    // The same job again, by either: the first tagger stays, as the grey line keeps its words.
    expect(myMailTaggedBy('u-dev', `pipeline:${ELM}`, { record: onElm, placedByApp: false })).toBe(MARISOL)
    expect(myMailTaggedBy(MARISOL, `pipeline:${ELM}`, { record: { ...onElm, taggedBy: 'u-dev' }, placedByApp: false })).toBe('u-dev')
    // Another job, a row the app placed by itself, or a row whose tagger is gone: the new tagger.
    expect(myMailTaggedBy('u-dev', `pipeline:${HARBOR}`, { record: onElm, placedByApp: false })).toBe('u-dev')
    expect(myMailTaggedBy('u-dev', `pipeline:${ELM}`, { record: onElm, placedByApp: true })).toBe('u-dev')
    expect(myMailTaggedBy(MARISOL, `pipeline:${ELM}`, { record: { ...onElm, taggedBy: null }, placedByApp: false })).toBe(MARISOL)
  })

  it('names the address when the person has no name, and says it in plain words', () => {
    expect(myMailTagEventWords({ name: ' ', email: 'marisol@clickplumbing.example' })).toBe(
      'marisol@clickplumbing.example saved this conversation from their mail. Later mail in it lands here by itself.',
    )
    expect(plainWordsFailures(myMailTagEventWords({ name: 'Marisol Vega', email: '' }))).toEqual([])
    expect(plainWordsFailures(MY_MAIL_FOLLOW_GONE)).toEqual([])
  })

  it('reads a column the push has not added yet as not there, and any other failure as a failure', () => {
    expect(['42703', 'PGRST200', 'PGRST204'].map(columnNotPushed)).toEqual([true, true, true])
    expect(['42P01', '23505', null, undefined].map(columnNotPushed)).toEqual([false, false, false, false])
  })
})

describe('the follow: whose conversations, which, and what it does with each mail', () => {
  it('is the cron’s alone: the tab’s parser refuses it', () => {
    expect(isFollowRequest({ action: 'follow' })).toBe(true)
    expect(isFollowRequest({ action: 'list' })).toBe(false)
    expect(isFollowRequest('follow')).toBe(false)
    expect(isFollowRequest(null)).toBe(false)
    expect(parseMyMailRequest({ action: 'follow' })).toBeNull()
  })

  it('reads a conversation whose newest mail or tag is younger than 60 days, however lately it was read, and 100 a run', () => {
    expect([FOLLOW_ROWS_PER_RUN, FOLLOW_WINDOW_DAYS]).toEqual([100, 60])
    expect(followSince(Date.parse('2026-11-01T12:00:00.000Z'))).toBe('2026-09-02T12:00:00.000Z')
    expect(followSince(new Date('2026-11-01T12:00:00.000Z'))).toBe('2026-09-02T12:00:00.000Z')
    expect(followWindow('2026-09-02T12:00:00.000Z')).toBe('last_mail_at.gt.2026-09-02T12:00:00.000Z,tagged_at.gt.2026-09-02T12:00:00.000Z')
    // As PostgREST reads the filter: greatest(last_mail_at, tagged_at) after the window's start.
    const inWindow = orFilter(followWindow('2026-09-02T12:00:00.000Z'))
    // Mail two days ago on a conversation tagged in January: alive, so followed.
    expect(inWindow({ last_mail_at: '2026-10-30T00:00:00.000Z', tagged_at: '2026-01-01T00:00:00.000Z', last_read_at: '2026-11-01T11:55:00.000Z' })).toBe(true)
    // Read five minutes ago, but its newest mail is 61 days old and its tag older: quiet, so not followed.
    expect(inWindow({ last_mail_at: '2026-09-01T12:00:00.000Z', tagged_at: '2026-08-01T00:00:00.000Z', last_read_at: '2026-11-01T11:55:00.000Z' })).toBe(false)
    // Tagged yesterday with its newest mail 90 days old: the tag holds it for the window, so a reply to it lands.
    expect(inWindow({ last_mail_at: '2026-08-03T12:00:00.000Z', tagged_at: '2026-10-31T12:00:00.000Z', last_read_at: null })).toBe(true)
    // The same tag 61 days on with nothing new: closed.
    expect(inWindow({ last_mail_at: '2026-06-03T12:00:00.000Z', tagged_at: '2026-09-01T12:00:00.000Z', last_read_at: '2026-11-01T11:55:00.000Z' })).toBe(false)
    // Tagged before the column was pushed and not read since: its tag alone.
    expect(inWindow({ last_mail_at: null, tagged_at: '2026-10-30T00:00:00.000Z', last_read_at: null })).toBe(true)
    expect(inWindow({ last_mail_at: null, tagged_at: '2026-08-01T00:00:00.000Z', last_read_at: '2026-11-01T11:55:00.000Z' })).toBe(false)
  })

  it('keys the window on the newest mail: drafts, Spam, Trash and chats left out, never earlier than the row’s own', () => {
    const m = (at: string | null, labels: string[] = ['INBOX']) => ({ at, labels })
    const thread = [
      m('2026-10-30T15:00:00.000Z'),
      m('2026-10-31T09:30:00.000Z', ['SENT']),
      m('2026-11-01T09:00:00.000Z', ['DRAFT']),
      m('2026-11-01T10:00:00.000Z', ['SPAM']),
      m('2026-11-01T11:00:00.000Z', ['INBOX', 'TRASH']),
      m('2026-11-01T12:00:00.000Z', ['CHAT']),
      m(null),
    ]
    expect(newestMailAt(thread)).toBe('2026-10-31T09:30:00.000Z')
    // A later mail than the row's moves it on; Postgres's own spelling of the row's time reads the same.
    expect(newestMailAt(thread, '2026-10-01T00:00:00+00:00')).toBe('2026-10-31T09:30:00.000Z')
    // The newest mail deleted from Gmail since: the row's time stands, so the window never moves back.
    expect(newestMailAt(thread, '2026-11-01T08:00:00+00:00')).toBe('2026-11-01T08:00:00.000Z')
    expect(newestMailAt([], '2026-10-01T00:00:00.000Z')).toBe('2026-10-01T00:00:00.000Z')
    // No mail with a time, and nothing kept: none, and the tag stands in with its own time.
    expect(newestMailAt([m(null), m('2026-11-01T09:00:00.000Z', ['DRAFT'])])).toBeNull()
    expect(newestMailAt([m('not a time')])).toBeNull()
  })

  it('reads as each office member whose switch is on: never a sample, a twin, the walk tester, an archived or training account', () => {
    const u = (id: string, over: Partial<MyMailFollowUserRow> = {}): MyMailFollowUserRow => ({
      id,
      name: ` ${id} `,
      email: `${id}@clickplumbing.example`,
      role: 'estimator',
      read_only: false,
      is_sample: false,
      is_digital_twin: false,
      is_walk_tester: false,
      my_mail_on: true,
      archived_at: null,
      ...over,
    })
    expect(
      followPeople([
        u('marisol'),
        u('off', { my_mail_on: false }),
        u('sample', { is_sample: true }),
        u('twin', { is_digital_twin: true }),
        u('tester', { is_walk_tester: true }),
        u('gone', { archived_at: '2026-10-01T00:00:00.000Z' }),
        u('trainee', { read_only: true }),
        u('sub', { role: 'subcontractor' }),
        u('nomail', { email: 'nobody' }),
        u('rosa', { role: 'assistant', email: ' rosa@clickplumbing.example ' }),
      ]),
    ).toEqual([
      { id: 'marisol', name: 'marisol', email: 'marisol@clickplumbing.example' },
      { id: 'rosa', name: 'rosa', email: 'rosa@clickplumbing.example' },
    ])
    expect([...MY_MAIL_OFFICE_ROLES]).toEqual([...GC_OFFICE_TEAM])
  })

  it('reads the tag’s job as planTag takes it, and none from a row that names none', () => {
    expect(tagRowJob({ bid_id: null, project_id: null, jobs_ledger_id: ELM })).toEqual({ kind: 'pipeline', id: ELM, key: `pipeline:${ELM}`, num: '', name: '' })
    expect(tagRowJob({ bid_id: CLUB, project_id: null, jobs_ledger_id: null })).toMatchObject({ kind: 'bid', id: CLUB, key: `bid:${CLUB}` })
    expect(tagRowJob({ bid_id: null, project_id: CLINIC, jobs_ledger_id: null })).toMatchObject({ kind: 'project', id: CLINIC })
    expect(tagRowJob({ bid_id: null, project_id: null, jobs_ledger_id: null })).toBeNull()
  })

  describe('planFollow', () => {
    const marisol = { userId: MARISOL, address: 'marisol@clickplumbing.example', name: 'Marisol Vega' }
    const elm: MyMailJobChip = { kind: 'pipeline', id: ELM, key: `pipeline:${ELM}`, num: '', name: '' }
    const m = (gmailId: string, over: Partial<EmailIn> = {}): EmailIn => ({
      gmailId,
      threadId: 't-elm',
      labels: ['INBOX'],
      at: null,
      from: { name: 'Dale Okafor', address: 'dale@ridgeway.example' },
      to: [{ name: '', address: marisol.address }],
      cc: [],
      subject: 'Re: 4 Elm Ct water heater',
      text: '',
      links: [],
      files: [],
      headers: { 'message-id': `<${gmailId}@x>` },
      html: null,
      ...over,
    })
    const line = (id: string, rfc: string | null, over: Partial<MyMailFollowLine> = {}): MyMailFollowLine => ({
      id,
      gmail_id: null,
      rfc_message_id: rfc,
      bid_id: null,
      project_id: null,
      jobs_ledger_id: null,
      mail_user_id: null,
      tied_by: null,
      ...over,
    })

    it('writes a mail no line holds, ties a box’s line nobody placed, and leaves every placed line where it is', () => {
      const steps = planFollow(
        { threadId: 't-elm', messages: [m('g-new'), m('g-loose'), m('g-mine'), m('g-moved'), m('g-untied'), m('g-elsewhere'), m('g-bare', { headers: {} })] },
        marisol,
        elm,
        {
          lines: [
            line('m-loose', '<g-loose@x>'),
            line('m-mine', '<g-mine@x>', { mail_user_id: MARISOL, jobs_ledger_id: ELM }),
            line('m-moved', '<g-moved@x>', { mail_user_id: MARISOL, jobs_ledger_id: HARBOR, tied_by: 'u-rosa' }),
            line('m-untied', '<g-untied@x>', { tied_by: 'u-rosa' }),
            line('m-elsewhere', '<g-elsewhere@x>', { bid_id: CLUB }),
            line('m-bare', null, { gmail_id: 'g-bare', mail_user_id: MARISOL, jobs_ledger_id: ELM }),
          ],
        },
      )
      expect(steps).toEqual([
        { kind: 'write', gmailId: 'g-new' },
        { kind: 'tie', gmailId: 'g-loose', messageId: 'm-loose' },
        { kind: 'held', gmailId: 'g-mine', messageId: 'm-mine' },
        { kind: 'held', gmailId: 'g-moved', messageId: 'm-moved' },
        { kind: 'held', gmailId: 'g-untied', messageId: 'm-untied' },
        { kind: 'held', gmailId: 'g-elsewhere', messageId: 'm-elsewhere' },
        { kind: 'held', gmailId: 'g-bare', messageId: 'm-bare' },
      ])
    })

    it('leaves out a mail under a label the person leaves out, held by a line or not, as a tag leaves it out', () => {
      const steps = planFollow(
        { threadId: 't-elm', messages: [m('g-new'), m('g-private', { labels: ['INBOX', 'Label_7'] }), m('g-loose-private', { labels: ['Label_7'] })] },
        marisol,
        elm,
        { hidden: ['Label_7'], lines: [line('m-loose', '<g-loose-private@x>')] },
      )
      expect(steps).toEqual([
        { kind: 'write', gmailId: 'g-new' },
        { kind: 'skip', gmailId: 'g-private', why: 'hidden' },
        { kind: 'skip', gmailId: 'g-loose-private', why: 'hidden' },
      ])
    })

    it('leaves out what a tag leaves out, and finds a mail with no Message-ID only in this person’s box', () => {
      const steps = planFollow(
        {
          threadId: 't-elm',
          messages: [
            m('g-draft', { labels: ['DRAFT'] }),
            m('g-trash', { labels: ['TRASH'], headers: { 'message-id': '<g-held@x>' } }),
            m('g-box', { from: { name: 'Bids', address: 'bids@clickplumbing.example' } }),
            m('g-1'),
            m('g-1-again', { headers: { 'message-id': '<g-1@x>' } }),
            m('g-held', { headers: { 'message-id': '<g-held@x>' } }),
            m('g-held-again', { headers: { 'message-id': '<g-held@x>' } }),
            m('g-rosas', { headers: {} }),
          ],
        },
        marisol,
        elm,
        { boxes: ['bids@clickplumbing.example'], lines: [line('m-held', '<g-held@x>'), line('m-rosa', null, { gmail_id: 'g-rosas', mail_user_id: 'u-rosa', jobs_ledger_id: ELM })] },
      )
      expect(steps).toEqual([
        { kind: 'skip', gmailId: 'g-draft', why: 'draft' },
        { kind: 'skip', gmailId: 'g-trash', why: 'spamOrTrash' },
        { kind: 'skip', gmailId: 'g-box', why: 'noParty' },
        { kind: 'write', gmailId: 'g-1' },
        { kind: 'skip', gmailId: 'g-1-again', why: 'twice' },
        { kind: 'tie', gmailId: 'g-held', messageId: 'm-held' },
        { kind: 'skip', gmailId: 'g-held-again', why: 'twice' },
        { kind: 'write', gmailId: 'g-rosas' },
      ])
    })
  })
})
