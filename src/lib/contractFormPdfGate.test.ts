/**
 * Who may open a signed form's PDF (`open-contract-form-pdf`). The file is the one place a form's whole answers live, a
 * tax number among them. The kernel is `formPdfRefusal`; the second block holds the handler to asking it before it
 * reads the paper, to asking the database's own rule for an estimator, and to handing a link over only once the open is
 * written down. Punch list #403, the owner's calls 10 and 11 of 2026-11-20.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FORM_PDF_REFUSALS, formAsksNoHiddenNumber, formPdfOpener, formPdfRefusal } from '../../supabase/functions/_shared/contractFormPdfGate'

const refused = (error: string) => ({ status: 403, error, code: 'forbidden' })
/** Every fact said yes: the most a caller could be handed. */
const EVERY_YES = { payApprovedMaster: true, estimatorReads: true }

describe('formPdfOpener', () => {
  it('says what each role is to the gate', () => {
    expect(formPdfOpener({ role: 'dev' })).toBe('always')
    expect(formPdfOpener({ role: 'controller' })).toBe('always')
    expect(formPdfOpener({ role: 'master_technician' })).toBe('master')
    expect(formPdfOpener({ role: 'assistant' })).toBe('office')
    expect(formPdfOpener({ role: 'assistant', read_only: true })).toBe('office')
    expect(formPdfOpener({ role: 'estimator' })).toBe('estimator')
    expect(formPdfOpener({ role: 'estimator', is_digital_twin: false })).toBe('estimator')
  })

  it.each(['primary', 'superintendent', 'helpers', 'subcontractor', '', 'ESTIMATOR', 'ASSISTANT'])('is none for the role %j', (role) => {
    expect(formPdfOpener({ role })).toBe('none')
  })

  it('is none for an estimator in training, and leaves the other openers as they were (punch list #403, decision 2)', () => {
    expect(formPdfOpener({ role: 'estimator', read_only: true })).toBe('none')
    expect(formPdfOpener({ role: 'estimator', read_only: false })).toBe('estimator')
    expect(formPdfOpener({ role: 'estimator', read_only: null })).toBe('estimator')
    expect(formPdfOpener({ role: 'dev', read_only: true })).toBe('always')
    expect(formPdfOpener({ role: 'controller', read_only: true })).toBe('always')
    expect(formPdfOpener({ role: 'master_technician', read_only: true })).toBe('master')
  })

  it('is none for a digital twin who is an estimator, and for no account row', () => {
    expect(formPdfOpener({ role: 'estimator', is_digital_twin: true })).toBe('none')
    expect(formPdfOpener({ role: 'assistant', is_digital_twin: true })).toBe('none')
    expect(formPdfOpener(null)).toBe('none')
    expect(formPdfOpener(undefined)).toBe('none')
    expect(formPdfOpener({})).toBe('none')
  })
})

