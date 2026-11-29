import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Finding 522 (the NDA road's walk): the Contract library's Forms tab called one thing by two names in one window.
 * Publish's window was titled *Publish as a Contract Book entry* over words that said the form *becomes a document in
 * the Contract library*. The window is the Contract library since v2.1411, so that is the name its own screens say.
 * A source read, since Publish's window opens deep in the editor: no words the Forms tab draws say the older name.
 */
const FILES = ['FormStudio.tsx', 'FormStudioEditor.tsx', 'FormFromWordsPanel.tsx', 'FormKindRail.tsx', 'FormBoxInspector.tsx']
const read = (name: string) => readFileSync(`src/components/contracts/formStudio/${name}`, 'utf8')

describe('the Forms tab names the Contract library by one name (finding 522)', () => {
  it.each(FILES)('%s says nothing of a Contract Book', (name) => {
    expect(read(name)).not.toMatch(/Contract Book/i)
  })

  it('Publish says where the form goes by the window’s own name', () => {
    const editor = read('FormStudioEditor.tsx')
    expect(editor).toContain("'Publish to the Contract library'")
    expect(editor).toContain('is now in the Contract library, in ')
    expect(read('FormStudio.tsx')).toContain('publish it to the Contract library')
  })
})
