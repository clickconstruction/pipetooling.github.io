import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  JOB_ACTIVITY_EVENT_RENDER,
  bucketForEvent,
  eventRenderMeta,
  type JobActivityEventType,
} from './jobActivityEvent'

const ALL_TYPES: JobActivityEventType[] = [
  'status_change',
  'payment_added',
  'payment_removed',
  'invoice_created',
  'invoice_billed',
  'invoice_sent',
  'invoice_write_down',
  'invoice_stripe_email_sent',
  'crew_added',
  'crew_removed',
  'material_added',
  'fixture_added',
  'field_edited',
  'job_combined',
  'job_separated',
  'collections_change',
  'completeness_marked',
  'progress_updated',
  'lien_release_issued',
  'lien_release_signature_requested',
  'lien_release_signed',
  'lien_release_sent',
  'lien_release_voided',
  'contract_sent',
  'contract_viewed',
  'contract_signed',
  'contract_voided',
  'contract_shared',
  'contract_reminded',
  'demand_letter_sent',
  'lien_notice_sent',
  'lien_courtesy_sent',
  'lien_notice_closed_paid',
  'lien_path_change',
  'invoice_resent',
  'sub_stage_change',
  'sub_progress',
  'job_auto_created_from_estimate',
  'job_renamed_from_work',
  'job_created',
  'discount_added',
  'discount_changed',
  'discount_removed',
  'trip_line_added',
  'payment_promise',
  'running_late',
  'hazmat_fee_edited',
  'hazmat_fee_voided',
  'hazmat_fee_deleted',
  'hazmat_notice_emailed',
  'build_wait_marked',
  'build_wait_lifted',
  'gc_levels_kept',
  'gc_levels_kept_on_word',
  'gc_levels_declined',
  'gc_levels_word_right',
  'gc_levels_word_denied',
]

