// @vitest-environment jsdom
/**
 * The Contract library's **Secrecy agreement** tick (punch list #439): the office says which papers a secret site can
 * ask its people to sign, in the Add and Edit windows. The tick is one tag on the entry, kept out of the Tags box, and
 * the row says it with a chip. Every name here is made up.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ inserts: [] as Array<Record<string, unknown>>, rpcs: [] as Array<{ name: string; args: Record<string, unknown> }> }))

vi.mock('../../lib/supabase', () => {
  const chain = (row: Record<string, unknown> | null) => {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'order', 'limit', 'is']) b[m] = () => b
    b.single = () => Promise.resolve({ data: row, error: null })
    b.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok)
    return b
  }
  return {
    supabase: {
      from: () => ({
        insert: (p: Record<string, unknown>) => {
          calls.inserts.push(p)
          return chain({ id: 'new-1', updated_at: '2026-11-28T00:00:00Z', canonical_document_url: null, ...p })
        },
        update: () => chain(null),
        delete: () => chain(null),
        select: () => chain(null),
      }),
      rpc: (name: string, args: Record<string, unknown>) => {
        calls.rpcs.push({ name, args })
        return Promise.resolve({ data: null, error: null })
      },
    },
  }
})

import { renderWithProviders, settle } from '../../test/renderSmokeMocks'
import { ContractBookModal, type ContractBookTemplateDocument } from './ContractBookModal'

const PACKET = [{ id: 't1', name: 'ZZ Test papers', sequence_order: 1 } as never]
/** A made-up built paper's id, as a kept paper's tag names it. */
const SOURCE = '7f3a2c1e-9b44-4d0a-8c1f-5e2d6a0b9c13'
const doc = (over: Partial<ContractBookTemplateDocument>): ContractBookTemplateDocument =>
  ({ id: 'd1', template_id: 't1', document_name: 'ZZ Test site rules', sequence_order: 1, book_body_html: '<p>Placeholder words.</p>', book_body_format: 'html', tags: [], canonical_document_url: null, updated_at: '2026-11-20T00:00:00Z', book_version_date: null, audience: 'staff', ...over }) as ContractBookTemplateDocument

const open = (docs: ContractBookTemplateDocument[] = []) => renderWithProviders(<ContractBookModal open embedded onClose={() => {}} templates={PACKET} templateDocuments={docs} onSaved={() => {}} />)
const tick = (which: 'add' | 'edit') => document.querySelector(`[data-secrecy-tick="${which}"] input[type="checkbox"]`) as HTMLInputElement | null
const who = (which: 'add' | 'edit') => document.querySelector(`[data-secrecy-who="${which}"] select`) as HTMLSelectElement | null
const field = (label: string) => screen.getByText(label).parentElement!.querySelector('input, select') as HTMLInputElement

beforeEach(() => {
  calls.inserts.length = 0
  calls.rpcs.length = 0
})
afterEach(() => cleanup())

