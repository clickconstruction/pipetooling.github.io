/**
 * The firm's print of a referral packet (punch list #85, item 1): built from the
 * sample matter through the real parser and kernel, so the test reads what the
 * firm would hold — and proves the office's own lines never reach it.
 */
import { describe, expect, it } from 'vitest'
import { sampleLegalPortalResponse } from '../../../supabase/functions/_shared/customerSampleFixtures'
import { buildMatterPacket, parseLegalPortalPayload, portalFeeModel } from './legalPortalPayload'
import { buildFirmPacketPrintHtml } from './legalFirmPacketPrint'
import { firmFeeEntries } from './legalMoney'
import { firmJobRecordWords, legalFirmStageWords } from './legalFirmWords'
import { buildLegalPacketPrintHtml } from './legalPacketPrint'
import { formatLegalMoney } from './legalPacket'
import type { LegalEntryRow } from './legalMatters'

const company = { name: 'Click Plumbing and Electrical', cityLine: 'Kyle, TX', licenseLine: '', phone: '(512) 555-0100', email: 'office@example.com' }

function sample(todayYmd = '2026-10-05') {
  const payload = parseLegalPortalPayload(sampleLegalPortalResponse(company as Parameters<typeof sampleLegalPortalResponse>[0], todayYmd))
  if (!payload) throw new Error('sample did not parse')
  const m = payload.matters[0]
  if (!m) throw new Error('sample has no matter')
  const packet = buildMatterPacket(m, payload.preparedOn, portalFeeModel(payload))
  if (!packet) throw new Error('sample built no packet')
  return { payload, m, packet }
}

function entry(partial: Partial<LegalEntryRow> & Pick<LegalEntryRow, 'kind' | 'body'>): LegalEntryRow {
  return { id: partial.id ?? partial.body, matter_id: 'm', amount: null, occurred_on: '2026-10-01', meta: {}, via_portal: true, created_by: null, acknowledged_at: null, created_at: '2026-10-01T12:00:00Z', ...partial }
}

