// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { CONTRACT_PREVIEW_WORDS, openContractBookEntryPreview } from './contractBookPreview'
import { plainWordsFailures } from './plainWords'

const ENTRY = { document_name: 'ZZ Test site rules', book_body_html: 'Placeholder words.', book_body_format: 'plain' } as never

describe('Preview says what its press did (finding 667)', () => {
  beforeEach(() => localStorage.clear())

  it('opens the preview page in a new tab and brings it forward', () => {
    const went: string[] = []
    let focused = 0
    const said = openContractBookEntryPreview(ENTRY, (url, target) => (went.push(`${target} ${url}`), { focus: () => (focused += 1) } as unknown as Window))
    expect(said).toEqual({ kind: 'opened' })
    expect(went).toHaveLength(1)
    expect(went[0]).toMatch(/^_blank .*contract\/book-preview\?k=/)
    expect(focused).toBe(1)
  })

  it('says the browser held the tab back, with the page’s own address to open as a link', () => {
    const said = openContractBookEntryPreview(ENTRY, () => null)
    expect(said.kind).toBe('held-back')
    expect(said.kind === 'held-back' && said.url).toMatch(/contract\/book-preview\?k=/)
  })

  it('a browser that throws on the open is read as one that held the tab back', () => {
    expect(openContractBookEntryPreview(ENTRY, () => { throw new Error('blocked') }).kind).toBe('held-back')
  })

  it('the words are plain', () => {
    for (const words of [CONTRACT_PREVIEW_WORDS.heldBack, CONTRACT_PREVIEW_WORDS.noStorage]) expect(plainWordsFailures(words), words).toEqual([])
  })
})