describe('formPdfRefusal', () => {
  it('opens every signed form for a dev and the controller, a signed hours statement among them', () => {
    for (const role of ['dev', 'controller']) {
      expect(formPdfRefusal({ role }, {})).toBeNull()
      expect(formPdfRefusal({ role }, { hoursStatement: true })).toBeNull()
    }
  })

  it('opens every form for a leader only once they are pay-approved, and never a signed hours statement', () => {
    expect(formPdfRefusal({ role: 'master_technician' }, {})).toEqual(refused(FORM_PDF_REFUSALS.hidden))
    expect(formPdfRefusal({ role: 'master_technician' }, { payApprovedMaster: false, estimatorReads: true })).toEqual(refused(FORM_PDF_REFUSALS.hidden))
    expect(formPdfRefusal({ role: 'master_technician' }, { payApprovedMaster: true })).toBeNull()
    expect(formPdfRefusal({ role: 'master_technician' }, { payApprovedMaster: true, hoursStatement: true })).toEqual(refused(FORM_PDF_REFUSALS.hoursStatement))
  })

  it('opens for an estimator only when the database says the paper is an outside company’s', () => {
    expect(formPdfRefusal({ role: 'estimator' }, { estimatorReads: true })).toBeNull()
    expect(formPdfRefusal({ role: 'estimator' }, { estimatorReads: false })).toEqual(refused(FORM_PDF_REFUSALS.estimator))
    expect(formPdfRefusal({ role: 'estimator' }, {})).toEqual(refused(FORM_PDF_REFUSALS.estimator))
    // Being pay-approved is a leader's fact and opens nothing for an estimator.
    expect(formPdfRefusal({ role: 'estimator' }, { payApprovedMaster: true })).toEqual(refused(FORM_PDF_REFUSALS.estimator))
  })

  it('never opens a signed hours statement for an estimator, and names no paper they cannot read', () => {
    expect(formPdfRefusal({ role: 'estimator' }, { estimatorReads: true, hoursStatement: true })).toEqual(refused(FORM_PDF_REFUSALS.hoursStatement))
    expect(formPdfRefusal({ role: 'estimator' }, { estimatorReads: false, hoursStatement: true })).toEqual(refused(FORM_PDF_REFUSALS.estimator))
  })

  it('refuses a digital twin who is an estimator, whatever the facts say', () => {
    expect(formPdfRefusal({ role: 'estimator', is_digital_twin: true }, EVERY_YES)).toEqual(refused(FORM_PDF_REFUSALS.twin))
  })

  it('refuses an estimator in training the signed file, whatever the facts say, in its own words', () => {
    expect(FORM_PDF_REFUSALS.training).toBe('A training account does not open a signed form.')
    expect(formPdfRefusal({ role: 'estimator', read_only: true }, EVERY_YES)).toEqual(refused(FORM_PDF_REFUSALS.training))
    expect(formPdfRefusal({ role: 'estimator', read_only: true }, {})).toEqual(refused(FORM_PDF_REFUSALS.training))
    // A twin in training is told it is a twin: that refusal is the older and the wider.
    expect(formPdfRefusal({ role: 'estimator', is_digital_twin: true, read_only: true }, EVERY_YES)).toEqual(refused(FORM_PDF_REFUSALS.twin))
  })

  it('opens for a training dev, controller and pay-approved leader as before: the refusal is the estimator’s', () => {
    expect(formPdfRefusal({ role: 'dev', read_only: true }, {})).toBeNull()
    expect(formPdfRefusal({ role: 'controller', read_only: true }, {})).toBeNull()
    expect(formPdfRefusal({ role: 'master_technician', read_only: true }, { payApprovedMaster: true })).toBeNull()
  })

  it('refuses a training account on the office’s road, whatever the form asks (punch list #439)', () => {
    // An assistant in training, and a leader in training who is not pay-approved, read the line and not the file.
    for (const role of ['assistant', 'master_technician']) {
      expect(formPdfRefusal({ role, read_only: true }, { noHiddenNumber: true })).toEqual(refused(FORM_PDF_REFUSALS.training))
      expect(formPdfRefusal({ role, read_only: true }, {})).toEqual(refused(FORM_PDF_REFUSALS.training))
      expect(formPdfRefusal({ role, read_only: false }, { noHiddenNumber: true })).toBeNull()
    }
    // A leader's pay approval opens nothing for an assistant, in training or not.
    expect(formPdfRefusal({ role: 'assistant', read_only: true }, EVERY_YES)).toEqual(refused(FORM_PDF_REFUSALS.training))
  })

  it('opens for the office a signed form that asks for no hidden number, and no other (punch list #439)', () => {
    expect(FORM_PDF_REFUSALS.hidden).toBe('This form holds a hidden number. It opens for a dev, the controller or a pay-approved master.')
    for (const caller of [{ role: 'assistant' }, { role: 'master_technician' }]) {
      expect(formPdfRefusal(caller, { noHiddenNumber: true })).toBeNull()
      expect(formPdfRefusal(caller, { noHiddenNumber: false })).toEqual(refused(FORM_PDF_REFUSALS.hidden))
      // Not told is not a yes.
      expect(formPdfRefusal(caller, {})).toEqual(refused(FORM_PDF_REFUSALS.hidden))
      // A signed hours statement is payroll data, whatever its layout asks.
      expect(formPdfRefusal(caller, { noHiddenNumber: true, hoursStatement: true })).toEqual(refused(FORM_PDF_REFUSALS.hoursStatement))
      // An estimator's fact and a leader's fact open nothing for the office.
      expect(formPdfRefusal(caller, { estimatorReads: true })).toEqual(refused(FORM_PDF_REFUSALS.hidden))
    }
    expect(formPdfRefusal({ role: 'assistant' }, { payApprovedMaster: true })).toEqual(refused(FORM_PDF_REFUSALS.hidden))
    // A digital twin is refused whatever its role says.
    expect(formPdfRefusal({ role: 'assistant', is_digital_twin: true }, { noHiddenNumber: true })).toEqual(refused(FORM_PDF_REFUSALS.role))
  })

  it.each(['primary', 'superintendent', 'helpers', 'subcontractor', ''])('refuses the role %j whatever the facts say', (role) => {
    expect(formPdfRefusal({ role }, EVERY_YES)).toEqual(refused(FORM_PDF_REFUSALS.role))
  })

  it('refuses a caller with no account row', () => {
    expect(formPdfRefusal(null, EVERY_YES)).toEqual(refused(FORM_PDF_REFUSALS.role))
    expect(formPdfRefusal(undefined, EVERY_YES)).toEqual(refused(FORM_PDF_REFUSALS.role))
  })
})

