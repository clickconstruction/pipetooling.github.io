import { describe, expect, it, vi } from 'vitest'

const writes: string[] = []
vi.mock('../supabase', () => ({
  supabase: {
    from: (table: string) => {
      writes.push(table)
      throw new Error('nothing should be written')
    },
  },
}))

import { materializeQuickSendRow } from './personPaperSendIo'
import { BLANK_WORDS } from './plainPaperBlanks'

/** Punch list #457, step 2: a paper that holds a blank is not sent while no signer's page fills blanks. */
describe('a quick send of a paper that holds a blank', () => {
  const plan = (body: string) => ({ kind: 'insert', source: { kind: 'book', signingBodyHtml: body, signingBodyFormat: 'html', canonicalDocumentUrl: null, appliedTemplateDocumentId: 'doc-1' } }) as never

  it('is refused before anything is written, in the kernel’s words', async () => {
    await expect(materializeQuickSendRow({ personName: 'ZZ Test Supply', documentName: 'ZZ Test vendor paper', plan: plan('<p>Placeholder words about {code_name}.</p>') })).rejects.toThrow(BLANK_WORDS.holdSend)
    expect(writes).toEqual([])
  })

  it('goes on to its write when the paper holds none', async () => {
    await expect(materializeQuickSendRow({ personName: 'ZZ Test Supply', documentName: 'ZZ Test vendor paper', plan: plan('<p>Placeholder words with {party} and [brackets].</p>') })).rejects.toThrow('nothing should be written')
    expect(writes).toEqual(['person_contract_documents'])
  })
})
