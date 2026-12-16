/**
 * Sending a person's paper to sign: the calls. One sender for every screen that sends a staff, sub or partner paper
 * from the app's own windows: `send-contract-for-signature`, in email mode (the signer is emailed the link) or link
 * mode (the link comes back and nothing is emailed). Either mode mints a new link, so the one sent before stops working.
 * Browser io, not pure; the rules are `personPaperSend.ts`.
 */
import { blankValuesNow, type BlankAdmin } from '../../../supabase/functions/_shared/paperBlankValues'
import { LINK_WINDOW_ROAD, blankHoldReasons, blankSendHoldWords, type BlankHoldRoad } from './blankSendHold'
import { PLAIN_BLANKS_ARE_FILLED } from './plainBlanksLive'
import { BLANK_WORDS, blanksIn, missingBlanks, type BlankSource } from './plainPaperBlanks'
import { NO_ROW_GROUND, type SendBlankGround } from './sendBlankChips'
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { QuickSendBookRow, QuickSendPlan } from '../contractsQuickSend'
import { wordingAskForCopy, type QuickSendWordingAsk } from '../contractsSendWording'
import { onePersonIdForName, rosterEmailForName, sendWindowSender, type PersonPaperSendResult, type SendRosterPerson, type SendRosterUser } from './personPaperSend'
import { isPartyPaperName } from './paperParty'
import type { SendWindowParty } from '../documents/paperPartyPick'
import type { PaperSiteColumns } from '../addresses/paperSite'
import type { SigningLinkRow } from './signingLinkWatch'

export type PersonPaperSendInput = {
  documentId: string
  /** `email` sends the link to `signerEmail`; `link` hands it back and emails nobody. */
  mode: 'email' | 'link'
  signerEmail?: string
  /** Who signs, kept on the paper's row (punch list #403). Blank leaves the name to the function's own rule. */
  signerName?: string
  /** The signer's title. Sent with every email, so a cleared box clears the row's; never sent with a link. */
  signerTitle?: string
  /** The business a party's signer signs for (punch list #403). Sent only for a party's paper; '' clears it, for a person who signs for themselves. */
  signingFor?: string
  /** The office's own subject and opening words; blank keeps the email's own. */
  subject?: string
  intro?: string
}

/** A copy's row as far as its blanks read it: the columns the functions' own helper reads (`paperBlankValues.ts`). A row not yet made is these columns as it would be written. */
export type BlankHoldRow = {
  signing_body_html: string | null
  signing_body_format: string | null
  person_name: string | null
  party_name: string | null
  signer_name: string | null
  signer_title: string | null
  job_required_paper_id: string | null
  site_address_key: string | null
  site_development_id: string | null
  site_address: string | null
  site_prints_address: boolean | null
}
const BLANK_HOLD_COLUMNS = 'signing_body_html, signing_body_format, person_name, party_name, signer_name, signer_title, job_required_paper_id, site_address_key, site_development_id, site_address, site_prints_address'

/**
 * Why a paper with this row cannot be sent now, or null (punch list #457, step 2e). A paper with no blank reads
 * nothing more and is never held. One with a blank reads its values as the signer's page will, through the functions'
 * own helper and under the sender's own row security, and is held for each blank that has no value, named with its
 * door. `skip` leaves out the blanks a caller cannot judge yet: a row written before the window's boxes are known
 * leaves the signer's to the send. Throws when a value cannot be read, so nothing is sent on a guess.
 */
export async function blankHoldForRow(row: BlankHoldRow, skip: ReadonlyArray<BlankSource> = [], road?: BlankHoldRoad): Promise<string | null> {
  const held = blanksIn(row.signing_body_html)
  if (held.length === 0) return null
  if (!PLAIN_BLANKS_ARE_FILLED) return BLANK_WORDS.holdSend
  const values = await blankValuesNow(supabase as unknown as BlankAdmin, row, held)
  const missing = missingBlanks(row.signing_body_html, values).filter((b) => !skip.includes(b.source))
  return blankSendHoldWords(missing, {
    siteNamed: Boolean(row.job_required_paper_id || row.site_address_key || row.site_development_id),
    addressCanPrint: Boolean(row.site_address_key && row.site_address),
    ...(road ? { road } : {}),
  })
}

