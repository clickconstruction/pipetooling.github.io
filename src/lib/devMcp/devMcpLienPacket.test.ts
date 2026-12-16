import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { checkLienInput, lienPacketReply, lienPacketTools } from '../../../supabase/functions/_shared/devMcpLienPacket'
import { lienFieldsHash } from '../../../supabase/functions/_shared/lienFieldsHash'

const gc = { id: 'gc', name: 'Fern Builders', address: 'Fern box', email: 'office@fern.example' }
const property = { id: 'p', owner_name: 'April Fern', owner_mailing_address: 'April box', property_kind: 'residential' }
const fields = {
  notice: { claimAmount: '75.00', originalContractorName: gc.name, claimantName: 'ZZ Test Company', homesteadStatement: true },
  gcEmail: 'desk@fern.example',
}
const owner = { name: 'Maple Grove', address: 'Maple box' }
const item = { id: 'i', status: 'drafted', months: ['2026-05'], kind: 'notice_53_056', fields, cover_note: true }
const world = {
  job: { id: 'j', job_address: 'ZZ Test Cottage', lien_retainage_held: 15 },
  gc,
  property,
  item,
  billed_open: 50,
  invoices: [
    { id: 'bill', status: 'billed', amount: 80, payable: true },
    { id: 'closed', amount: 4, status: 'paid' },
  ],
  payments: [{ invoice_id: 'bill', amount: 30 }],
}

describe('Developer notice review', () => {
  it('exposes all six only on the dev dispatcher and refuses missing hashes', () => {
    expect(lienPacketTools.map((t) => t.name).sort()).toEqual([
      'apply_lien_recipients',
      'apply_property_verification',
      'get_lien_recipients',
      'plan_lien_recipients',
      'plan_property_verification',
      'preview_lien_packet',
    ])
    for (const t of lienPacketTools.filter((t) => t.name.startsWith('apply_')))
      expect(() => checkLienInput(t.name, {})).toThrow('plan_hash')
    const server = readFileSync('supabase/functions/dev-mcp/index.ts', 'utf8')
    expect(server).toContain('...lienPacketTools,')
    expect(server).toContain('if (isLienPacketTool(verb)) return finish(refused')
    expect(server).toContain('if (isLienPacketTool(name)) return { restricted: true }')
  })
  it('reports the prior job override, notice-specific replacement and unchanged courtesy address', () => {
    const response = lienPacketReply('plan_lien_recipients', {
      ...world,
      owner: { owner_name: 'Jade', mailing_address: 'Jade box' },
      after: { owner },
    })
    expect(response.recipients).toMatchObject([
      { source: 'job_override', name: 'Jade' },
      { email: fields.gcEmail, courtesy: true },
    ])
    expect(response.proposed).toMatchObject([
      { ...owner, source: 'notice', mandatory: true },
      { name: gc.name, mandatory: true },
    ])
    expect(lienFieldsHash(fields)).not.toBe(lienFieldsHash({ ...fields, noticeRecipients: { owner } }))
  })
  it('compares the stored claim, printed form, approval destinations and bills without changing the input', () => {
    const input = {
      ...world,
      item: { ...item, fields: { ...fields, noticeRecipients: { owner } } },
      approval: { ...world, fields, months: item.months, cover_note: true },
      printed: { id: 'copy', paper: { fields: { claimAmount: '90.00' }, itemIds: ['i'] } },
    }
    const before = JSON.stringify(input)
    const reply = lienPacketReply('preview_lien_packet', input)
    expect(reply.amounts).toMatchObject({ parted: { nowClaim: 50, paperClaim: 75 } })
    expect(reply.bills).toMatchObject([{ id: 'bill', open: 50 }])
    expect(reply.copies).toMatchObject([
      { pages: ['cover letter', 'notice_53_056', 'pay codes', 'bill'] },
      { pages: ['notice_53_056', 'bill'] },
    ])
    expect(reply.cover_letter).toContain('$75.00')
    expect(reply.drift).toMatchObject({
      printed: { destinations: null, form: expect.arrayContaining([{ field: 'claimAmount', before: '90.00', after: '75.00' }]) },
      approved: {
        destinations: expect.arrayContaining([
          expect.objectContaining({
            role: 'owner',
            changes: expect.arrayContaining([{ field: 'name', before: 'April Fern', after: owner.name }]),
          }),
        ]),
      },
    })
    expect(JSON.stringify(input)).toBe(before)
  })
  it('uses the retainage figure and never inherits an old courtesy email on replacement', () => {
    const reply = lienPacketReply('preview_lien_packet', {
      ...world,
      item: { ...item, kind: 'retainage_53_057', fields: { ...fields, noticeRecipients: { original_contractor: owner } } },
    })
    expect(reply.amounts).toMatchObject({ current: { claimAmount: '15.00' } })
    expect(reply.recipients).toMatchObject([{ name: property.owner_name }, { email: '', courtesy: false }])
    expect(reply.cover_letter).toContain('Retainage')
  })
  it('surfaces conflicting facts and affected jobs with independent owners', () => {
    expect(
      lienPacketReply('plan_property_verification', {
        ...world,
        affected_jobs: [{ id: 'k', override: { owner_name: 'Ivy' } }],
        before: { parcel_id: 'old' },
        after: { parcel_id: 'new' },
      }),
    ).toMatchObject({
      conflicts: [{ field: 'parcel_id', before: 'old', after: 'new' }],
      jobs_with_owner_overrides: ['k'],
    })
  })
})
