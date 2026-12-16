// @vitest-environment jsdom
/**
 * **Change the words for this send only** (the contract editor's change 6): the block a send window draws. It opens
 * on the library's words, keeps changed words for the window to send, keeps nothing when the words are the library's,
 * holds an empty box, and puts the library's words back. It writes nothing itself. Every name here is made up.
 */
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PaperWordsForThisSend } from './PaperWordsForThisSend'

function Host({ seen }: { seen: (words: string | null) => void }) {
  const [words, setWords] = useState<string | null>(null)
  return (
    <PaperWordsForThisSend
      documentName="ZZ Test vendor secrecy"
      libraryWords="The vendor keeps the job to itself."
      format="plain"
      words={words}
      onChange={(w) => {
        seen(w)
        setWords(w)
      }}
    />
  )
}
const box = () => screen.getByLabelText('The words for this send') as HTMLTextAreaElement

afterEach(() => cleanup())

describe('Change the words for this send only', () => {
  it('opens on the library’s words and says only this copy changes', () => {
    render(<Host seen={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Change the words for this send only' }))
    expect(box().value).toBe('The vendor keeps the job to itself.')
    const block = screen.getByTestId('words-for-this-send').textContent ?? ''
    expect(block).toContain('Only this copy changes. The library’s paper stays as it is.')
    expect(block).toContain('ZZ Test vendor secrecy is written as Plain text.')
    expect(block).toContain('The paper’s History will list this copy as words changed for this send.')
  })

  it('keeps changed words for the window to send, and says the copy goes with them', () => {
    const seen = vi.fn()
    render(<Host seen={seen} />)
    fireEvent.click(screen.getByRole('button', { name: 'Change the words for this send only' }))
    fireEvent.change(box(), { target: { value: '  The vendor keeps the job to itself for two years.  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep these words' }))
    expect(seen).toHaveBeenLastCalledWith('The vendor keeps the job to itself for two years.')
    expect(screen.getByText('This copy goes with words changed for this send.')).toBeTruthy()
    // Change them again opens on the kept words, not the library's.
    fireEvent.click(screen.getByRole('button', { name: 'Change them again' }))
    expect(box().value).toBe('The vendor keeps the job to itself for two years.')
  })

  it('keeps nothing when the words are the library’s own', () => {
    const seen = vi.fn()
    render(<Host seen={seen} />)
    fireEvent.click(screen.getByRole('button', { name: 'Change the words for this send only' }))
    fireEvent.click(screen.getByRole('button', { name: 'Keep these words' }))
    expect(seen).toHaveBeenLastCalledWith(null)
    expect(screen.getByRole('button', { name: 'Change the words for this send only' })).toBeTruthy()
  })

  it('holds an empty box and says why, and Cancel keeps nothing', () => {
    const seen = vi.fn()
    render(<Host seen={seen} />)
    fireEvent.click(screen.getByRole('button', { name: 'Change the words for this send only' }))
    fireEvent.change(box(), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep these words' }))
    expect(screen.getByRole('alert').textContent).toBe('Type the words this copy goes with. A paper with no words cannot be sent.')
    expect(seen).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(seen).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Change the words for this send only' })).toBeTruthy()
  })

  it('Put the library’s words back hands null and shows the first press again', () => {
    const seen = vi.fn()
    render(<Host seen={seen} />)
    fireEvent.click(screen.getByRole('button', { name: 'Change the words for this send only' }))
    fireEvent.change(box(), { target: { value: 'Other words.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Keep these words' }))
    fireEvent.click(screen.getByRole('button', { name: 'Put the library’s words back' }))
    expect(seen).toHaveBeenLastCalledWith(null)
    expect(screen.getByRole('button', { name: 'Change the words for this send only' })).toBeTruthy()
  })

  it('on a phone its presses stand a fingertip tall, and at a desk they are as they were (finding 636)', () => {
    const media = (narrow: boolean) => {
      window.matchMedia = ((query: string) => ({ matches: narrow && query === '(max-width: 640px)', media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
    }
    media(true)
    const phone = render(<Host seen={() => {}} />)
    const open = screen.getByRole('button', { name: 'Change the words for this send only' })
    expect(open.style.minHeight).toBe('44px')
    fireEvent.click(open)
    expect(screen.getByRole('button', { name: 'Keep these words' }).style.minHeight).toBe('44px')
    expect(screen.getByRole('button', { name: 'Cancel' }).style.minHeight).toBe('44px')
    phone.unmount()

    media(false)
    render(<Host seen={() => {}} />)
    expect(screen.getByRole('button', { name: 'Change the words for this send only' }).style.minHeight).toBe('')
    delete (window as unknown as { matchMedia?: unknown }).matchMedia
  })
})