describe('the Secrecy agreement tick in the Contract library', () => {
  it('Add Contract has the tick, off, with what it is for, and a save with it on writes the tag first', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    expect(tick('add')!.checked).toBe(false)
    const box = document.querySelector('[data-secrecy-tick="add"]') as HTMLElement
    expect(within(box).getByText('Secrecy agreement')).toBeTruthy()
    expect(within(box).getByText('Tick this on a paper a secret site can ask its people to sign.')).toBeTruthy()
    fireEvent.change(field('Document name'), { target: { value: 'ZZ Test site secrecy paper A' } })
    fireEvent.change(field('Tags (comma-separated)'), { target: { value: 'NDA' } })
    fireEvent.click(tick('add')!)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.inserts).toHaveLength(1))
    expect(calls.inserts[0]!.tags).toEqual(['secrecy', 'NDA'])
    expect(calls.inserts[0]!.document_name).toBe('ZZ Test site secrecy paper A')
  })

  it('a save with the tick off writes no such tag, even typed in the Tags box', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    fireEvent.change(field('Document name'), { target: { value: 'ZZ Test handbook' } })
    fireEvent.change(field('Tags (comma-separated)'), { target: { value: 'secrecy, handbook' } })
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.inserts).toHaveLength(1))
    expect(calls.inserts[0]!.tags).toEqual(['handbook'])
  })

  it('is not offered on a customer’s contract', async () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
    expect(tick('add')).toBeTruthy()
    fireEvent.change(field('Audience'), { target: { value: 'customer' } })
    await settle()
    expect(tick('add')).toBeNull()
  })

  it('a ticked paper’s row says Secrecy agreement, and its tag is not drawn as a bare word', () => {
    open([doc({ id: 'd1', document_name: 'ZZ Test site secrecy paper A', tags: ['secrecy', 'NDA'] }), doc({ id: 'd2', document_name: 'ZZ Test site rules', tags: ['rules'] })])
    const chips = document.querySelectorAll('[data-secrecy-chip]')
    expect(chips).toHaveLength(1)
    expect(chips[0]!.textContent).toBe('Secrecy agreement')
    expect(screen.queryByText('secrecy')).toBeNull()
    expect(screen.getByText('NDA')).toBeTruthy()
    expect(screen.getByText('rules')).toBeTruthy()
  })

  it('each row’s presses carry their paper’s name, and the edit form reads Delete…, then Cancel and Save together (findings 419, 420)', async () => {
    open([doc({ id: 'd1', document_name: 'ZZ Test site secrecy paper A', tags: ['secrecy'] }), doc({ id: 'd2', document_name: 'ZZ Test site rules', tags: [] })])
    for (const paper of ['ZZ Test site secrecy paper A', 'ZZ Test site rules']) {
      for (const press of ['Edit', 'View']) expect(screen.getByRole('button', { name: `${press} ${paper}` }).textContent?.trim()).toBe(press)
    }
    fireEvent.click(screen.getByRole('button', { name: 'Edit ZZ Test site rules' }))
    await settle()
    const save = screen.getByRole('button', { name: 'Save' })
    const foot = save.parentElement!.parentElement!
    const order = Array.from(foot.querySelectorAll('button')).map((b) => b.textContent?.trim())
    expect(order.slice(-2)).toEqual(['Cancel', 'Save'])
    if (order.length === 3) {
      expect(order[0]).toBe('Delete…')
      expect(screen.getByRole('button', { name: 'Delete… ZZ Test site rules' })).toBeTruthy()
    }
    expect(save.previousElementSibling?.textContent?.trim()).toBe('Cancel')
  })

  it('a paper drawn once a packet says its packet in each press’s name, and a paper drawn once does not (finding 461)', () => {
    const packets = [{ id: 't1', name: 'ZZ Test papers', sequence_order: 1 } as never, { id: 't2', name: 'ZZ Test onboarding', sequence_order: 2 } as never]
    const docs = [doc({ id: 'd1' }), doc({ id: 'd2', template_id: 't2' }), doc({ id: 'd3', document_name: 'ZZ Test handbook', sequence_order: 2 })]
    renderWithProviders(<ContractBookModal open embedded onClose={() => {}} templates={packets} templateDocuments={docs} onSaved={() => {}} />)
    expect(screen.getByRole('button', { name: 'Edit ZZ Test site rules, in ZZ Test papers' }).textContent?.trim()).toBe('Edit')
    expect(screen.getByRole('button', { name: 'Edit ZZ Test site rules, in ZZ Test onboarding' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'View ZZ Test site rules, in ZZ Test onboarding' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Edit ZZ Test site rules' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Edit ZZ Test handbook' })).toBeTruthy()
  })

  it('Edit opens with the tick as the paper has it and the Tags box without the tag, and unticking saves it off', async () => {
    open([doc({ id: 'd1', document_name: 'ZZ Test site secrecy paper A', tags: ['secrecy', 'NDA'] })])
    fireEvent.click(screen.getByRole('button', { name: /^Edit / }))
    await settle()
    expect(tick('edit')!.checked).toBe(true)
    expect(field('Tags (comma-separated)').value).toBe('NDA')
    fireEvent.click(tick('edit')!)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.rpcs).toHaveLength(1))
    expect(calls.rpcs[0]!.name).toBe('update_contract_book_entry')
    expect(calls.rpcs[0]!.args.p_tags).toEqual(['NDA'])
  })

  it('a kept paper’s row says where its words came from, and draws none of its three tags as a chip', () => {
    open([
      doc({ id: SOURCE, document_name: 'ZZ Test built paper', tags: [] }),
      doc({ id: 'k1', document_name: 'ZZ Test kept paper', tags: ['secrecy', `kept-from:${SOURCE}`, 'kept-revision:4', 'kept-level:Strict', 'site'] }),
    ])
    const words = document.querySelectorAll('[data-kept-words]')
    expect(words).toHaveLength(1)
    expect(words[0]!.textContent).toBe('Made from ZZ Test built paper, revision 4, at Strict.')
    expect(document.body.textContent).not.toContain('kept-from:')
    expect(document.body.textContent).not.toContain('kept-revision:')
    expect(document.body.textContent).not.toContain('kept-level:')
    // The office's own tag is still a chip.
    expect(screen.getByText('site')).toBeTruthy()
  })

  it('Edit on a kept paper opens the Tags box without its three tags, and a save keeps them', async () => {
    open([doc({ id: 'k1', document_name: 'ZZ Test kept paper', tags: ['secrecy', `kept-from:${SOURCE}`, 'kept-revision:4', 'kept-level:Strict', 'site'] })])
    fireEvent.click(screen.getByRole('button', { name: /^Edit / }))
    await settle()
    expect(field('Tags (comma-separated)').value).toBe('site')
    fireEvent.change(field('Tags (comma-separated)'), { target: { value: 'site, kept-revision:9, north' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.rpcs).toHaveLength(1))
    expect(calls.rpcs[0]!.args.p_tags).toEqual(['secrecy', 'site', 'north', `kept-from:${SOURCE}`, 'kept-revision:4', 'kept-level:Strict'])
  })

  it('Edit that changes a kept paper’s words marks it, and its row says so (punch list #451)', async () => {
    const kept = ['secrecy', `kept-from:${SOURCE}`, 'kept-revision:4', 'kept-level:Strict']
    open([doc({ id: 'k1', document_name: 'ZZ Test kept paper', tags: kept })])
    fireEvent.click(screen.getByRole('button', { name: /^Edit / }))
    await settle()
    const body = document.getElementById('contract-book-edit-library-body') as HTMLTextAreaElement
    expect(body.value).toBe('<p>Placeholder words.</p>')
    fireEvent.change(body, { target: { value: '<p>Placeholder words, typed over.</p>' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.rpcs).toHaveLength(1))
    expect(calls.rpcs[0]!.args.p_tags).toEqual([...kept, 'kept-edited:1'])
    cleanup()
    // The row of a marked paper says it in words, and never as a chip.
    open([doc({ id: SOURCE, document_name: 'ZZ Test built paper', tags: [] }), doc({ id: 'k1', document_name: 'ZZ Test kept paper', tags: [...kept, 'kept-edited:1'] })])
    expect(document.querySelector('[data-kept-words]')!.textContent).toBe('Made from ZZ Test built paper, revision 4, at Strict. Its words were changed in the Contract library.')
    expect(document.body.textContent).not.toContain('kept-edited')
  })

  it('Edit that leaves a kept paper’s words alone marks nothing: a new name, a tag and a space are no change', async () => {
    const kept = ['secrecy', `kept-from:${SOURCE}`, 'kept-revision:4', 'kept-level:Strict']
    open([doc({ id: 'k1', document_name: 'ZZ Test kept paper', tags: kept })])
    fireEvent.click(screen.getByRole('button', { name: /^Edit / }))
    await settle()
    fireEvent.change(field('Document name'), { target: { value: 'ZZ Test kept paper, east' } })
    fireEvent.change(field('Tags (comma-separated)'), { target: { value: 'site' } })
    const body = document.getElementById('contract-book-edit-library-body') as HTMLTextAreaElement
    fireEvent.change(body, { target: { value: '  <p>Placeholder   words.</p>\n' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.rpcs).toHaveLength(1))
    expect(calls.rpcs[0]!.args.p_tags).toEqual(['secrecy', 'site', ...kept.slice(1)])
  })

  it('Edit that changes the words of a paper written by hand marks nothing', async () => {
    open([doc({ id: 'd2', document_name: 'ZZ Test site rules', tags: ['rules'] })])
    fireEvent.click(screen.getByRole('button', { name: /^Edit / }))
    await settle()
    fireEvent.change(document.getElementById('contract-book-edit-library-body') as HTMLTextAreaElement, { target: { value: '<p>Other placeholder words.</p>' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.rpcs).toHaveLength(1))
    expect(calls.rpcs[0]!.args.p_tags).toEqual(['rules'])
  })

  it('Edit on an unticked paper ticks it on, and every other tag is kept', async () => {
    open([doc({ id: 'd2', document_name: 'ZZ Test site rules', tags: ['rules'] })])
    fireEvent.click(screen.getByRole('button', { name: /^Edit / }))
    await settle()
    expect(tick('edit')!.checked).toBe(false)
    fireEvent.click(tick('edit')!)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.rpcs).toHaveLength(1))
    expect(calls.rpcs[0]!.args.p_tags).toEqual(['secrecy', 'rules'])
  })

  describe('who signs it, the choice beside the tick (punch list #457, call 11)', () => {
    it('Add Contract offers the choice only once the tick is on, with nothing chosen, and a save writes its tag after the tick’s', async () => {
      open()
      fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
      expect(who('add')).toBeNull()
      fireEvent.change(field('Document name'), { target: { value: 'ZZ Test site secrecy paper B' } })
      fireEvent.change(field('Tags (comma-separated)'), { target: { value: 'NDA' } })
      fireEvent.click(tick('add')!)
      await settle()
      const pick = who('add')!
      expect(pick.value).toBe('')
      expect(Array.from(pick.options).map((o) => o.textContent)).toEqual(['Not said yet', 'Everyone on the team, once', 'Our own people at a site', 'An outside company at a site'])
      expect(screen.getByLabelText('Who signs it')).toBe(pick)
      fireEvent.change(pick, { target: { value: 'everyone' } })
      await settle()
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(calls.inserts).toHaveLength(1))
      expect(calls.inserts[0]!.tags).toEqual(['secrecy', 'secrecy-everyone', 'NDA'])
    })

    it('a choice made and then the tick taken off saves neither tag', async () => {
      open()
      fireEvent.click(screen.getByRole('button', { name: 'Add Contract' }))
      fireEvent.change(field('Document name'), { target: { value: 'ZZ Test site secrecy paper C' } })
      fireEvent.click(tick('add')!)
      await settle()
      fireEvent.change(who('add')!, { target: { value: 'outside' } })
      fireEvent.click(tick('add')!)
      await settle()
      expect(who('add')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(calls.inserts).toHaveLength(1))
      expect(calls.inserts[0]!.tags).toEqual([])
    })

    it('a ticked paper’s row says who signs it, and draws neither tag as a bare word', () => {
      open([doc({ id: 'd1', document_name: 'ZZ Test site secrecy paper A', tags: ['secrecy', 'secrecy-outside-company', 'NDA'] }), doc({ id: 'd2', document_name: 'ZZ Test site secrecy paper B', sequence_order: 2, tags: ['secrecy'] })])
      const chips = document.querySelectorAll('[data-secrecy-who-chip]')
      expect(chips).toHaveLength(1)
      expect(chips[0]!.getAttribute('data-secrecy-who-chip')).toBe('outside')
      expect(chips[0]!.textContent).toBe('An outside company signs it at a site')
      expect(document.querySelectorAll('[data-secrecy-chip]')).toHaveLength(2)
      expect(screen.queryByText('secrecy-outside-company')).toBeNull()
      expect(screen.queryByText('secrecy')).toBeNull()
      expect(screen.getByText('NDA')).toBeTruthy()
    })

    it('Edit opens on the paper’s own choice with the Tags box clear of it, and a new choice saves over the old one', async () => {
      open([doc({ id: 'd1', document_name: 'ZZ Test site secrecy paper A', tags: ['secrecy', 'secrecy-everyone', 'NDA'] })])
      fireEvent.click(screen.getByRole('button', { name: /^Edit / }))
      await settle()
      expect(who('edit')!.value).toBe('everyone')
      expect(field('Tags (comma-separated)').value).toBe('NDA')
      fireEvent.change(who('edit')!, { target: { value: 'own' } })
      await settle()
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(calls.rpcs).toHaveLength(1))
      expect(calls.rpcs[0]!.args.p_tags).toEqual(['secrecy', 'secrecy-own-people', 'NDA'])
    })

    it('Edit on a ticked paper nobody chose for reads Not said yet, and a save that leaves it so writes the tags as they were', async () => {
      open([doc({ id: 'd1', document_name: 'ZZ Test site secrecy paper A', tags: ['secrecy', 'NDA'] })])
      fireEvent.click(screen.getByRole('button', { name: /^Edit / }))
      await settle()
      expect(who('edit')!.value).toBe('')
      fireEvent.change(field('Document name'), { target: { value: 'ZZ Test site secrecy paper A2' } })
      await settle()
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(calls.rpcs).toHaveLength(1))
      expect(calls.rpcs[0]!.args.p_tags).toEqual(['secrecy', 'NDA'])
    })
  })
})
