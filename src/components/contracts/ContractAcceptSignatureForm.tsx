import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { EstimateAcceptSubmitPayload } from '../estimates/EstimateAcceptBody'
import { EsignConsentLine } from '../EsignConsentLine'
import { esignConsentPayload, type EsignConsentText } from '../../lib/esignConsent'
import {
  SignatureTypeOrDrawInput,
  type SignatureMode,
  type SignatureTypeOrDrawHandle,
} from './SignatureTypeOrDrawInput'

import { signatureFormStrings, type SignatureFormLang } from '../../lib/signatureFormStrings'
import { SignerNameInput } from './SignerNameInput'
import { resolveSignerName } from '../../lib/signerNameField'
import { useHoldsUnsavedWork } from '../../hooks/useHoldsUnsavedWork'
import { SIGN_TICK_BOX, SIGN_TICK_ROW } from './signatureFormStyles'
import { SIGNER_BOX, SIGNER_FIELD, SIGNER_HINT } from './signerFieldStyles'
import { signMissingList, signMissingWords, type SignMissing } from '../../lib/contracts/signMissing'
import { useOptionalToastContext } from '../../contexts/ToastContext'

const SIGNATURE_DISCLOSURE = 'By signing, you acknowledge that you have read and agree to this contract.'

export type ContractAcceptSignatureFormProps = {
  printedName: string
  agreed: boolean
  onPrintedNameChange: (value: string) => void
  onAgreedChange: (value: boolean) => void
  formError: string | null
  submitting: boolean
  onSubmit: (payload: EstimateAcceptSubmitPayload) => void
  /** Section heading (default "Accept document") — e.g. "Sign release" on the lien surface (v2.2619). */
  heading?: string
  /** Disclosure paragraph above the agree checkbox (default: the contract wording). */
  disclosure?: string
  /**
   * v2.3100: the ESIGN / Texas UETA consent — the one-line sentence with its
   * "How electronic signing works" dropdown and the "I agree to sign
   * electronically" checkbox, rendered after the disclosure. Required before
   * Submit; the words go up with the signature. Omit on the office's own
   * signatures (lien releases), where the signer is us.
   */
  consent?: EsignConsentText | null
  /** Agree-checkbox label (default "I have read and agree to this contract."). */
  agreeLabel?: string
  /** Submit button label (default "Submit signature"). */
  submitLabel?: string
  /** v2.3636: the language of the form's own words (name label, Type / Draw, hints). Defaults to the consent's language, else English. */
  lang?: SignatureFormLang
  /** v2.4274: one mode only, no Type / Draw switch — a present leader draws on someone else's screen. */
  lockMode?: SignatureMode
  /**
   * The name box in the look of the page a signing code opens (the owner's pick of 2026-12-01): its label on the
   * left over the box, and one line under the label that says what the box is for. Left out, the box is as it was.
   */
  nameField?: { label: string; hint: string }
  /**
   * Drawn under the name and the signature, as wide as the name box: the signing page's *Where should your signed
   * copy go?* for a paper off a signing code (punch list #471, step 3). Left out, nothing is drawn.
   */
  afterSignature?: ReactNode
  /**
   * Asked on the press that signs, after the name is read and before anything is sent. False holds the signing: the
   * page has marked its own box. Left out, nothing is asked.
   */
  beforeSubmit?: () => boolean
  /** The typed signature's date keeps a line of its own under the name, at the right edge (v2.9539). */
  dateOnOwnLine?: boolean
}

