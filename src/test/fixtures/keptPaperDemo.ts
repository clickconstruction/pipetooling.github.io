/**
 * A made-up paper built from settings, for the kept-paper window's smokes (punch list #451). Every name is made up
 * and every clause is a placeholder: no line here is wording anyone signs.
 */
import type { Clause, ContractPaper } from '../../lib/contracts/assemble'
import type { BuiltPaper } from '../../lib/contracts/keptPaperIo'
import { parseSettingsDef, type SettingsDef } from '../../lib/contracts/paperSettings'

export const DEMO_BUILT_ID = '3f0c2a44-1111-4222-8333-444455556666'

const RAW = {
  settings: [
    {
      key: 'photos',
      label: 'Photos and video',
      choices: [
        { key: 'off', label: 'Off', says: 'No photo rule.', out: true },
        { key: 'ask', label: 'Ask first', says: 'Ask before a photo.', breach: ['A photo with no leave.'], site: ['A sign at the gate.'] },
        { key: 'none', label: 'None', says: 'No photos at all.', breach: ['A photo with no leave.', 'A camera on site.'], site: ['A sign at the gate.', 'A locker for phones.'] },
      ],
    },
    {
      key: 'term',
      label: 'How long secrecy lasts',
      choices: [
        { key: 'short', label: 'Short', says: 'One year.', fills: { term_words: 'one year' } },
        { key: 'long', label: 'Long', says: 'Three years.', fills: { term_words: 'three years' } },
      ],
    },
  ],
  fields: [
    { key: 'term_words', label: 'Secrecy lasts' },
    { key: 'party', label: 'The protected party' },
  ],
  levels: [
    { key: 'standard', label: 'Standard', alignedWith: 'Aligned with a placeholder place', picks: { photos: 'ask', term: 'short' } },
    { key: 'strict', label: 'Strict', alignedWith: 'Aligned with another placeholder place', picks: { photos: 'none', term: 'long' } },
  ],
}

export const DEMO_DEF = parseSettingsDef(RAW) as SettingsDef

const clause = (id: string, order: number, en: string, slot: string | null, when: Record<string, string> | null): Clause => ({ id, order, en, es: '', scope: 'all', v: 1, retiredAt: null, retiredBy: null, slot, when })

export const DEMO_CLAUSES: Clause[] = [
  clause('c1', 1, 'Placeholder: secrecy lasts {term_words}, for {party}.', null, null),
  clause('c2', 2, 'Placeholder: ask before a photo.', 'photos', { photos: 'ask' }),
  clause('c3', 3, 'Placeholder: no photo at all.', 'photos', { photos: 'none' }),
]

export const DEMO_PAPER: ContractPaper = { id: DEMO_BUILT_ID, title: 'ZZ Test built paper', name: 'the ZZ Test built paper', between: 'Click Construction and {company}', revision: 3, publishedAt: '2026-11-20T00:00:00.000Z', settingsDef: DEMO_DEF }

/** The built paper as the window's read hands it back. `readRevision` 3 is read; anything else is not. */
export function demoBuilt(over: Partial<BuiltPaper> = {}): BuiltPaper {
  return { paper: DEMO_PAPER, def: DEMO_DEF, clauses: DEMO_CLAUSES, readRevision: null, ...over }
}

/** The library row of the built paper, as the site's panel reads it. */
export function demoBuiltRow(readRevision: number | null = null) {
  return { id: DEMO_BUILT_ID, document_name: 'ZZ Test built paper', book_body_html: null, book_body_format: 'html', audience: 'staff', settings_def: RAW, tags: [] as string[], revision: 3, read_revision: readRevision }
}

/** A paper already kept from it, at a level and a revision. */
export function demoKeptRow(id: string, name: string, level: string, revision: number) {
  return { id, document_name: name, book_body_html: '<p>Kept placeholder words.</p>', book_body_format: 'html', audience: 'staff', tags: ['secrecy', `kept-from:${DEMO_BUILT_ID}`, `kept-revision:${revision}`, `kept-level:${level}`] }
}