/**
 * The hold on a copy that is already made, for a road that calls the send function itself (finding 707): a trade
 * company's paper from GC mode or from People, and a job's paper given to a person as a link. The road reads the
 * copy's own row as it stands, after it has written who signs, and says its own doors. A copy that cannot be read
 * here is not held: the send function answers for it, and the signer's page offers no paper that shows a blank.
 */
export async function blankHoldForCopy(documentId: string, road: BlankHoldRoad): Promise<string | null> {
  const { data } = await supabase.from('person_contract_documents').select(BLANK_HOLD_COLUMNS).eq('id', documentId).maybeSingle()
  const row = data as BlankHoldRow | null
  return row ? blankHoldForRow(row, [], road) : null
}

/**
 * The hold on one saved copy as this send would leave it: its own row, with the name and the title the send carries
 * laid over it, as the send function writes them. A copy that cannot be read here is not held: the send function
 * answers for it, and the signer's page offers no paper that shows a blank.
 */
async function blankHoldForSend(input: PersonPaperSendInput): Promise<string | null> {
  const { data } = await supabase.from('person_contract_documents').select(BLANK_HOLD_COLUMNS).eq('id', input.documentId).maybeSingle()
  const row = data as BlankHoldRow | null
  if (!row) return null
  if (input.mode === 'link') return blankHoldForRow(row)
  const name = (input.signerName ?? '').trim()
  return blankHoldForRow({ ...row, signer_name: name || row.signer_name, signer_title: input.signerTitle !== undefined ? input.signerTitle.trim() || null : row.signer_title })
}