describe('formAsksNoHiddenNumber', () => {
  const box = (over: Record<string, unknown> = {}) => ({ id: 'b', type: 'text', party: 'signer', ...over })

  it('is yes for a layout with no box marked sensitive and a row with no hint', () => {
    expect(formAsksNoHiddenNumber({ boxes: [box(), box({ type: 'signature' })] }, null)).toBe(true)
    expect(formAsksNoHiddenNumber({ boxes: [box({ sensitive: false })] }, {})).toBe(true)
    expect(formAsksNoHiddenNumber({ boxes: [] }, undefined)).toBe(true)
  })

  it('is no for a layout with one sensitive box, a W-9’s tax number or a number kept hidden', () => {
    expect(formAsksNoHiddenNumber({ boxes: [box(), box({ sensitive: true })] }, null)).toBe(false)
  })

  it('is no when the signed row keeps a hint of a hidden answer, whatever the layout says today', () => {
    expect(formAsksNoHiddenNumber({ boxes: [box()] }, { tin: '6789' })).toBe(false)
    // Hints in a shape that does not read are no yes either.
    expect(formAsksNoHiddenNumber({ boxes: [box()] }, ['6789'])).toBe(false)
    expect(formAsksNoHiddenNumber({ boxes: [box()] }, 'x')).toBe(false)
  })

  it('is no for a layout that did not read', () => {
    for (const schema of [null, undefined, {}, { boxes: 'x' }, { boxes: [null] }, { boxes: ['text'] }, 'schema']) expect(formAsksNoHiddenNumber(schema, null)).toBe(false)
  })
})

describe('open-contract-form-pdf, the handler', () => {
  const source = readFileSync(resolve(__dirname, '../../supabase/functions/open-contract-form-pdf/index.ts'), 'utf8')
  const at = (needle: string) => {
    const i = source.indexOf(needle)
    expect(i, `the handler holds ${needle}`).toBeGreaterThan(-1)
    return i
  }

  it('asks the gate before it reads the paper as the caller or mints a link', () => {
    const gate = at('formPdfRefusal(caller, facts)')
    const callersRead = source.search(/await userClient\s+\.from\('person_contract_documents'\)/)
    expect(callersRead, 'the handler reads the paper as the caller').toBeGreaterThan(-1)
    expect(gate).toBeLessThan(callersRead)
    expect(gate).toBeLessThan(at('createSignedUrl('))
    // The one read of the paper before the gate is the office's fact, and it asks for two columns alone.
    const before = source.slice(0, gate)
    expect(before.match(/\.from\('person_contract_documents'\)/g)).toHaveLength(1)
    expect(before).toContain("admin.from('person_contract_documents').select('form_template_id, form_hints').eq('id', docId)")
  })

  it('refuses an archived caller before the gate', () => {
    expect(at('refuseArchivedCaller(')).toBeLessThan(at('formPdfRefusal(caller, facts)'))
  })

  it('reads the caller with the service role, by the id the token named, a twin’s mark and training mode among the columns', () => {
    expect(source).toMatch(/admin\.from\('users'\)\.select\('role, is_digital_twin, read_only'\)\.eq\('id', user\.id\)/)
  })

  it('asks the database’s own rule for an estimator, as the caller, and takes only a plain yes', () => {
    expect(source).toMatch(/userClient\.rpc\('estimator_reads_paper', \{ p_paper_id: docId \}\)/)
    expect(source).toContain('facts.estimatorReads = reads === true')
    expect(source).not.toMatch(/admin\.rpc\('estimator_reads_paper'/)
  })

  it('looks for a signed hours statement for a leader, for an estimator and for the office, once each got that far', () => {
    expect(source).toContain("(opener === 'master' && facts.payApprovedMaster) || (opener === 'estimator' && facts.estimatorReads) || (asOffice && facts.noHiddenNumber)")
  })

  it('reads the form’s layout and the row’s hints for the office alone, with the service role, before the gate', () => {
    expect(source).toContain("const asOffice = opener === 'office' || (opener === 'master' && !facts.payApprovedMaster)")
    const read = at(".select('form_template_id, form_hints')")
    expect(at('if (asOffice) {')).toBeLessThan(read)
    expect(read).toBeLessThan(at('formPdfRefusal(caller, facts)'))
    expect(source).toContain('facts.noHiddenNumber = formAsksNoHiddenNumber(')
    // A paper with no layout on file is no yes.
    expect(source).toContain('} else facts.noHiddenNumber = false')
  })

  it('hands the link over only once the open is written down', () => {
    const log = at(".from('contract_form_pdf_opens').insert({ person_contract_document_id: r.id, opened_by: user.id })")
    const answer = at('return json({ ok: true, url: signed.signedUrl')
    expect(log).toBeLessThan(answer)
    const between = source.slice(log, answer)
    expect(between).toMatch(/if \(logErr\) \{[\s\S]*return json\(\{ error: 'Could not open the PDF right now\.' \}, 500\)/)
  })

  it('mints a link that lasts five minutes, from the private bucket', () => {
    expect(source).toContain('const LINK_SECONDS = 300')
    expect(source).toContain("const FORM_PDFS_BUCKET = 'contract-form-pdfs'")
  })
})
