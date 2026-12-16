import { describe, expect, it } from 'vitest'
import { signedCopyWords } from './signedCopyBlanks'

// Placeholder words and made-up names. No agreement wording is in a test.
const BODY = '<p>Placeholder words about {code_name}. Signed by {signer_name}.</p>'

describe('a copy’s words as the app shows them', () => {
  it('fills a signed copy’s blanks from the values its signature kept', () => {
    expect(signedCopyWords(BODY, 'html', { code_name: 'Sample Site A', signer_name: 'Lena Park' })).toBe('<p>Placeholder words about Sample Site A. Signed by Lena Park.</p>')
  })

  it('writes a value safely into an HTML body, and as it is into any other', () => {
    expect(signedCopyWords('<p>{code_name}</p>', 'html', { code_name: 'A & <B>' })).toBe('<p>A &amp; &lt;B&gt;</p>')
    expect(signedCopyWords('{code_name}', 'plain', { code_name: 'A & <B>' })).toBe('A & <B>')
  })

  it('leaves a blank as written when the copy kept no value for it', () => {
    expect(signedCopyWords(BODY, 'html', null)).toBe(BODY)
    expect(signedCopyWords(BODY, 'html', { code_name: 'Sample Site A' })).toBe('<p>Placeholder words about Sample Site A. Signed by {signer_name}.</p>')
  })

  it('hands back words with no blank as they are, and nothing for no words', () => {
    const plain = '<p>Placeholder words with {party} and [brackets].</p>'
    expect(signedCopyWords(plain, 'html', { code_name: 'Sample Site A' })).toBe(plain)
    expect(signedCopyWords(null, 'html', {})).toBeNull()
  })
})
