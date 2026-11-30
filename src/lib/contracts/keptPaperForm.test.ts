/**
 * **Keep it, ready to send** (punch list #451, part 3): the form's name, its tags, what holds it and what is said
 * after. Every name is made up.
 */
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { bookEntryForForm } from '../forms/formStudioState'
import { KEPT_FORM_ASKS, KEPT_FORM_WORDS, keptFormFailedWords, keptFormName, keptFormRefusal, keptFormTags, keptFormToast } from './keptPaperForm'
import { isSecrecyPaper } from './secrecyTag'

describe('the form made from a kept paper', () => {
  it('is named for its paper, and a name the library holds gets a number', () => {
    expect(keptFormName(' Site Secrecy Agreement (sample), Standard, kept Nov 29 ')).toBe('Site Secrecy Agreement (sample), Standard, kept Nov 29 (form)')
    expect(keptFormName('Sample paper', ['sample paper (FORM)'])).toBe('Sample paper (form 2)')
    expect(keptFormName('Sample paper', ['Sample paper (form)', 'Sample paper (form 2)'])).toBe('Sample paper (form 3)')
  })

  it('carries the paper’s own tags, so it is a secrecy agreement too and says where its words came from', () => {
    const tags = keptFormTags(['secrecy', 'kept-from:3f0c2a44-1111-4222-8333-444455556666', 'kept-revision:3', 'kept-level:Standard', 'kept-changed:1', ' ', 'Form'])
    expect(tags).toEqual(['secrecy', 'kept-from:3f0c2a44-1111-4222-8333-444455556666', 'kept-revision:3', 'kept-level:Standard', 'kept-changed:1'])
    // Through the studio's own entry: `form` first, each tag once.
    const entry = bookEntryForForm({ formTemplateId: 'f1', packetTemplateId: 'pk1', documentName: ' Sample paper (form) ', audience: 'sub', sequenceOrder: 4, versionDate: null, tags: ['form', ...tags] })
    expect(entry.tags).toEqual(['form', ...tags])
    expect(isSecrecyPaper(entry.tags)).toBe(true)
    // With no tags handed in, the studio's entry is as it always was.
    expect(bookEntryForForm({ formTemplateId: 'f1', packetTemplateId: 'pk1', documentName: 'W-9', audience: 'sub', sequenceOrder: 0, versionDate: null }).tags).toEqual(['form'])
  })

  it('asks what the Form Studio’s own window starts with', () => {
    expect(KEPT_FORM_ASKS).toEqual(['legal_name', 'address', 'signer_name', 'title'])
  })

  it('is held for our name alone, and never with the tick off', () => {
    const paper = { title: 'Sample paper', paragraphs: ['1. Placeholder words.'] }
    expect(keptFormRefusal({ on: false, ...paper, company: '' })).toBeNull()
    expect(keptFormRefusal({ on: true, ...paper, company: '  ' })).toBe('Type our name as the paper should say it.')
    expect(keptFormRefusal({ on: true, ...paper, company: 'Tall Pine Plumbing (sample)' })).toBeNull()
  })

  it('says both were written, or that the paper is kept and why its form was not made', () => {
    expect(keptFormToast('Sample paper', 'Sample paper (form)')).toBe('Sample paper is kept in the Contract library. Its form, Sample paper (form), is ready to send.')
    expect(keptFormFailedWords('Sample paper', 'new row violates row-level security policy')).toBe(
      'Sample paper is kept. Its form was not made: new row violates row-level security policy. A dev or the controller can make it from the Contract library’s Forms tab.',
    )
    expect(keptFormFailedWords('Sample paper', '  ')).toContain('no reason was given.')
  })

  it('its own words pass the plain-words rules', () => {
    for (const line of [KEPT_FORM_WORDS.tick, KEPT_FORM_WORDS.hint, KEPT_FORM_WORDS.company, KEPT_FORM_WORDS.press, keptFormToast('Sample paper', 'Sample paper form')]) expect(plainWordsFailures(line), line).toEqual([])
  })
})