/** Send the paper, or mint its link. Throws with the function's own reason, or with the hold on a blank with no value. */
export async function sendPersonPaperForSignature(input: PersonPaperSendInput): Promise<PersonPaperSendResult> {
  const { data: sess } = await supabase.auth.getSession()
  const jwt = sess.session?.access_token
  if (!jwt) throw new Error('Not signed in.')
  const blankHold = await blankHoldForSend(input)
  if (blankHold) throw new Error(blankHold)
  const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string
  const subject = (input.subject ?? '').trim()
  const intro = (input.intro ?? '').trim()
  const signerName = (input.signerName ?? '').trim()
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-contract-for-signature`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
      apikey: anon,
    },
    body: JSON.stringify({
      person_contract_document_id: input.documentId,
      ...(input.mode === 'link'
        ? { mode: 'link' }
        : {
            signer_email: (input.signerEmail ?? '').trim(),
            ...(signerName ? { signer_name: signerName } : {}),
            ...(input.signerTitle !== undefined ? { signer_title: input.signerTitle.trim() } : {}),
            ...(input.signingFor !== undefined ? { signing_for: input.signingFor.trim() } : {}),
          }),
      public_origin: typeof window !== 'undefined' ? window.location.origin : undefined,
      ...(subject ? { email_subject: subject } : {}),
      ...(intro ? { email_intro_plain: intro } : {}),
    }),
  })
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean
    accept_url?: string
    emailed?: boolean
    email_error?: string
    warning?: string
    error?: string
  }
  if (!res.ok || !json.ok) throw new Error(json.error || 'Send failed')
  return { acceptUrl: json.accept_url ?? null, emailed: json.emailed === true, emailNote: json.warning || json.email_error || null }
}

/**
 * Keep who signs on a paper's own row, before a link is made for them (punch list #458, step 3). An emailed send hands
 * the name, the title and the business to the send function, which writes them with the link. A link made with nothing
 * emailed carries none of them, so a code shown from the Send window writes them here first: the signer's page and the
 * signed copy then say who signs and for whom, as an emailed paper's do. The address is kept only when one was typed.
 * Throws with the reason.
 */
export async function writePaperSigner(documentId: string, signer: { name: string; title: string; signingFor?: string; email?: string }): Promise<void> {
  const email = (signer.email ?? '').trim()
  const patch: Record<string, string | null> = { signer_name: signer.name.trim() || null, signer_title: signer.title.trim() || null }
  if (signer.signingFor !== undefined) patch.signing_for = signer.signingFor.trim() || null
  if (email) patch.signer_email = email
  await withSupabaseRetry(async () => supabase.from('person_contract_documents').update(patch as never).eq('id', documentId), 'keep who signs the paper')
}

/**
 * Why a paper that is out cannot be signed now, for the signing link's window, or null (finding 707). It is the read
 * the send's hold makes: the copy's own row, its blanks read as the signer's page reads them, under the reader's own
 * row security. The answer names each blank with no value and where it is set, and leads with nothing: the window
 * says its own first sentence. A paper with no blank costs the one read of its row. A copy that cannot be read
 * answers null, so the window never says *not ready* on a guess. One try, as the window's other read is.
 */
export async function readLinkBlankHold(documentId: string): Promise<string | null> {
  const row = await withSupabaseRetry<BlankHoldRow | null>(
    async () => supabase.from('person_contract_documents').select(BLANK_HOLD_COLUMNS).eq('id', documentId).maybeSingle(),
    'read the paper’s blanks',
    { maxRetries: 0 },
  )
  if (!row) return null
  const held = blanksIn(row.signing_body_html)
  if (held.length === 0 || !PLAIN_BLANKS_ARE_FILLED) return null
  const values = await blankValuesNow(supabase as unknown as BlankAdmin, row, held)
  return blankHoldReasons(missingBlanks(row.signing_body_html, values), {
    siteNamed: Boolean(row.job_required_paper_id || row.site_address_key || row.site_development_id),
    addressCanPrint: Boolean(row.site_address_key && row.site_address),
    road: LINK_WINDOW_ROAD,
  })
}

/**
 * A paper's row as the signing link's window reads it (punch list #458): where it stands, when the signing page was
 * last opened, and who signed. Null when the paper is gone, such as one taken back. One try, with no retry of its
 * own: the window reads again a few seconds later, and a wait behind a retry would only stack the reads.
 */
export async function readSigningLinkRow(documentId: string): Promise<SigningLinkRow | null> {
  const data = await withSupabaseRetry<SigningLinkRow | null>(
    async () => supabase.from('person_contract_documents').select('status, signer_last_viewed_at, signer_consented_at, signed_at, signer_printed_name').eq('id', documentId).maybeSingle(),
    'read the signing link',
    { maxRetries: 0 },
  )
  return data ?? null
}

/**
 * The write a quick-send pick deferred: fill the placeholder or insert the unsent row, returning the id the send
 * function needs. Called from Send email only. Throws on failure, and nothing is minted.
 */
export async function materializeQuickSendRow(pending: {
  personName: string
  documentName: string
  plan: Extract<QuickSendPlan, { kind: 'fill' | 'insert' }>
  /**
   * An outside party's paper (punch list #403): the party's contact and its name as it stands today. `personName` is
   * then the party's stored name, and the paper is no roster person's.
   */
  party?: { contactId: string; name: string }
  /** The site a new row names (punch list #439). A row that is there already keeps the site it has. */
  site?: PaperSiteColumns
}): Promise<string> {
  const { plan } = pending
  const source = plan.source
  // A paper is not written for a blank that has no value (punch list #457, step 2e): nobody signs a paper that shows
  // braces, and nothing is saved for a send that cannot go. Checked here for what this write knows. A new row knows
  // its site. A row that is there already keeps the site it has, so its site blanks are left to the send, as the
  // signer's are for both: the send reads the row and the window's boxes.
  const blankHold = await blankHoldForRow(
    {
      signing_body_html: source.signingBodyHtml,
      signing_body_format: source.signingBodyFormat,
      person_name: pending.personName,
      party_name: pending.party?.name ?? null,
      signer_name: null,
      signer_title: null,
      job_required_paper_id: null,
      site_address_key: pending.site?.site_address_key ?? null,
      site_development_id: pending.site?.site_development_id ?? null,
      site_address: pending.site?.site_address ?? null,
      site_prints_address: pending.site?.site_prints_address ?? null,
    },
    plan.kind === 'insert' ? ['signer'] : ['signer', 'site'],
  )
  if (blankHold) throw new Error(blankHold)
  if (plan.kind === 'fill') {
    await withSupabaseRetry(
      async () =>
        supabase
          .from('person_contract_documents')
          .update({
            signing_body_html: source.signingBodyHtml,
            signing_body_format: source.signingBodyFormat,
            canonical_document_url: source.canonicalDocumentUrl,
            ...(source.kind === 'book' ? { applied_contract_template_document_id: source.appliedTemplateDocumentId } : {}),
          })
          .eq('id', plan.docId),
      'fill quick send content',
    )
    return plan.docId
  }
  const inserted = await withSupabaseRetry<{ id: string }>(
    async () =>
      supabase
        .from('person_contract_documents')
        .insert({
          person_name: pending.personName,
          ...(pending.party ? { party_contact_id: pending.party.contactId, party_name: pending.party.name } : {}),
          // The site's columns are younger than the generated types: spread, they are written as they are.
          ...(pending.site ?? {}),
          document_name: pending.documentName,
          contract_lineage_id: globalThis.crypto.randomUUID(),
          lineage_version: 1,
          supersedes_person_contract_document_id: null,
          status: 'unsent',
          signing_body_html: source.signingBodyHtml,
          signing_body_format: source.signingBodyFormat,
          canonical_document_url: source.canonicalDocumentUrl,
          applied_contract_template_document_id: source.kind === 'book' ? source.appliedTemplateDocumentId : null,
        })
        .select('id')
        .single(),
    'create quick send document',
  )
  if (!inserted?.id) throw new Error('Could not create the document copy.')
  return inserted.id
}

/**
 * Set whether a paper that is there already prints its site's address (punch list #439): a send that lands on a copy
 * written before keeps that copy's site, and takes the box as the office left it now. Called from Send email only.
 * The row refuses a print with no address beside it. Throws with the reason.
 */
export async function writePaperPrintsAddress(documentId: string, printsAddress: boolean): Promise<void> {
  await withSupabaseRetry(async () => supabase.from('person_contract_documents').update({ site_prints_address: printsAddress }).eq('id', documentId), 'set whether the paper prints its site')
}

/** Whether the person has a live portal address: a saved slug and an unrevoked link. Nothing is minted. */
export async function readPortalSlugIfLive(personId: string): Promise<string | null> {
  const [slugRes, linkRes] = await Promise.all([
    supabase.from('sub_portal_slugs' as never).select('slug').eq('person_id', personId).maybeSingle(),
    supabase.from('sub_portal_links' as never).select('id').eq('person_id', personId).is('revoked_at', null).limit(1),
  ])
  const slug = ((slugRes.data as { slug?: string | null } | null)?.slug ?? '').trim()
  const live = ((linkRes.data ?? []) as unknown[]).length > 0
  return slug && live ? slug : null
}

/** What the Send window needs about one paper, for a screen that holds no roster of its own. */
export type PersonPaperSendFacts = {
  target: { personName: string; documentName: string }
  initialEmail: string
  /** Who signed for it last time, when the paper kept them: the window opens on these. */
  signerName?: string
  signerTitle?: string
  /** An outside party's paper (punch list #403): who it is with, as the window shows it. */
  party?: SendWindowParty
  personId: string | null
  sender: { name: string; email: string } | null
  /**
   * The saved copy holds words that differ from the Contract library's today (the contract editor's change 3): the
   * window then asks which words go. Read with a saved paper only; absent or null asks nothing.
   */
  wordingAsk?: QuickSendWordingAsk | null
}

/**
 * Read a person's send facts by the name their papers are filed under: their address from the roster or a login of
 * that name, the one roster person the name finds, and the sender. For a paper that is not written yet.
 */
export async function readPersonSendFactsByName(personName: string, documentName: string, currentUserId: string | null | undefined): Promise<PersonPaperSendFacts> {
  const name = personName.trim()
  const [peopleRes, usersRes, meRes] = await Promise.all([
    supabase.from('people').select('id, name, email').eq('name', name).is('archived_at', null).limit(5),
    supabase.from('users').select('id, name, email').eq('name', name).limit(5),
    currentUserId ? supabase.from('users').select('id, name, email').eq('id', currentUserId).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const people = (peopleRes.data ?? []) as SendRosterPerson[]
  const users = (usersRes.data ?? []) as SendRosterUser[]
  const me = meRes.data as SendRosterUser | null
  return {
    target: { personName: name, documentName: documentName.trim() },
    initialEmail: rosterEmailForName(name, people, users),
    personId: onePersonIdForName(name, people),
    sender: sendWindowSender(currentUserId, me ? [me] : []),
  }
}

/** The staff member sending, for a window whose party is on no roster: their own name and address, or null with none. */
export async function readSenderFacts(currentUserId: string | null | undefined): Promise<{ name: string; email: string } | null> {
  if (!currentUserId) return null
  const me = await withSupabaseRetry(async () => supabase.from('users').select('id, name, email').eq('id', currentUserId).maybeSingle(), 'read your own address')
  return sendWindowSender(currentUserId, me ? [me as SendRosterUser] : [])
}

/**
 * Read one saved paper's send facts: the paper as filed, then the person's. Each table's own row security answers; a
 * paper the caller cannot read throws.
 */
export async function readPersonPaperSendFacts(documentId: string, currentUserId: string | null | undefined): Promise<PersonPaperSendFacts> {
  const doc = await readPaperSendRow(documentId, true)
  const kept = keptSignerOf(doc)
  // Which words go: the copy's own against the library's of today. A copy with no words of its own asks nothing, and
  // the library is not read for it.
  const wordingAsk = await readWordingAsk(documentId, doc)
  if (isPartyPaperName(doc.person_name)) {
    // A party's paper is filed under a stored name, which is nobody's on the roster: the window opens on who signed for
    // it and the address it went to, and names the party the paper keeps.
    const partyName = (doc.party_name ?? '').trim()
    return {
      target: { personName: kept.name || partyName, documentName: (doc.document_name ?? '').trim() },
      initialEmail: kept.email,
      signerName: kept.name,
      signerTitle: kept.title,
      personId: null,
      sender: await readSenderFacts(currentUserId),
      party: { name: partyName, unlisted: false, keepWith: null },
      wordingAsk,
    }
  }
  const facts = await readPersonSendFactsByName(doc.person_name ?? '', doc.document_name ?? '', currentUserId)
  // The roster's address opens the window, as before. With none on the roster, the address the paper last went to does.
  return { ...facts, initialEmail: facts.initialEmail || kept.email, signerName: kept.name, signerTitle: kept.title, wordingAsk }
}

/** The library's columns a send reads to find today's wording of one paper. */
const WORDING_BOOK_COLUMNS = 'id, document_name, book_body_html, book_body_format, canonical_document_url, form_template_id, book_version_date, updated_at'

/**
 * Whether a saved copy's words differ from the library's today, for a screen that holds neither list. The library is
 * read by the copy's own paper name, and only for an unsigned copy that has words. A read that fails throws: a window
 * that could not ask would send the older words and say nothing.
 */
async function readWordingAsk(documentId: string, doc: PaperSendRow): Promise<QuickSendWordingAsk | null> {
  if (doc.status === 'signed' || !(doc.signing_body_html ?? '').trim()) return null
  const book = await withSupabaseRetry(async () => supabase.from('contract_template_documents').select(WORDING_BOOK_COLUMNS).eq('document_name', doc.document_name), 'read the Contract library’s words for this paper')
  return wordingAskForCopy({
    copy: {
      id: documentId,
      document_name: doc.document_name,
      status: doc.status ?? '',
      signing_body_html: doc.signing_body_html ?? null,
      signing_body_format: doc.signing_body_format ?? '',
      // Left as they were read: a read that did not ask for them leaves both out, and the ask is the plain one.
      applied_contract_template_document_id: doc.applied_contract_template_document_id,
      applied_text_version_id: doc.applied_text_version_id,
    },
    templateDocuments: (book ?? []) as unknown as QuickSendBookRow[],
  })
}

/** The signer a paper kept from its last send (punch list #403): '' for each word it never kept. */
export type KeptSigner = { name: string; title: string; email: string }

/** Read the signer a saved paper kept. For a window opened on a paper whose caller holds no row of it. Throws with the reason. */
export async function readKeptSigner(documentId: string): Promise<KeptSigner> {
  return keptSignerOf(await readPaperSendRow(documentId))
}

/** What a send reads of a saved paper: who it is filed under, and the signer it kept from its last send. */
type PaperSendRow = {
  person_name: string
  document_name: string
  signer_name: string | null
  signer_title: string | null
  signer_email: string | null
  party_name: string | null
  /** Where the copy stands and the words it holds: what **Send again** compares with the library's (change 3). */
  status?: string | null
  signing_body_html?: string | null
  signing_body_format?: string | null
  /** The library paper the copy came from and the wording of it the copy names (finding 600). */
  applied_contract_template_document_id?: string | null
  applied_text_version_id?: string | null
}
// The signer's columns join the generated types with the push's types PR; until then the list is a plain string.
const PAPER_SEND_COLUMNS: string = 'person_name, document_name, signer_name, signer_title, signer_email, party_name'
/** With the copy's own words, for the one read that compares them. The kept signer's read leaves them where they are. */
const PAPER_SEND_COLUMNS_WITH_WORDS: string = `${PAPER_SEND_COLUMNS}, status, signing_body_html, signing_body_format, applied_contract_template_document_id, applied_text_version_id`

async function readPaperSendRow(documentId: string, withWords = false): Promise<PaperSendRow> {
  const row = await withSupabaseRetry(async () => supabase.from('person_contract_documents').select(withWords ? PAPER_SEND_COLUMNS_WITH_WORDS : PAPER_SEND_COLUMNS).eq('id', documentId).single(), 'read the paper')
  return row as unknown as PaperSendRow
}

/**
 * The words a saved copy holds, for **Read the paper** in the send window (finding 604). Read fresh at each press: a
 * copy that waits can be rewritten. Throws with the reason.
 */
export async function readPaperWords(documentId: string): Promise<{ body: string; format: string }> {
  const row = await withSupabaseRetry(async () => supabase.from('person_contract_documents').select('signing_body_html, signing_body_format').eq('id', documentId).single(), 'read the paper’s words')
  const words = row as unknown as { signing_body_html: string | null; signing_body_format: string | null }
  return { body: words.signing_body_html ?? '', format: (words.signing_body_format ?? '').trim() || 'html' }
}

/**
 * What the send window's strip of blanks stands on (`sendBlankChips.ts`): the paper's words and the value each of its
 * blanks reads now, through the functions' own helper under the sender's row security, as the hold at the press reads
 * them. A saved copy is read from its row. A send with no row yet gives the words it will write, and only the
 * company's blanks can be read: the signer's come from the window's boxes and the site's wait for the row. Throws when
 * a copy or a value cannot be read, and the strip then says so. The press makes its own read and holds on its own.
 */
export async function readSendBlankGround(source: { kind: 'copy'; docId: string } | { kind: 'held'; words: { body: string; format: string } }): Promise<{ words: { body: string; format: string }; ground: SendBlankGround }> {
  if (source.kind === 'held') {
    const held = blanksIn(source.words.body)
    const values = held.length > 0 && PLAIN_BLANKS_ARE_FILLED ? await blankValuesNow(supabase as unknown as BlankAdmin, {}, held) : {}
    return { words: source.words, ground: { ...NO_ROW_GROUND, values } }
  }
  const { data, error } = await supabase.from('person_contract_documents').select(BLANK_HOLD_COLUMNS).eq('id', source.docId).maybeSingle()
  if (error) throw error
  const row = data as BlankHoldRow | null
  if (!row) throw new Error('This paper could not be read.')
  const held = blanksIn(row.signing_body_html)
  const values = held.length > 0 && PLAIN_BLANKS_ARE_FILLED ? await blankValuesNow(supabase as unknown as BlankAdmin, row, held) : {}
  return {
    words: { body: row.signing_body_html ?? '', format: (row.signing_body_format ?? '').trim() || 'html' },
    ground: { hasRow: true, values, facts: { siteNamed: Boolean(row.job_required_paper_id || row.site_address_key || row.site_development_id), addressCanPrint: Boolean(row.site_address_key && row.site_address) } },
  }
}

function keptSignerOf(doc: PaperSendRow): KeptSigner {
  return { name: (doc.signer_name ?? '').trim(), title: (doc.signer_title ?? '').trim(), email: (doc.signer_email ?? '').trim() }
}