describe('buildFirmPacketPrintHtml — the sample matter', () => {
  const { payload, m, packet } = sample()
  const html = buildFirmPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: payload.firm.handling_name }, matter: { stage: m.stage, noteToFirm: m.noteToFirm, releasedAt: m.releasedAt, entries: m.entries }, particulars: payload.particulars })

  it('carries what each path nets as a table under the note, with the walk-away line in the firm’s own words (v2.6177)', () => {
    expect(html).toContain('<h3>What each path nets</h3>')
    expect(html).toContain('<b>Collections and trial</b>')
    expect(html).toContain('a settlement nets the office more than a full win at trial')
    expect(html).toContain(`after your ${Math.round(packet.worth.contingencyPct * 100)}%`)
  })
  it('leaves a counsel-only document out of the print and says so (v2.6720, punch list #288)', () => {
    const { payload, m, packet } = sample()
    const docs = m.documents.map((d, i) => (i === 0 ? { ...d, counselOnly: true } : d))
    const html = buildFirmPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: '' }, matter: { stage: m.stage, noteToFirm: m.noteToFirm, releasedAt: m.releasedAt, entries: m.entries, documents: docs, heldDocumentCount: 0 }, particulars: payload.particulars })
    expect(docs.length).toBeGreaterThan(1)
    expect(html).not.toContain(docs[0]!.title)
    expect(html).toContain(docs[1]!.title)
    expect(html).toContain('1 document for counsel alone is on the portal, not in this print.')
    expect(html).toContain(`<td class="num">${docs.length - 1}</td>`)
  })
  it('lists the documents from the office under Section D and letters them as one exhibit (v2.4810)', () => {
    const { payload, m, packet } = sample()
    const html = buildFirmPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: '' }, matter: { stage: m.stage, noteToFirm: m.noteToFirm, releasedAt: m.releasedAt, entries: m.entries, documents: m.documents, heldDocumentCount: m.heldDocumentCount }, particulars: payload.particulars })
    const letter = String.fromCharCode(65 + packet.exhibits.length)
    expect(html).toContain(`<td class="letter">${letter}</td><td>Documents from the office</td><td class="num">2</td>`)
    expect(html).toContain(`<h3>Documents from the office (Exhibit ${letter})</h3>`)
    expect(html).toContain('Billing report')
    expect(html).toContain('The office held back 1 document.')
    const bare = buildFirmPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: '' }, matter: { stage: m.stage, noteToFirm: m.noteToFirm, releasedAt: m.releasedAt, entries: m.entries }, particulars: payload.particulars })
    expect(bare).not.toContain('Documents from the office')
  })

  it('prints the narrative first, labelled, before the exhibits (v2.4812)', () => {
    const { payload, m, packet } = sample()
    const html = buildFirmPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: '' }, matter: { stage: m.stage, noteToFirm: m.noteToFirm, releasedAt: m.releasedAt, entries: m.entries, narrative: m.narrative }, particulars: payload.particulars })
    expect(html).toContain('<h2>Narrative</h2>')
    expect(html).toContain("The office's account of this matter, written by Robin Ortega")
    expect(html.indexOf('<h2>Narrative</h2>')).toBeLessThan(html.indexOf('<h2>Exhibits</h2>'))
    const bare = buildFirmPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: '' }, matter: { stage: m.stage, noteToFirm: m.noteToFirm, releasedAt: m.releasedAt, entries: m.entries }, particulars: payload.particulars })
    expect(bare).not.toContain('<h2>Narrative</h2>')
  })

  it('says where to file, in one paragraph after the money (v2.4764)', () => {
    const { payload, m, packet } = sample()
    const html = buildFirmPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: '' }, matter: { stage: m.stage, noteToFirm: m.noteToFirm, releasedAt: m.releasedAt, entries: m.entries }, particulars: payload.particulars })
    expect(html).toContain('<h3>Where to file</h3>')
    expect(html).toContain('is within the justice court limit')
    expect(html).toContain('Where the work was done: Hays County · Justice Court, Precinct 2')
    expect(html).toContain('district court in Hays County')
    expect(html.indexOf('<h3>Where to file</h3>')).toBeLessThan(html.indexOf('<h3>Property record</h3>'))
  })

  it('the letterhead carries who the firm calls (v2.4755)', () => {
    const { payload, m, packet } = sample()
    const html = buildFirmPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: payload.firm.handling_name ?? '' }, matter: { stage: m.stage, noteToFirm: m.noteToFirm, releasedAt: m.releasedAt, entries: m.entries }, particulars: payload.particulars, officeContacts: payload.officeContacts })
    expect(html).toContain('Reach the office: (512) 555-0100, ask for Robin or Dana<br>Controller Morgan Ellis (512) 555-0142')
    const bare = buildFirmPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: '' }, matter: { stage: m.stage, noteToFirm: m.noteToFirm, releasedAt: m.releasedAt, entries: m.entries }, particulars: payload.particulars })
    expect(bare).not.toContain('Reach the office')
  })

  it('is addressed to the firm and says the matter, the stage and the demand', () => {
    expect(html).toContain('Referral packet')
    expect(html).toContain(`prepared 2026-10-05 for ${payload.firm.name.replace("&", "&amp;")}`)
    expect(html).toContain(payload.firm.handling_name)
    expect(html).toContain('Brazos Ridge Contracting')
    expect(html).toContain('Balance owed')
    expect(html).toContain('Fees and costs to date')
    expect(html).toContain('Demand as of 2026-10-05')
    // v2.6696 (punch list #171): the demand reads the claim — the $14,400 balance plus the $1,840 of retainage the sample job holds that no bill asks for — plus the firm's $450 fee.
    expect(html).toContain('$16,690.00')
    expect(html).toContain('<span class="muted">The claim</span><span>$16,240.00</span>')
    // Section A prints the claim's table, the office's rows marked as filling in, under the jobs and above the statement.
    expect(html).toContain('<h3>The claim</h3>')
    expect(html).toContain('<b>Open bills</b> <span class="muted">fills in</span>')
    expect(html).toContain('<b>Retainage held</b> <span class="muted">fills in</span>')
    expect(html).toContain('<b>The claim</b></td><td class="num"><b>$16,240.00</b>')
    expect(html.indexOf('<h3>The claim</h3>')).toBeGreaterThan(html.indexOf('<h3>Jobs in this account</h3>'))
    expect(html.indexOf('<h3>The claim</h3>')).toBeLessThan(html.indexOf('<h3>Statement of account</h3>'))
  })

  it('carries none of the office packet’s own lines', () => {
    for (const officeOnly of ['Before release', 'not worth it', 'marginal', 'worth it', 'nothing held back', 'held back by the office', 'Check the current agreement and billing records', 'Theory']) {
      expect(html, officeOnly).not.toContain(officeOnly)
    }
    // …which the office packet does print for the same matter.
    const office = buildLegalPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: company.name })
    expect(office).toContain('Before release')
    expect(office).toContain('Check the current agreement and billing records')
  })

  it('prints the firm’s own fee with a total, and the office note', () => {
    expect(html).toContain('Demand letter on firm letterhead')
    expect(html).toContain('$450.00')
    expect(html).toContain('From the office:')
    expect(html).toContain(m.noteToFirm.slice(0, 30))
  })

  it('runs a balance down the statement and signs a payment before the dollar', () => {
    expect(html).toContain('$14,400.00')
    expect(html).toContain('−$4,000.00')
    expect(html).not.toContain('$-4,000.00')
    expect(html).toContain('Balance owed')
  })

  it('letters the exhibits with where each one sits', () => {
    expect(html).toContain('A · Statement of account')
    expect(html).toContain('B · Agreements')
    expect(html).toContain('C · Record of contact')
    expect(html).toContain('D · Field evidence')
  })

  it('ends with the company’s particulars for filing', () => {
    expect(html).toContain('Legal entity')
    expect(html).toContain('Custodian of records')
    expect(html).toContain('Registered agent')
    expect(html).toContain("business records as of 2026-10-05")
  })

  it('says how many entries the office held back, and nothing when none are (#85 item 29)', () => {
    const opts = { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: payload.firm.handling_name }, particulars: payload.particulars }
    const held = buildFirmPacketPrintHtml(packet, { ...opts, matter: { stage: m.stage, noteToFirm: m.noteToFirm, releasedAt: m.releasedAt, entries: m.entries, heldCount: 2 } })
    expect(held).toContain('2 entries held back by the office.')
    expect(html).not.toMatch(/held back by the office|nothing held back/)
  })
})