export function ContractAcceptSignatureForm({
  printedName,
  agreed,
  onPrintedNameChange,
  onAgreedChange,
  formError,
  submitting,
  onSubmit,
  heading = 'Accept document',
  disclosure = SIGNATURE_DISCLOSURE,
  consent = null,
  agreeLabel = 'I have read and agree to this contract.',
  submitLabel = 'Submit signature',
  lang,
  lockMode,
  nameField,
  afterSignature,
  beforeSubmit,
  dateOnOwnLine,
}: ContractAcceptSignatureFormProps) {
  const s = signatureFormStrings(lang ?? consent?.lang)
  const [acceptMode, setAcceptMode] = useState<SignatureMode>(lockMode ?? 'type')
  const [fieldHint, setFieldHint] = useState<string | null>(null)
  const [consented, setConsented] = useState(false)
  // v2.3159: the Type / Draw input is shared with the Bid Room; the pad is read at submit.
  const padRef = useRef<SignatureTypeOrDrawHandle>(null)
  // v2.3739: the box is read at submit — AutoFill can fill it without telling React.
  const nameInputRef = useRef<HTMLInputElement>(null)
  // v2.3742: someone mid-signature holds the auto-reload off — a typed name, a ticked box or a drawing in progress.
  useHoldsUnsavedWork(printedName.trim() !== '' || agreed || consented || acceptMode === 'draw', 'Signature form')
  const headingId = useId()
  const nameFieldId = useId()
  // Finding 1050: a press with something missing says so in a toast and brings the page to the first of them.
  const toast = useOptionalToastContext()
  const formRef = useRef<HTMLElement>(null)

  /** Where a missing thing stands on the page: what is brought into view and takes the cursor. */
  function placeOf(thing: SignMissing): HTMLElement | null {
    const form = formRef.current
    if (thing === 'name') return nameInputRef.current
    if (!form) return null
    if (thing === 'drawing') return form.querySelector<HTMLElement>('canvas')
    if (thing === 'copy') return form.querySelector<HTMLElement>('[data-sign-missing="copy"] input:not([disabled])') ?? form.querySelector<HTMLElement>('[data-sign-missing="copy"]')
    return form.querySelector<HTMLElement>(`[data-sign-tick="${thing}"] input`)
  }

  function handleSubmit() {
    setFieldHint(null)
    const nameRead = resolveSignerName(printedName, nameInputRef.current?.value)
    if (nameRead.drifted) onPrintedNameChange(nameInputRef.current?.value ?? '')
    const trimmed = nameRead.name
    const png = acceptMode === 'draw' ? (padRef.current?.toDataURL() ?? null) : null
    // The page's own check marks its own box in red, so it is asked on every press, whatever else is missing.
    const copyGiven = beforeSubmit ? beforeSubmit() : true
    const missing = signMissingList({ name: trimmed, mode: acceptMode, drawn: png !== null, copyGiven, consentAsked: Boolean(consent), consented, agreed })
    const first = missing[0]
    if (first) {
      // The line over the press says the first missing thing, as it did. The copy's own box says its own.
      const hint = first === 'name' ? s.hintName : first === 'drawing' ? s.hintDraw : first === 'consent' ? s.hintConsent : first === 'agree' ? s.hintAgree : null
      if (hint) setFieldHint(hint)
      // One toast names every missing thing in the page's order, read out as an alert.
      const words = signMissingWords(missing, (lang ?? consent?.lang) === 'es' ? 'es' : 'en')
      if (words) toast?.showToast(words, 'warning')
      // The first of them comes into view and takes the cursor: its red line stood off the screen of a thumb on the press.
      const place = placeOf(first)
      if (place) {
        if (typeof place.scrollIntoView === 'function') place.scrollIntoView({ block: 'center', behavior: 'smooth' })
        place.focus({ preventScroll: true })
      }
      return
    }
    const consentPayload = consent ? { consent: esignConsentPayload(consent) } : {}
    if (acceptMode === 'type' || !png) {
      onSubmit({ mode: 'type', printedName: trimmed, ...consentPayload })
      return
    }
    onSubmit({
      mode: 'draw',
      printedName: trimmed,
      signaturePngBase64: png,
      ...consentPayload,
    })
  }

  // The press that signs is the form's largest (v2.8294): as wide as the name box over it and 48 px tall. It stood
  // 34 px, as wide as its words, under two 13 px boxes.
  const primaryBtnStyle: CSSProperties = {
    marginTop: '1rem',
    marginLeft: 'auto',
    marginRight: 'auto',
    display: 'block',
    width: '100%',
    maxWidth: 400,
    minHeight: 48,
    boxSizing: 'border-box',
    padding: '0.6rem 1.25rem',
    fontSize: '1rem',
    fontWeight: 600,
    background: '#ea580c',
    color: 'white',
    border: 'none',
    borderRadius: 6,
    cursor: submitting ? 'wait' : 'pointer',
  }

  return (
    <section
      ref={formRef}
      aria-labelledby={headingId}
      style={{
        marginTop: '2rem',
        paddingTop: '1.5rem',
        borderTop: '1px solid var(--border)',
      }}
    >
      <h2
        id={headingId}
        style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 1rem', textAlign: 'center' }}
      >
        {heading}
      </h2>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          width: '100%',
        }}
      >
      {nameField ? (
        <div style={{ ...SIGNER_FIELD, marginTop: '0.75rem', width: '100%', maxWidth: 400 }} data-testid="signature-name-field">
          <label htmlFor={nameFieldId}>
            {nameField.label}
            <span aria-hidden="true"> *</span>
          </label>
          <span id={`${nameFieldId}-hint`} style={SIGNER_HINT}>
            {nameField.hint}
          </span>
          <SignerNameInput ref={nameInputRef} id={nameFieldId} value={printedName} onValueChange={onPrintedNameChange} disabled={submitting} required placeholder={s.namePlaceholder} aria-describedby={`${nameFieldId}-hint`} style={SIGNER_BOX} />
        </div>
      ) : (
      <label
        style={{
          display: 'block',
          marginTop: '0.75rem',
          width: '100%',
          maxWidth: 400,
          textAlign: 'center',
        }}
      >
        <span style={{ display: 'block', fontWeight: 500, marginBottom: '0.35rem' }}>
          {s.yourName}
          <span aria-hidden="true"> *</span>
        </span>
        <SignerNameInput
          ref={nameInputRef}
          value={printedName}
          onValueChange={onPrintedNameChange}
          disabled={submitting}
          required
          placeholder={s.namePlaceholder}
          style={{
            width: '100%',
            maxWidth: 400,
            padding: '0.5rem',
            boxSizing: 'border-box',
            textAlign: 'center',
          }}
        />
      </label>
      )}

      <SignatureTypeOrDrawInput
        ref={padRef}
        mode={lockMode ?? acceptMode}
        onModeChange={(m) => {
          if (lockMode) return
          setAcceptMode(m)
          setFieldHint(null)
        }}
        lockMode={lockMode}
        printedName={printedName}
        placeholderName={s.namePlaceholder}
        disabled={submitting}
        lang={lang ?? (consent?.lang === 'es' ? 'es' : 'en')}
        align="center"
        dateOnOwnLine={dateOnOwnLine}
      />
      {afterSignature ? <div data-sign-missing="copy" tabIndex={-1} style={{ marginTop: '0.9rem', width: '100%', maxWidth: 400 }}>{afterSignature}</div> : null}
      </div>

      {consent ? (
        <EsignConsentLine
          text={consent}
          lead={disclosure}
          disabled={submitting}
          checkbox={{ checked: consented, onChange: (v) => { setConsented(v); setFieldHint(null) } }}
          // Both boxes start at the form's left edge (v2.8294), one over the other. Each row was centred on its
          // own words, so a short line's box sat 30 px right of a long line's.
          checkboxAlign="start"
        />
      ) : (
        <p
          style={{
            fontSize: '0.8rem',
            color: 'var(--text-muted)',
            lineHeight: 1.45,
            marginTop: '1rem',
            marginBottom: '0.5rem',
          }}
        >
          {disclosure}
        </p>
      )}
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-start',
          width: '100%',
        }}
      >
        <label style={SIGN_TICK_ROW} data-sign-tick="agree">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => onAgreedChange(e.target.checked)}
            disabled={submitting}
            style={SIGN_TICK_BOX}
          />
          <span>{agreeLabel}</span>
        </label>
      </div>

      {(formError || fieldHint) ? (
        // Announced (finding 528): the line lands under the press that was held, where a screen reader was told nothing.
        <p role="alert" style={{ color: 'var(--text-red-700)', marginTop: '0.75rem', textAlign: 'center' }}>
          {formError || fieldHint}
        </p>
      ) : null}

      <button
        type="button"
        onClick={() => void handleSubmit()}
        disabled={submitting}
        style={primaryBtnStyle}
      >
        {submitting ? s.submitting : submitLabel}
      </button>
    </section>
  )
}