describe('JOB_ACTIVITY_EVENT_RENDER', () => {
  it('has render meta for every event type with a non-empty tag and valid bucket', () => {
    for (const t of ALL_TYPES) {
      const meta = eventRenderMeta(t)
      expect(meta, `missing render meta for ${t}`).toBeTruthy()
      expect(meta.tag.length).toBeGreaterThan(0)
      expect(['status', 'billing', 'crew', 'other']).toContain(meta.bucket)
      expect(meta.tagColor).toMatch(/^(#|var\()/)
      expect(meta.borderColor).toMatch(/^(#|var\()/)
    }
  })

  it('has no extra keys beyond the known event types', () => {
    expect(Object.keys(JOB_ACTIVITY_EVENT_RENDER).sort()).toEqual([...ALL_TYPES].sort())
  })

  it('buckets payments/invoices as billing, status as status, crew as crew', () => {
    expect(bucketForEvent('status_change')).toBe('status')
    expect(bucketForEvent('payment_added')).toBe('billing')
    expect(bucketForEvent('invoice_sent')).toBe('billing')
    expect(bucketForEvent('crew_added')).toBe('crew')
    expect(bucketForEvent('field_edited')).toBe('other')
    expect(bucketForEvent('collections_change')).toBe('billing')
    expect(bucketForEvent('completeness_marked')).toBe('status')
    expect(bucketForEvent('progress_updated')).toBe('status')
    expect(bucketForEvent('lien_release_issued')).toBe('billing')
    expect(bucketForEvent('lien_release_signed')).toBe('billing')
    expect(bucketForEvent('job_created')).toBe('status')
    expect(eventRenderMeta('job_created').tag).toBe('Opened')
  })

  it('files the customer sends of v2.5636 under Billing with their own tags', () => {
    expect(bucketForEvent('contract_reminded')).toBe('billing')
    expect(bucketForEvent('demand_letter_sent')).toBe('billing')
    expect(bucketForEvent('lien_notice_sent')).toBe('billing')
    expect(bucketForEvent('invoice_resent')).toBe('billing')
    expect(eventRenderMeta('contract_reminded').tag).toBe('Contract')
    expect(eventRenderMeta('demand_letter_sent').tag).toBe('Demand')
    expect(eventRenderMeta('lien_notice_sent').tag).toBe('Lien notice')
    expect(eventRenderMeta('invoice_resent').tag).toBe('Resent')
  })
})

describe('a lien notice closed because the job was paid (v2.7359)', () => {
  it('shows under Billing as ours, in grey, and is the type the migration writes, word for word', async () => {
    expect(eventRenderMeta('lien_notice_closed_paid')).toMatchObject({ tag: 'Lien notice', bucket: 'billing' })
    expect(eventRenderMeta('lien_notice_closed_paid').tagColor).toBe(eventRenderMeta('field_edited').tagColor)
    const { isCustomerEvent } = await import('./jobActivityEvent')
    expect(isCustomerEvent('lien_notice_closed_paid')).toBe(false)
    const sql = readFileSync(resolve(__dirname, '../..', 'supabase/migrations/20261115233000_lien_closed_paid_to_activity.sql'), 'utf8')
    const written = [...new Set([...sql.matchAll(/'(lien_notice_[a-z_]+)'/g)].map((m) => m[1]!))]
    expect(written).toEqual(['lien_notice_closed_paid'])
    // The record the trigger reads is the one the run's press keeps on the item.
    expect(sql).toContain("it.fields -> 'runClosedPaid'")
    for (const key of ['at', 'byName', 'printedAt', 'paperClaim']) expect(sql, key).toContain(`v_rec ->> '${key}'`)
  })
})

describe('a job taken off the lien path, or put back (v2.7504)', () => {
  it('shows under Billing as ours, and is the type the migration writes, word for word', async () => {
    expect(eventRenderMeta('lien_path_change')).toMatchObject({ tag: 'Lien path', bucket: 'billing' })
    const { isCustomerEvent } = await import('./jobActivityEvent')
    expect(isCustomerEvent('lien_path_change')).toBe(false)
    const sql = readFileSync(resolve(__dirname, '../..', 'supabase/migrations/20261117080000_job_lien_path_answer.sql'), 'utf8')
    const written = [...new Set([...sql.matchAll(/'(lien_path_[a-z_]+)',\n/g)].map((m) => m[1]!))]
    expect(written).toEqual(['lien_path_change'])
    expect(sql).toContain("'Taken off the lien path — '")
    expect(sql).toContain("'Put back on the lien path — '")
  })
})

describe('the hazmat fee and its notice (v2.5635)', () => {
  it('shows the fee’s edit, void and delete and the notice email under Billing', () => {
    expect(eventRenderMeta('hazmat_notice_emailed')).toMatchObject({ tag: 'Emailed', bucket: 'billing' })
    expect(eventRenderMeta('hazmat_notice_emailed').tagColor).toBe(eventRenderMeta('invoice_stripe_email_sent').tagColor)
    expect(eventRenderMeta('hazmat_fee_edited')).toMatchObject({ tag: 'Hazmat', bucket: 'billing' })
    expect(eventRenderMeta('hazmat_fee_voided')).toMatchObject({ tag: 'Hazmat', bucket: 'billing' })
    expect(eventRenderMeta('hazmat_fee_deleted')).toMatchObject({ tag: 'Hazmat', bucket: 'billing' })
  })

  it('knows every type an answer to a GC’s levels writes, word for word (punch list #456, step 5)', () => {
    const root = resolve(__dirname, '../..')
    const sql = readFileSync(resolve(root, 'supabase/migrations/20261130080000_job_paper_levels_on_their_word.sql'), 'utf8')
    const written = [...sql.matchAll(/'(gc_levels_[a-z_]+)'/g)].map((m) => m[1]!)
    expect([...new Set(written)].sort()).toEqual(['gc_levels_declined', 'gc_levels_kept', 'gc_levels_kept_on_word', 'gc_levels_word_denied', 'gc_levels_word_right'])
    for (const t of written) expect(JOB_ACTIVITY_EVENT_RENDER, t).toHaveProperty(t)
    expect(eventRenderMeta('gc_levels_kept_on_word')).toMatchObject({ tag: 'Papers', bucket: 'other' })
    expect(bucketForEvent('gc_levels_word_denied')).toBe('other')
  })

  it('knows the two types a Build job’s wait writes, word for word, and reads them with the status changes (v2.8723)', () => {
    const root = resolve(__dirname, '../..')
    const sql = readFileSync(resolve(root, 'supabase/migrations/20261127074500_job_build_waits.sql'), 'utf8')
    const written = [...sql.matchAll(/'(build_wait_[a-z]+)'/g)].map((m) => m[1]!)
    expect([...new Set(written)].sort()).toEqual(['build_wait_lifted', 'build_wait_marked'])
    for (const t of written) expect(JOB_ACTIVITY_EVENT_RENDER, t).toHaveProperty(t)
    expect(eventRenderMeta('build_wait_marked')).toMatchObject({ tag: 'Waits', bucket: 'status' })
    expect(eventRenderMeta('build_wait_lifted')).toMatchObject({ tag: 'Waits', bucket: 'status' })
    expect(bucketForEvent('build_wait_marked')).toBe('status')
  })

  it('knows every type the notice email and the fee’s RPCs write, word for word', () => {
    const root = resolve(__dirname, '../..')
    const edge = readFileSync(resolve(root, 'supabase/functions/send-hazmat-notice-email/index.ts'), 'utf8')
    const sql = readFileSync(resolve(root, 'supabase/migrations/20260728025542_hazmat_fee_edit_void_delete.sql'), 'utf8')
    const written = [...edge.matchAll(/event_type: '([a-z_]+)'/g), ...sql.matchAll(/'(hazmat_fee_[a-z]+)'/g)].map((m) => m[1]!)
    expect([...new Set(written)].sort()).toEqual(['hazmat_fee_deleted', 'hazmat_fee_edited', 'hazmat_fee_voided', 'hazmat_notice_emailed'])
    for (const t of written) expect(JOB_ACTIVITY_EVENT_RENDER, t).toHaveProperty(t)
  })
})

describe('CUSTOMER_EVENT_TYPES (v2.6690, punch list #125)', () => {
  it('holds what the customer got or did, every one of them a Billing event, and leaves ours out', async () => {
    const { CUSTOMER_EVENT_TYPES, isCustomerEvent } = await import('./jobActivityEvent')
    for (const t of CUSTOMER_EVENT_TYPES) expect(bucketForEvent(t)).toBe('billing')
    for (const t of ['invoice_sent', 'invoice_stripe_email_sent', 'invoice_resent', 'contract_sent', 'contract_shared', 'contract_viewed', 'contract_signed', 'lien_release_signature_requested', 'lien_release_sent', 'demand_letter_sent', 'lien_notice_sent', 'lien_courtesy_sent', 'hazmat_notice_emailed', 'payment_promise'] as const) {
      expect(isCustomerEvent(t)).toBe(true)
    }
    for (const t of ['invoice_created', 'invoice_billed', 'contract_voided', 'contract_reminded', 'lien_release_issued', 'lien_release_signed', 'lien_release_voided', 'payment_added', 'status_change', 'crew_added'] as const) {
      expect(isCustomerEvent(t)).toBe(false)
    }
  })
})
