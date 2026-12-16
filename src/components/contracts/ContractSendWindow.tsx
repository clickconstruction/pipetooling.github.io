import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { buildContractSigningEmail, CONTRACT_SIGNING_EMAIL_DEFAULT_INTRO, contractSigningEmailDefaultSubject } from '../../lib/contractSigningEmail'
import { PORTAL_SHORT_ORIGIN } from '../../lib/portal/portalShortOrigin'
import { PORTAL_COMPANY } from '../../../supabase/functions/_shared/portalCompany'
import { todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'
import { formatErrorMessage } from '../../utils/errorHandling'
import { quickSendPlanWrites, type QuickSendPlan } from '../../lib/contractsQuickSend'
import { SEND_WORDING_WORDS, sendWordingAskWords, todaysWordingPlan, type QuickSendWordingAsk } from '../../lib/contractsSendWording'
import { readThePaperSource, readThePaperViews } from '../../lib/contracts/readThePaper'
import { EMAIL_DID_NOT_GO_PRESSES, PERSON_PAPER_LINK_DAYS, SHOW_CODE_WORDS, emailDidNotGo, emailDidNotGoWords, initialSignerName as signerNameToOpenOn, sendAgainNoteWords, sendAgainPressLabel, sentToastWords, showCodeRefusal, signerEmailRefusal, signerNameRefusal } from '../../lib/contracts/personPaperSend'
import { PAPER_WORD_MAX } from '../../lib/contracts/paperParty'
import { ADDRESS_NOT_CHECKED, addressLookUpVerdict, keepSignerWords, knownAddressRefusal, knownAddressWords, partySaysLine, partySigningFor, sendPartyHint, type PartySendInput, type SendWindowParty } from '../../lib/documents/paperPartyPick'
import { readContactForAddress, type KnownAddress } from '../../lib/documents/paperPartyIo'
import { materializeQuickSendRow, readKeptSigner, readPortalSlugIfLive, sendPersonPaperForSignature, writePaperSigner } from '../../lib/contracts/personPaperSendIo'
import { SHOW_SIGNING_LINK_LABEL } from '../../lib/documents/agreementsActs'
import { useToastContext } from '../../contexts/ToastContext'
import { SKY_UNDER_WORDS, WORDS_ON_SKY } from '../../lib/skyUnderWords'
import { useNarrowViewport640 } from '../../hooks/useNarrowViewport640'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { paperBoxFloor, paperPressFloor } from '../../lib/documents/agreementsPhonePress'
import type { PaperSiteColumns } from '../../lib/addresses/paperSite'
import { SendWindowReadThePaper } from './SendWindowReadThePaper'
import { SendWindowBlankChips } from './SendWindowBlankChips'
import { useSendBlankChips } from '../../hooks/useSendBlankChips'
import { SigningLinkCode } from './SigningLinkCode'
import { SHOW_CODE_AGAIN_LABEL } from '../../lib/contracts/signingLinkKept'
import { SigningLinkWindow } from './SigningLinkWindow'

/** The window's own padding, which the pinned foot reaches out over. */
const SEND_WINDOW_PAD = '1.5rem'

/**
 * The window's foot, pinned (finding 688). It sticks to the bottom of the window's scroll, spans the window from edge
 * to edge over the padding, and stands on the window's own surface so the form scrolls under it.
 */
/**
 * A filled press of the foot keeps a border of its own, clear, so it stands as tall as the outlined presses beside it
 * (finding 751). With none, **Send email** stood 34 px beside **Cancel** and **Show a code to scan** at 36.
 */
const FILLED_PRESS_BORDER = '1px solid transparent'

const SEND_FOOT: CSSProperties = {
  position: 'sticky',
  bottom: 0,
  zIndex: 1,
  margin: `1rem -${SEND_WINDOW_PAD} -${SEND_WINDOW_PAD}`,
  padding: `0.75rem ${SEND_WINDOW_PAD} ${SEND_WINDOW_PAD}`,
  background: 'var(--surface)',
  borderTop: '1px solid var(--border)',
}

/** The signer as the window's boxes stand: what the caller's ask list and its fill-ahead read. */
export type SendWindowSigner = { name: string; title: string; email: string; company: string }

/**
 * Send for signature: the one window that emails a person's paper to sign. People → Contracts opens it from a paper's
 * Send or Resend and from a quick-send pick; Documents → Agreements opens it from a waiting line's Send again. It shows
 * the email as the send function will build it, takes who signs (their name, their title and their address) and the
 * office's own subject and opening words, and sends through `send-contract-for-signature`. The function keeps the signer
 * on the paper's own row (punch list #403), which is what a reminder and the signer's copy are sent to.
 *
 * A quick-send pick writes nothing until Send email is pressed: its row is filled or made right before the send, and
 * `onRowWritten` hands the id up at once, so a send that then fails tries again on the same row.
 *
 * A party's paper (punch list #403, step 3) opens the same window with `party`: an outside company, or someone on no
 * list. The window then says who the paper is with and what it will say, asks someone on no list for their company,
 * names an address the app already keeps, and offers to keep a typed signer with their company. Its paper is written
 * through `preparePartyPaper`, right before the email goes, like a quick-send pick's.
 */
export function ContractSendWindow({
  target,
  docId,
  quickSendPlan = null,
  initialEmail,
  initialSignerName,
  initialSignerTitle,
  sender,
  personId,
  again = false,
  firstEmail = false,
  party = null,
  preparePartyPaper,
  siteSlot = null,
  askSlot,
  seedRow,
  rowSite,
  wordsSlot = null,
  paperWords = null,
  wordingAsk = null,
  onClose,
  onRowWritten,
  onSent,
}: {
  /** Who and what the email is about; null when the paper went away under the window. */
  target: { personName: string; documentName: string } | null
  /** The saved paper to send; null while a quick-send pick has not been written yet. */
  docId: string | null
  /** The quick-send pick's plan, when the window was opened from one. */
  quickSendPlan?: QuickSendPlan | null
  /** The address the window opens on. */
  initialEmail: string
  /**
   * Who signed for the paper last time, when the caller read them with the paper. Left out, the window reads them itself
   * for a saved paper. With nobody kept it opens on the person the paper is filed under.
   */
  initialSignerName?: string
  initialSignerTitle?: string
  /** The staff member sending, for the preview's Reply-To and reach line. */
  sender: { name: string; email: string } | null
  /** The one roster person the name finds, for the preview's portal band; null shows none. */
  personId: string | null
  /** The paper is already out: the window says it is sent again and that the earlier link stops working. */
  again?: boolean
  /** The paper is out and was never emailed: its link was made by hand, as one shown as a code (finding 695). */
  firstEmail?: boolean
  /** Who an outside party's paper is with. Left out for a person's own paper. */
  party?: SendWindowParty | null
  /**
   * Writes what a party's first send needs, at Send email and not before: the party's contact, a person kept with the
   * company, and the paper's row. Answers the row to send. Left out when the paper is already written.
   */
  preparePartyPaper?: (input: PartySendInput) => Promise<string>
  /** The line that says which site the paper names, with its presses, drawn under who it is with (punch list #439). The caller owns it. */
  siteSlot?: ReactNode
  /**
   * What the paper will ask its signer, drawn under who signs (punch list #452). The caller owns it and is handed the
   * signer as the boxes stand, since what is filled in ahead follows the name, the title and the address typed here.
   */
  askSlot?: (signer: SendWindowSigner) => ReactNode
  /**
   * Fills the paper in ahead, once its row is there and before the email goes. A failure never holds the send: the
   * paper goes with nothing filled in, and the window says so.
   */
  seedRow?: (docId: string, signer: SendWindowSigner) => Promise<void>
  /** The site a roster sub's new paper names (punch list #439): written with the row, right before the email goes. */
  rowSite?: PaperSiteColumns
  /**
   * **Change the words for this send only** (the contract editor's change 6), drawn under what the paper asks. The
   * caller owns it and hands the changed words in through the plan or its own write, as it owns the site line.
   */
  wordsSlot?: ReactNode
  /**
   * The words the paper goes with, when the caller holds them and the window cannot find them itself: a company's
   * first send, whose row is written at Send email. **Read the paper** shows them (finding 604). A quick-send pick's
   * plan and a saved copy are read by the window, so most callers leave this out.
   */
  paperWords?: { body: string | null; format: string } | null
  /**
   * The copy this send lands on holds words that differ from the Contract library's today (the contract editor's
   * change 3). The window then says so and asks: **Send today's wording** rewrites that unsigned copy and sends it,
   * **Send it as it went** sends it as it is. Null when the words are the same, or the send writes its own row. A copy
   * whose words are in no version of its paper (finding 600) puts **Send it as it went** first, and **Send today's
   * wording** asks once more before it writes over words nothing else keeps.
   */
  wordingAsk?: QuickSendWordingAsk | null
  onClose: () => void
  onRowWritten?: (docId: string, by?: 'code') => void
  onSent: (sent: { docId: string; emailed: boolean; planKind: QuickSendPlan['kind'] | null }) => void
}) {
  const { showToast } = useToastContext()
  // The window on top: a window under it, the Contract library after Save and send… among them, leaves Escape alone
  // while this one is open (finding 595). This window itself keeps its keys: it holds an address and words someone typed.
  useModalStackEntry()
  /** A phone: Cancel and Send email stand a fingertip tall. A desk adds nothing. */
  const narrow = useNarrowViewport640()
  const pressFloor = paperPressFloor(narrow)
  const [email, setEmail] = useState(initialEmail)
  const [signerName, setSignerName] = useState(() => signerNameToOpenOn(initialSignerName, target?.personName))
  const [signerTitle, setSignerTitle] = useState(initialSignerTitle ?? '')
  /** The boxes the office has typed in: what the paper kept never lands over their words. */
  const typed = useRef({ name: false, title: false, email: false })
  /** Someone on no list: the company they sign for, when the office types one. */
  const [company, setCompany] = useState('')
  /** A typed signer is kept with their company unless the office unticks it. */
  const [keep, setKeep] = useState(true)
  /** Whose the typed address already is, for someone on no list. */
  const [known, setKnown] = useState<KnownAddress | null>(null)
  /** The address the last look-up that answered was for. A press of Send email asks itself when it is not this one. */
  const lookedUpFor = useRef<string | null>(null)
  const [subject, setSubject] = useState('')
  const [intro, setIntro] = useState('')
  const [portalUrl, setPortalUrl] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** The paper was made and its email did not go: who was not written to, the mail service's reason, and the link. */
  const [unsent, setUnsent] = useState<{ docId: string; planKind: QuickSendPlan['kind'] | null; to: string; reason: string | null; url: string | null } | null>(null)
  const [unsentNote, setUnsentNote] = useState<string | null>(null)
  /** A quick-send row written by an earlier press that then failed to send: the next press sends that same row. */
  const [writtenDocId, setWrittenDocId] = useState<string | null>(null)
  /** The code made by Show a code to scan (punch list #458): the paper's row and its link, shown until the window is closed. */
  const [shownCode, setShownCode] = useState<{ docId: string; planKind: QuickSendPlan['kind'] | null; url: string } | null>(null)
  /** Today's wording is on the copy: a press that then failed to send asks nothing a second time. */
  const [wordingWritten, setWordingWritten] = useState(false)
  /**
   * The ask as it stands: there is one, and no press has answered it. A press answers it by writing today's wording,
   * or by a send whose email did not go (finding 605): the paper's link is made and the words it carries are chosen,
   * so the window then offers one **Send the email again** beside the link, and never the choice a second time.
   */
  const asksWording = wordingAsk != null && !wordingWritten && unsent == null
  /** The ask's line and the order of its two presses: a copy whose words no version holds goes as it went first. */
  const askWords = wordingAsk ? sendWordingAskWords(wordingAsk) : null
  /** **Send today's wording** was pressed on such a copy: the window asks once more before it replaces the words. */
  const [replacing, setReplacing] = useState(false)
  // What Read the paper shows: the words this send carries, and the library's of today beside them while it asks.
  const paperViews = useMemo(
    () =>
      readThePaperViews({
        source: readThePaperSource({ written: writtenDocId, plan: quickSendPlan, held: paperWords, docId: asksWording && wordingAsk ? wordingAsk.docId : docId }),
        today: asksWording && wordingAsk ? { body: wordingAsk.source.signingBodyHtml, format: wordingAsk.source.signingBodyFormat } : null,
      }),
    [writtenDocId, quickSendPlan, paperWords, docId, asksWording, wordingAsk],
  )
  // The blanks of the wording this send carries, each against its value, following the two boxes as they are typed.
  const blankStrip = useSendBlankChips(paperViews[0]?.source ?? null, { name: signerName, title: signerTitle })

  // The signer's portal address, read the way the send function reads it: a saved slug and an unrevoked link.
  useEffect(() => {
    if (!personId) {
      setPortalUrl(null)
      return
    }
    let cancelled = false
    readPortalSlugIfLive(personId).then(
      (slug) => !cancelled && setPortalUrl(slug ? `${PORTAL_SHORT_ORIGIN}${slug}` : null),
      () => !cancelled && setPortalUrl(null),
    )
    return () => {
      cancelled = true
    }
  }, [personId])

  // A saved paper keeps who signed for it last time. A caller that did not read them leaves it to the window: the name
  // and the title fill their boxes, and the address fills an empty one. The roster's address stays when there is one.
  useEffect(() => {
    if (!docId || initialSignerName !== undefined) return
    let cancelled = false
    readKeptSigner(docId).then(
      (kept) => {
        if (cancelled) return
        if (kept.name && !typed.current.name) setSignerName(kept.name)
        if (kept.title && !typed.current.title) setSignerTitle(kept.title)
        if (kept.email && !typed.current.email) setEmail((now) => (now.trim() ? now : kept.email))
      },
      // The boxes keep what they opened on: the read is a help, never a gate.
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [docId, initialSignerName])

  // Someone on no list is found by their address. One the app already keeps is named before the send, so nobody is
  // added twice. Asked once the typing rests. A look-up that fails names nobody here, and Send email asks again itself
  // and holds the send until it has an answer (`send`, below).
  const lookUpAddress = party?.unlisted === true && !docId
  useEffect(() => {
    if (!lookUpAddress || signerEmailRefusal(email)) {
      setKnown(null)
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      // A press of Send email that beat this timer has asked already: the answer is on the window.
      if (lookedUpFor.current === email.trim()) return
      readContactForAddress(email).then(
        (found) => {
          if (cancelled) return
          lookedUpFor.current = email.trim()
          setKnown(found)
        },
        () => !cancelled && setKnown(null),
      )
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [lookUpAddress, email])

  const preview = useMemo(() => {
    if (!target) return { kind: 'missing' as const }
    const origin = typeof window !== 'undefined' ? window.location.origin.replace(/\/$/, '') : 'https://pipetooling.github.io'
    const sentYmd = todayYmdInAppTz()
    return {
      kind: 'ok' as const,
      ...buildContractSigningEmail({
        documentName: target.documentName,
        // A party's paper is filed under a stored name: the email is for the person who signs.
        personName: party ? signerName.trim() || party.name : target.personName,
        acceptUrl: `${origin}/contract/accept?t=…`,
        expiresYmd: ymdAddDays(sentYmd, PERSON_PAPER_LINK_DAYS),
        sentYmd,
        subjectOverride: subject,
        introPlain: intro,
        sender,
        portalUrl,
        officePhone: PORTAL_COMPANY.phone || null,
      }),
    }
  }, [target, subject, intro, sender, portalUrl, party, signerName])

  async function send(wording: 'today' | 'as-went' | null = null) {
    const refusal = signerNameRefusal(signerName) ?? signerEmailRefusal(email)
    if (refusal) {
      setError(refusal)
      return
    }
    setSaving(true)
    setError(null)
    setUnsentNote(null)
    if (lookUpAddress) {
      // Whose the address is must be known before anything is written. A press that came before the look-up answered
      // asks now and waits, so the roster's refusal and the note that names who holds the address are never skipped.
      const address = email.trim()
      const namedBefore = lookedUpFor.current === address
      let who = known
      if (!namedBefore) {
        try {
          who = await readContactForAddress(address)
        } catch (e) {
          setError(`${ADDRESS_NOT_CHECKED} ${formatErrorMessage(e, '')}`.trim())
          setSaving(false)
          return
        }
        lookedUpFor.current = address
        setKnown(who)
      }
      const verdict = addressLookUpVerdict(who, namedBefore)
      if (verdict.kind === 'hold') {
        setError(verdict.why)
        setSaving(false)
        return
      }
    }
    try {
      // The user just committed: this is where a quick-send pick becomes a row. The id is pinned at once, so a failed
      // send retries against the same row instead of minting a second one.
      let id = writtenDocId ?? docId
      const planKind = quickSendPlan?.kind ?? null
      if (!writtenDocId && party && preparePartyPaper) {
        // A party's first send: its contact, a person kept with the company and the paper's row are written here.
        id = await preparePartyPaper({ signerName, signerEmail: email, typedCompany: company, keep: party.keepWith != null && keep })
        setWrittenDocId(id)
        onRowWritten?.(id)
      } else if (!writtenDocId && target && quickSendPlan && quickSendPlanWrites(quickSendPlan)) {
        id = await materializeQuickSendRow({ personName: target.personName, documentName: target.documentName, plan: quickSendPlan, ...(rowSite ? { site: rowSite } : {}) })
        setWrittenDocId(id)
        onRowWritten?.(id)
      }
      if (wording === 'today' && wordingAsk && target && !wordingWritten) {
        // Today's wording: the library's words go onto the same unsigned copy, as a quick-send pick fills a row. No
        // second row is made, and the send below goes to that copy.
        id = await materializeQuickSendRow({ personName: target.personName, documentName: target.documentName, plan: todaysWordingPlan(wordingAsk) })
        setWordingWritten(true)
        onRowWritten?.(id)
      }
      if (!id) {
        setError('Could not prepare the document to send')
        return
      }
      if (seedRow) {
        try {
          await seedRow(id, { name: signerName, title: signerTitle, email, company })
        } catch (e) {
          showToast(`Nothing was filled in ahead on the paper. ${formatErrorMessage(e, 'The paper’s row did not take it.')}`, 'info')
        }
      }
      const result = await sendPersonPaperForSignature({
        documentId: id,
        mode: 'email',
        signerEmail: email,
        signerName,
        signerTitle,
        // The business a party's signer signs for is kept with them. A person's own paper sends none, and keeps its own.
        ...(party ? { signingFor: partySigningFor(party, company, signerName) ?? '' } : {}),
        subject,
        intro,
      })
      const toast = sentToastWords(result)
      showToast(toast.words, toast.tone)
      if (emailDidNotGo(result)) {
        // The paper is made and its link works, and nobody was written to (punch list #439). The window stays and says
        // so, with the reason and the link, until the office sends again or closes it. Its row is pinned, so a second
        // press sends that same paper.
        setUnsent({ docId: id, planKind, to: email.trim(), reason: result.emailNote, url: result.acceptUrl })
        return
      }
      setUnsent(null)
      onSent({ docId: id, emailed: result.emailed, planKind })
    } catch (e) {
      setError(formatErrorMessage(e, 'Send failed'))
    } finally {
      setSaving(false)
    }
  }

  /**
   * Show a code to scan (punch list #458, step 3): the paper is made exactly as Send email makes it, then its link is
   * made with nothing emailed and shown as a code, for someone standing there. Send email's own road above is not
   * touched: the steps it shares are repeated here on purpose, so a change to this press cannot change a send.
   */
  async function showCode() {
    const refusal = showCodeRefusal({ signerName, email, unlisted: party?.unlisted === true })
    if (refusal) {
      setError(refusal)
      return
    }
    setSaving(true)
    setError(null)
    setUnsentNote(null)
    if (lookUpAddress) {
      // Someone on no list is written from their address, so whose it is must be known first, as at Send email.
      const address = email.trim()
      const namedBefore = lookedUpFor.current === address
      let who = known
      if (!namedBefore) {
        try {
          who = await readContactForAddress(address)
        } catch (e) {
          setError(`${ADDRESS_NOT_CHECKED} ${formatErrorMessage(e, '')}`.trim())
          setSaving(false)
          return
        }
        lookedUpFor.current = address
        setKnown(who)
      }
      const verdict = addressLookUpVerdict(who, namedBefore)
      if (verdict.kind === 'hold') {
        setError(verdict.why)
        setSaving(false)
        return
      }
    }
    try {
      let id = writtenDocId ?? docId
      const planKind = quickSendPlan?.kind ?? null
      if (!writtenDocId && party && preparePartyPaper) {
        id = await preparePartyPaper({ signerName, signerEmail: email, typedCompany: company, keep: party.keepWith != null && keep })
        setWrittenDocId(id)
        onRowWritten?.(id, 'code')
      } else if (!writtenDocId && target && quickSendPlan && quickSendPlanWrites(quickSendPlan)) {
        id = await materializeQuickSendRow({ personName: target.personName, documentName: target.documentName, plan: quickSendPlan, ...(rowSite ? { site: rowSite } : {}) })
        setWrittenDocId(id)
        onRowWritten?.(id, 'code')
      }
      if (!id) {
        setError('Could not prepare the document to send')
        return
      }
      if (seedRow) {
        try {
          await seedRow(id, { name: signerName, title: signerTitle, email, company })
        } catch (e) {
          showToast(`Nothing was filled in ahead on the paper. ${formatErrorMessage(e, 'The paper’s row did not take it.')}`, 'info')
        }
      }
      // A link made with nothing emailed carries no signer, so the row is told who signs first. A row that refuses it
      // still gets its code: the signer types their own name when they sign.
      try {
        await writePaperSigner(id, { name: signerName, title: signerTitle, email, ...(party ? { signingFor: partySigningFor(party, company, signerName) ?? '' } : {}) })
      } catch (e) {
        showToast(`${SHOW_CODE_WORDS.signerNotKept} ${formatErrorMessage(e, '')}`.trim(), 'info')
      }
      const result = await sendPersonPaperForSignature({ documentId: id, mode: 'link' })
      if (!result.acceptUrl) throw new Error('The signing link did not come back.')
      setShownCode({ docId: id, planKind, url: result.acceptUrl })
    } catch (e) {
      setError(formatErrorMessage(e, 'The code was not made.'))
    } finally {
      setSaving(false)
    }
  }

  const unsentWords = unsent ? emailDidNotGoWords(unsent.to, unsent.reason) : null
  /** Copies the link the failed send made. It makes no new link, so it ends none. */
  async function copyUnsentLink() {
    if (!unsent?.url) return
    try {
      await navigator.clipboard.writeText(unsent.url)
      setUnsentNote(EMAIL_DID_NOT_GO_PRESSES.copied)
    } catch {
      setUnsentNote(EMAIL_DID_NOT_GO_PRESSES.byHand)
    }
  }

  // On a phone a box stands a fingertip tall and types at 16 px (finding 439: 38 px at 375).
  const field = { display: 'block', width: '100%', marginTop: '0.25rem', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxSizing: 'border-box', fontWeight: 400, ...paperBoxFloor(narrow) } as const

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 714, paddingTop: 'var(--app-top-chrome, 0px)' }}>
      <div role="dialog" aria-modal="true" aria-label={again ? 'Send again' : 'Send for signature'} style={{ background: 'var(--surface)', padding: SEND_WINDOW_PAD, borderRadius: 8, width: 'min(640px, 92vw)', maxHeight: 'min(92vh, 100%)', overflow: 'auto', boxSizing: 'border-box' }}>
        <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.125rem' }}>{again ? 'Send again' : 'Send for signature'}</h3>
        {party && target ? (
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0 0 0.25rem' }} data-testid="contract-send-party">
            {sendPartyHint(target.documentName, party)}
          </p>
        ) : null}
        {siteSlot}
        {again && target ? (
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0 0 0.25rem' }} data-testid="contract-send-again-note">
            {sendAgainNoteWords({ documentName: target.documentName, withName: party ? signerName.trim() || party.name || 'them' : target.personName, firstEmail })}
          </p>
        ) : null}
        <label style={{ display: 'block', marginTop: '0.75rem', fontSize: '0.8125rem' }}>
          <span style={{ fontWeight: 600 }}>Signer name</span>
          <input
            type="text"
            value={signerName}
            onChange={(e) => {
              typed.current.name = true
              setSignerName(e.target.value)
            }}
            placeholder="Who signs it"
            maxLength={PAPER_WORD_MAX}
            autoComplete="off"
            style={field}
          />
        </label>
        <label style={{ display: 'block', marginTop: '0.75rem', fontSize: '0.8125rem' }}>
          <span style={{ fontWeight: 600 }}>Title (optional)</span>
          <input
            type="text"
            value={signerTitle}
            onChange={(e) => {
              typed.current.title = true
              setSignerTitle(e.target.value)
            }}
            placeholder="Owner, Branch manager"
            maxLength={PAPER_WORD_MAX}
            autoComplete="off"
            style={field}
          />
        </label>
        {/* The paper's blanks against what each reads now, under the two boxes that fill the signer's (way B's last step). */}
        <SendWindowBlankChips strip={blankStrip} />
        {party?.unlisted ? (
          <label style={{ display: 'block', marginTop: '0.75rem', fontSize: '0.8125rem' }}>
            <span style={{ fontWeight: 600 }}>Company (optional)</span>
            <input type="text" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="The business they sign for" maxLength={PAPER_WORD_MAX} autoComplete="off" style={field} />
          </label>
        ) : null}
        <label style={{ display: 'block', marginTop: '0.75rem', fontSize: '0.8125rem' }}>
          <span style={{ fontWeight: 600 }}>Signer email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => {
              typed.current.email = true
              setEmail(e.target.value)
            }}
            placeholder="name@example.com"
            style={field}
          />
        </label>
        {/* A code needs no email for someone on file, and the box said nothing of it (finding 690). The line stands only
            where Show a code to scan does, and not for someone on no list, whose record starts from an address. */}
        {!again && unsent == null && !party?.unlisted ? (
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0.35rem 0 0' }} data-testid="contract-send-email-hint">
            {SHOW_CODE_WORDS.noEmailNeeded}
          </p>
        ) : null}
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0.35rem 0 0' }} data-testid="contract-send-signer-kept">
          The name and the address are kept on the paper.
        </p>
        {lookUpAddress && knownAddressWords(known) ? (
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-700)', margin: '0.5rem 0 0', padding: '0.45rem 0.6rem', borderRadius: 6, background: 'var(--bg-blue-tint)' }} data-testid="contract-send-known-address">
            {knownAddressWords(known)}
          </p>
        ) : null}
        {lookUpAddress && knownAddressRefusal(known) ? (
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-red-700)', margin: '0.5rem 0 0' }} data-testid="contract-send-known-roster">
            {knownAddressRefusal(known)}
          </p>
        ) : null}
        {party?.keepWith && !docId && keepSignerWords(signerName, party.keepWith) ? (
          <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', marginTop: '0.6rem', fontSize: '0.8125rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} aria-label={keepSignerWords(signerName, party.keepWith)} style={{ marginTop: '0.15rem' }} />
            <span>
              <span style={{ fontWeight: 600, display: 'block' }}>{keepSignerWords(signerName, party.keepWith)}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>The next paper offers them by name.</span>
            </span>
          </label>
        ) : null}
        {party && partySaysLine(party, company, signerName, signerTitle) ? (
          <p style={{ fontSize: '0.8125rem', margin: '0.6rem 0 0', padding: '0.45rem 0.6rem', borderRadius: 6, background: 'var(--bg-subtle)', border: '1px dashed var(--border-strong)' }} data-testid="contract-send-says">
            {/* A business whose name ends in a full stop is not given a second one. */}
            The paper will say: <strong>{partySaysLine(party, company, signerName, signerTitle).replace(/\.$/, '')}.</strong>
          </p>
        ) : null}
        {askSlot ? askSlot({ name: signerName, title: signerTitle, email, company }) : null}
        {wordsSlot ? <div style={{ marginTop: '0.75rem' }}>{wordsSlot}</div> : null}
        <SendWindowReadThePaper views={paperViews} pressFloor={pressFloor} />
        <label style={{ display: 'block', marginTop: '0.75rem', fontSize: '0.8125rem' }}>
          <span style={{ fontWeight: 600 }}>Email subject (optional)</span>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={`Default: ${contractSigningEmailDefaultSubject(target?.documentName ?? 'your agreement')}`}
            maxLength={200}
            style={field}
          />
        </label>
        <label style={{ display: 'block', marginTop: '0.75rem', fontSize: '0.8125rem' }}>
          <span style={{ fontWeight: 600 }}>Opening message (optional, plain text)</span>
          <textarea
            value={intro}
            onChange={(e) => setIntro(e.target.value)}
            placeholder={`Default: ${CONTRACT_SIGNING_EMAIL_DEFAULT_INTRO} Leave blank to use it, or write it in your own words.`}
            rows={4}
            maxLength={4000}
            style={{ ...field, resize: 'vertical', fontFamily: 'inherit' }}
          />
        </label>
        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0.5rem 0 0' }}>
          Your message opens the email. The document name, the three signing steps, the button, and the link&rsquo;s expiry date follow it.
        </p>
        <div style={{ marginTop: '0.75rem' }}>
          <div style={{ fontSize: '0.8125rem', fontWeight: 600, marginBottom: '0.35rem' }}>Email preview</div>
          {preview.kind === 'missing' ? (
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }}>Unable to load preview.</p>
          ) : (
            <>
              <div style={{ fontSize: '0.8125rem', marginBottom: '0.35rem', lineHeight: 1.45 }}>
                <div>
                  <span style={{ fontWeight: 600 }}>From: </span>
                  {preview.fromName}
                  {preview.replyTo ? (
                    <>
                      {' '}· <span style={{ fontWeight: 600 }}>Reply-To: </span>
                      {preview.replyTo}
                    </>
                  ) : null}
                </div>
                <div>
                  <span style={{ fontWeight: 600 }}>Subject: </span>
                  {preview.subject}
                </div>
              </div>
              <iframe title="Contract email preview" sandbox="" srcDoc={preview.html} style={{ width: '100%', height: 420, border: '1px solid var(--border)', borderRadius: 6, background: '#f6f3ec' }} />
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0.35rem 0 0' }}>
                Built by the same code that sends it. The signing link is generated when you send; the link works for {PERSON_PAPER_LINK_DAYS} days.
              </p>
            </>
          )}
        </div>
        {unsent && unsentWords ? (
          <div role="alert" data-testid="contract-send-not-emailed" style={{ display: 'grid', gap: '0.4rem', margin: '0.75rem 0 0', padding: '0.6rem 0.75rem', border: '1px solid var(--border-amber)', borderRadius: 8, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', fontSize: '0.875rem' }}>
            <b>{unsentWords.head}</b>
            {unsentWords.reason ? <span style={{ overflowWrap: 'anywhere' }}>{unsentWords.reason}</span> : null}
            <span>{unsentWords.next}</span>
            {unsent.url ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  readOnly
                  aria-label={EMAIL_DID_NOT_GO_PRESSES.linkLabel}
                  value={unsent.url}
                  onFocus={(e) => e.currentTarget.select()}
                  style={{ flex: '1 1 14rem', minWidth: 0, padding: '0.45rem 0.5rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', fontFamily: 'inherit', fontSize: '0.8125rem', ...paperBoxFloor(narrow) }}
                />
                <button type="button" onClick={() => void copyUnsentLink()} style={{ padding: '0.5rem 0.9rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600, ...pressFloor }}>
                  {EMAIL_DID_NOT_GO_PRESSES.copy}
                </button>
              </div>
            ) : null}
            {unsent.url ? (
              // The same link as a code (punch list #458): someone standing there scans it and signs on their own phone.
              <div style={{ display: 'grid', gap: '0.35rem', justifyItems: 'start' }}>
                <span>{EMAIL_DID_NOT_GO_PRESSES.scan}</span>
                <SigningLinkCode url={unsent.url} size={168} label={`Signing code for ${target?.documentName ?? 'this paper'}`} />
              </div>
            ) : null}
            {unsentNote ? <span data-testid="contract-send-link-note">{unsentNote}</span> : null}
          </div>
        ) : null}
        {asksWording ? (
          // The copy's words are not the library's words of today: said beside the presses that choose between them.
          <div role="note" data-testid="contract-send-wording" style={{ display: 'grid', gap: '0.25rem', margin: '0.75rem 0 0', padding: '0.6rem 0.75rem', border: '1px solid var(--border-amber)', borderRadius: 6, background: 'var(--bg-amber-tint)', color: 'var(--text-strong)', fontSize: '0.8125rem' }}>
            <b>{askWords?.line}</b>
            <span>{askWords?.hint}</span>
            {replacing ? <b data-testid="contract-send-wording-replace">{SEND_WORDING_WORDS.replaceAsk}</b> : null}
          </div>
        ) : null}
        {/* The foot stays in view while the form scrolls (finding 688): at 1024 by 768 Show a code to scan and Send email
            stood under the whole email preview, so someone standing with a signer met an email form first. It is stuck to
            the foot of the window's own scroll, and its margins take it out to the window's edges over the padding. A
            refusal is drawn in it, beside the press, where the eye is. */}
        <div data-testid="contract-send-foot" style={SEND_FOOT}>
        {error ? (
          <p role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.875rem', margin: '0 0 0.6rem' }}>
            {error}
          </p>
        ) : blankStrip.state === 'read' && blankStrip.held && !unsent ? (
          // A blank is known to be empty: the press stays live and will answer with the hold, and this says so first.
          <p role="status" data-testid="contract-send-blank-held" style={{ color: 'var(--text-amber-700)', fontSize: '0.875rem', margin: '0 0 0.6rem' }}>
            {blankStrip.held}
          </p>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          {/* Nothing was written for a quick-send pick, so there is nothing to undo. */}
          {unsent ? (
            // The paper's row stands: closing hands it to the page, so the list reads again and shows it.
            <button type="button" onClick={() => onSent({ docId: unsent.docId, emailed: false, planKind: unsent.planKind })} style={{ padding: '0.5rem 1rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', cursor: 'pointer', ...pressFloor }}>
              {EMAIL_DID_NOT_GO_PRESSES.close}
            </button>
          ) : (
            <button type="button" onClick={onClose} style={{ padding: '0.5rem 1rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', cursor: 'pointer', ...pressFloor }}>
              Cancel
            </button>
          )}
          {asksWording && replacing ? (
            // The second ask: the copy's words are in no version of the paper, and this press writes over them.
            <>
              <button
                type="button"
                onClick={() => setReplacing(false)}
                disabled={saving}
                style={{ padding: '0.5rem 1rem', background: SKY_UNDER_WORDS, color: WORDS_ON_SKY, border: FILLED_PRESS_BORDER, borderRadius: 6, cursor: saving ? 'not-allowed' : 'pointer', fontFamily: 'inherit', ...pressFloor }}
              >
                {SEND_WORDING_WORDS.keepWords}
              </button>
              <button
                type="button"
                onClick={() => void send('today')}
                disabled={saving}
                style={{ padding: '0.5rem 1rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', cursor: saving ? 'not-allowed' : 'pointer', fontFamily: 'inherit', ...pressFloor }}
              >
                {saving ? 'Sending…' : SEND_WORDING_WORDS.replace}
              </button>
            </>
          ) : asksWording ? (
            // Two presses in place of the one, and each sends. Today's wording is first (the person's pick), unless the
            // copy's words are in no version of the paper: then as it went is first, and today's wording asks once more.
            (askWords?.first === 'as-went' ? (['as-went', 'today'] as const) : (['today', 'as-went'] as const)).map((which, at) => (
              <button
                key={which}
                type="button"
                onClick={() => (which === 'today' && askWords?.asksOnceMore ? setReplacing(true) : void send(which))}
                disabled={saving}
                style={
                  at === 0
                    ? { padding: '0.5rem 1rem', background: SKY_UNDER_WORDS, color: WORDS_ON_SKY, border: FILLED_PRESS_BORDER, borderRadius: 6, cursor: saving ? 'not-allowed' : 'pointer', fontFamily: 'inherit', ...pressFloor }
                    : { padding: '0.5rem 1rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', cursor: saving ? 'not-allowed' : 'pointer', fontFamily: 'inherit', ...pressFloor }
                }
              >
                {saving && at === 0 ? 'Sending…' : which === 'today' ? SEND_WORDING_WORDS.today : SEND_WORDING_WORDS.asWent}
              </button>
            ))
          ) : (
            <>
              {!again && unsent == null ? (
                // A second way on, for someone standing there (punch list #458, step 3). A paper that is already out has
                // Show the signing link on its own line, and a send whose email did not go draws its code above.
                <button
                  type="button"
                  onClick={() => void showCode()}
                  disabled={saving}
                  title={SHOW_CODE_WORDS.hint}
                  style={{ padding: '0.5rem 1rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)', cursor: saving ? 'not-allowed' : 'pointer', fontFamily: 'inherit', ...pressFloor }}
                >
                  {SHOW_CODE_WORDS.press}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void send()}
                disabled={saving}
                style={{ padding: '0.5rem 1rem', background: SKY_UNDER_WORDS, color: WORDS_ON_SKY, border: FILLED_PRESS_BORDER, borderRadius: 6, cursor: saving ? 'not-allowed' : 'pointer', ...pressFloor }}
              >
                {saving ? 'Sending…' : again ? sendAgainPressLabel(firstEmail) : 'Send email'}
              </button>
            </>
          )}
        </div>
        </div>
      </div>
      {shownCode ? (
        <SigningLinkWindow
          url={shownCode.url}
          documentId={shownCode.docId}
          paperName={target?.documentName ?? 'This paper'}
          withName={party ? signerName.trim() || party.name || null : (target?.personName ?? null)}
          before={null}
          first
          // The tab keeps this link as it keeps one made from a paper's line, so the foot names the press that shows
          // the same code again. Without it the foot said the code was gone and to make a new link, which ends the
          // one being scanned (finding 716).
          againLabel={SHOW_CODE_AGAIN_LABEL}
          pressLabel={SHOW_SIGNING_LINK_LABEL}
          onClose={() => onSent({ docId: shownCode.docId, emailed: false, planKind: shownCode.planKind })}
        />
      ) : null}
    </div>
  )
}

export default ContractSendWindow
