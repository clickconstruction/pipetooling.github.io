// @vitest-environment jsdom
/**
 * The box a library paper's words are typed in, with each blank coloured where it is typed (v2.9285). The box stays a
 * plain text box. A layer behind it lays the same words out and colours the blanks. Placeholder words only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { PaperWordsBox } from './PaperWordsBox'

afterEach(cleanup)

function Form({ start, format = 'plain', onChange }: { start: string; format?: string; onChange?: (v: string) => void }) {
  const [body, setBody] = useState(start)
  return (
    <>
      <label htmlFor="words">Library body</label>
      <PaperWordsBox
        id="words"
        value={body}
        onChange={(v) => {
          setBody(v)
          onChange?.(v)
        }}
        format={format}
        rows={6}
      />
    </>
  )
}
const box = () => screen.getByLabelText('Library body') as HTMLTextAreaElement
const layer = () => screen.getByTestId('words-tint')
const tints = () => Array.from(layer().querySelectorAll('mark')).map((m) => [m.getAttribute('data-tint'), m.textContent])

describe('PaperWordsBox: each blank coloured where it is typed', () => {
  it('is still the plain text box: its label, its words and what is typed', () => {
    const typed = vi.fn()
    render(<Form start="Placeholder words." onChange={typed} />)
    expect(box().tagName).toBe('TEXTAREA')
    expect(box().value).toBe('Placeholder words.')
    fireEvent.change(box(), { target: { value: 'Placeholder words, changed.' } })
    expect(typed).toHaveBeenCalledWith('Placeholder words, changed.')
    expect(box().value).toBe('Placeholder words, changed.')
  })

  it('the layer holds the same words, hidden from a screen reader and from the pointer', () => {
    const words = 'Company: [Company legal name]\nProject {code_name}.'
    render(<Form start={words} />)
    // The same words, and one line more so a last empty line is as tall as the box's.
    expect(layer().textContent).toBe(`${words}\n​`)
    expect(layer().getAttribute('aria-hidden')).toBe('true')
    expect(layer().style.pointerEvents).toBe('none')
    expect(layer().style.color).toBe('transparent')
    expect(box().style.background).toBe('transparent')
  })

  it('colours each blank by its kind, and nothing else', () => {
    render(<Form start={'Company: [Company legal name]\nProject {code_name}, signed {base_signed_on}. Section 4. [Reserved] {party}'} />)
    expect(tints()).toEqual([
      ['ruled', '[Company legal name]'],
      ['app', '{code_name}'],
      ['unfilled', '{base_signed_on}'],
    ])
  })

  it('a blank is coloured the moment its bracket closes', () => {
    render(<Form start="Site: [address" />)
    expect(tints()).toEqual([])
    fireEvent.change(box(), { target: { value: 'Site: [address]' } })
    expect(tints()).toEqual([['ruled', '[address]']])
  })

  it('a colour adds no padding and no border, so the words wrap where the box wraps them', () => {
    render(<Form start="{code_name} [address] {base_signed_on}" />)
    for (const mark of Array.from(layer().querySelectorAll('mark'))) {
      expect(mark.style.padding).toBe('')
      expect(mark.style.border).toBe('')
      expect(mark.style.margin).toBe('')
    }
  })

  it('follows the box as it scrolls', () => {
    render(<Form start={Array.from({ length: 40 }, (_, i) => `Line ${i + 1} [address]`).join('\n')} />)
    box().scrollTop = 120
    fireEvent.scroll(box())
    expect(layer().scrollTop).toBe(120)
  })

  it('follows the format: a Markdown link is not coloured', () => {
    render(<Form start="[our site](https://example.com) and [Vendor legal name]" format="markdown" />)
    expect(tints()).toEqual([['ruled', '[Vendor legal name]']])
  })
})