describe('firmFeeEntries', () => {
  it('keeps the firm’s fees and costs and drops the office’s contingency row', () => {
    const rows = [
      entry({ kind: 'fee', body: 'Demand letter', amount: 450 }),
      entry({ kind: 'cost', body: 'Filing', amount: 350 }),
      entry({ kind: 'cost', body: 'Contingency 33% of $4,000.00', amount: 1320, via_portal: false }),
      entry({ kind: 'cost', body: 'Tagged', amount: 10, via_portal: false, meta: { contingency: true } }),
      entry({ kind: 'payment_received', body: 'Check 1001', amount: 4000 }),
      entry({ kind: 'cost', body: 'Typed 3,500 for 350', amount: 3500, voided_at: '2026-10-05T15:00:00Z', void_reason: 'typo' }),
    ]
    expect(firmFeeEntries(rows).map((e) => e.body)).toEqual(['Demand letter', 'Filing'])
  })
})

describe('firmJobRecordWords and legalFirmStageWords', () => {
  it('words a job the same on paper as on the screen: one kernel, no parse of the desk’s strings', () => {
    const { payload, m, packet } = sample()
    const html = buildFirmPacketPrintHtml(packet, { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: payload.firm.handling_name }, matter: { stage: m.stage, noteToFirm: m.noteToFirm, releasedAt: m.releasedAt, entries: m.entries }, particulars: payload.particulars })
    const job = packet.account.jobs[0]
    if (!job) throw new Error('sample has no job')
    expect(html).toContain(firmJobRecordWords(job).replace(/&/g, '&amp;'))
    expect(html).not.toMatch(/crew on site|sworn account/)
  })
  it('names the stage in the firm’s words', () => {
    expect(legalFirmStageWords('referred')).toBe('referred')
    expect(legalFirmStageWords('suit')).toBe('suit filed')
    expect(legalFirmStageWords('pulled')).toBe('referral withdrawn')
  })
})

describe('formatLegalMoney', () => {
  it('puts the sign before the dollar', () => {
    expect(formatLegalMoney(-4000)).toBe('−$4,000.00')
    expect(formatLegalMoney(0)).toBe('$0.00')
    expect(formatLegalMoney(-0.001)).toBe('$0.00')
    expect(formatLegalMoney(1234.5)).toBe('$1,234.50')
  })
})

describe('a settlement-only line in the firm’s print (v2.6697, punch list #171)', () => {
  it('is left off the table and out of the demand, with one sentence in its place', () => {
    const { payload, m, packet } = sample()
    const lines = [
      { id: 'l1', kind: 'materials' as const, title: 'Materials left on site', amount: 5310, basis: 'contract ¶ 9', documentId: null, documentTitle: '', settlementOnly: false },
      { id: 'l2', kind: 'fees' as const, title: 'Fee waiver', amount: 400, basis: '', documentId: null, documentTitle: '', settlementOnly: true },
    ]
    const worth = { ...packet.worth, claimLines: lines, claimTyped: 5310, claimSettlementOnly: 400, claim: packet.worth.claim + 5310, claimSettlement: packet.worth.claim + 5710 }
    const html = buildFirmPacketPrintHtml({ ...packet, worth }, { preparedOn: payload.preparedOn, companyName: company.name, firm: { name: payload.firm.name, handling: '' }, matter: { stage: m.stage, noteToFirm: '', releasedAt: m.releasedAt, entries: m.entries }, particulars: payload.particulars })
    expect(html).toContain('<b>Materials left on site</b>')
    expect(html).not.toContain('Fee waiver')
    expect(html).toContain('One line, $400.00, is marked settlement only and left off this table.')
    // The demand: the claim as demanded ($16,240 + $5,310) plus the firm's $450 fee; the $400 never enters it.
    expect(html).toContain('$22,000.00')
  })
})
