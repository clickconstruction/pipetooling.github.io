import { useEffect, useState, type CSSProperties } from 'react'
import { supabase } from '../../../lib/supabase'
import { createFormTemplate, type FormTemplateRow } from '../../../lib/forms/formTemplateRepo'
import { PAPER_FORM_ASKS, buildPaperForm, paperFormRefusal, type PaperFormAsk } from '../../../lib/forms/paperToForm'
import { listWordedPapers, type WordedPaper } from '../../../lib/forms/paperToFormIo'
import { paperParagraphs } from '../../../../supabase/functions/_shared/personPaperPdf'
import type { PdfLibLike } from '../../../../supabase/functions/_shared/jobContractPdf'
import { formatErrorMessage } from '../../../utils/errorHandling'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../../lib/deadPress'

/**
 * **New form from a paper's words** (punch list #452): pick a paper of words from the Contract library, say what its
 * signer is asked about themselves, and the studio draws the words onto pages with a line and a box for each. The form
 * opens with its fields placed. The paper in the library is not changed.
 */

const COMPANY_KEY = 'pt.formStudio.paperCompany'

function rememberedCompany(): string {
  try {
    return localStorage.getItem(COMPANY_KEY) ?? ''
  } catch {
    return ''
  }
}

const lbl: CSSProperties = { fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block' }
const inp: CSSProperties = { display: 'block', width: '100%', boxSizing: 'border-box', padding: '0.35rem 0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, fontSize: '0.8125rem', fontFamily: 'inherit', background: 'var(--surface)', color: 'var(--text-strong)', marginTop: '0.2rem' }

export function FormFromWordsPanel({ onCreated }: { onCreated: (row: FormTemplateRow, pdf: ArrayBuffer) => void }) {
  const [papers, setPapers] = useState<WordedPaper[] | null>(null)
  const [paperId, setPaperId] = useState('')
  const [name, setName] = useState('')
  const [company, setCompany] = useState(rememberedCompany)
  const [asks, setAsks] = useState<Set<PaperFormAsk>>(() => new Set(PAPER_FORM_ASKS.filter((a) => a.on).map((a) => a.id)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    listWordedPapers().then(
      (rows) => !cancelled && setPapers(rows),
      (e) => !cancelled && (setPapers([]), setError(formatErrorMessage(e, 'The Contract library did not read.'))),
    )
    return () => {
      cancelled = true
    }
  }, [])

  const paper = papers?.find((p) => p.id === paperId) ?? null
  const paragraphs = paper ? paperParagraphs({ signing_body_html: paper.body, signing_body_format: paper.format }) : []
  const refusal = !paper ? 'Pick a paper.' : paperFormRefusal({ title: name, company, paragraphs })

  async function create() {
    if (!paper || refusal || busy) return
    setBusy(true)
    setError(null)
    try {
      const lib = (await import('pdf-lib')) as unknown as PdfLibLike
      const made = await buildPaperForm(lib, { title: name.trim(), company: company.trim(), paragraphs, asks: PAPER_FORM_ASKS.filter((a) => asks.has(a.id)).map((a) => a.id) })
      const pdf = made.bytes.buffer.slice(made.bytes.byteOffset, made.bytes.byteOffset + made.bytes.byteLength) as ArrayBuffer
      const { data: sess } = await supabase.auth.getSession()
      const row = await createFormTemplate({ name: name.trim(), revisionLabel: `From the words of ${paper.name}`, docType: 'agreement', pdf, schema: made.schema, createdBy: sess.session?.user.id ?? null })
      try {
        localStorage.setItem(COMPANY_KEY, company.trim())
      } catch {
        /* a browser that keeps nothing still made the form */
      }
      onCreated(row, pdf)
    } catch (e) {
      setError(formatErrorMessage(e, 'The form was not made.'))
    } finally {
      setBusy(false)
    }
  }

  const dead = Boolean(refusal) || busy
  return (
    <div data-testid="form-from-words" style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '0.75rem 0.9rem', background: 'var(--surface)', display: 'grid', gap: '0.6rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.6rem', alignItems: 'end' }}>
        <label style={lbl}>
          Paper
          <select
            style={inp}
            value={paperId}
            onChange={(e) => {
              const next = papers?.find((p) => p.id === e.target.value) ?? null
              setPaperId(e.target.value)
              // The form starts with the paper's name. A name the person typed is theirs and stays.
              if (next && (!name.trim() || name === paper?.name)) setName(next.name)
            }}
          >
            <option value="">{papers == null ? 'Reading the Contract library…' : papers.length === 0 ? 'No paper of words is in the Contract library yet' : 'Pick a paper of words'}</option>
            {(papers ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label style={lbl}>
          Form name
          <input style={inp} value={name} onChange={(e) => setName(e.target.value)} placeholder="Vendor secrecy agreement" />
        </label>
        <label style={lbl}>
          Our name on the paper
          <input style={inp} value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Our company’s name" />
        </label>
      </div>
      <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
        <legend style={{ ...lbl, padding: 0 }}>What the signer is asked about themselves</legend>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem 1rem', marginTop: '0.3rem', fontSize: '0.8125rem' }}>
          {PAPER_FORM_ASKS.map((a) => (
            <label key={a.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={asks.has(a.id)}
                onChange={(e) =>
                  setAsks((prev) => {
                    const next = new Set(prev)
                    if (e.target.checked) next.add(a.id)
                    else next.delete(a.id)
                    return next
                  })
                }
              />
              {a.label}
            </label>
          ))}
        </div>
        <p style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>A signature and its date are always asked. You can add, move or take off any field once the form is open.</p>
      </fieldset>
      {paper ? (
        <p data-words-count style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          {paragraphs.length === 0 ? 'This paper has no words of its own.' : `${paragraphs.length} ${paragraphs.length === 1 ? 'paragraph' : 'paragraphs'} will be drawn. The paper in the library is not changed.`}
        </p>
      ) : null}
      {error ? (
        <p role="alert" style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-red-700)' }}>
          {error}
        </p>
      ) : null}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {refusal && paper ? <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{refusal}</span> : null}
        <button
          type="button"
          onClick={() => void create()}
          disabled={dead}
          style={{ padding: '0.35rem 0.8rem', fontSize: '0.8125rem', fontWeight: 700, borderRadius: 4, border: '1px solid transparent', fontFamily: 'inherit', cursor: dead ? 'not-allowed' : 'pointer', background: dead ? DEAD_PRESS_FILL : '#2563eb', color: dead ? DEAD_PRESS_TEXT : '#fff' }}
        >
          {busy ? 'Drawing the form…' : 'Make the form and open it'}
        </button>
      </div>
    </div>
  )
}
