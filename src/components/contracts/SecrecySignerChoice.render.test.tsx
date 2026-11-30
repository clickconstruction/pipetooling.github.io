// @vitest-environment jsdom
/**
 * Who signs a paper ticked Secrecy agreement (punch list #457, call 11): three choices under the tick, each saying
 * which paper it is, a line while none is chosen, and a press that hands the choice up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SecrecySignerChoice } from './SecrecySignerChoice'

afterEach(cleanup)

describe('SecrecySignerChoice', () => {
  it('offers the three in order, each with what it is, and says what happens while none is chosen', () => {
    render(<SecrecySignerChoice form="add" value={null} onChange={() => {}} />)
    expect(screen.getByRole('group', { name: 'Who signs it' })).toBeTruthy()
    expect(screen.getAllByRole('radio').map((r) => (r as HTMLInputElement).value)).toEqual(['everyone', 'site-people', 'site-company'])
    expect(screen.getByRole('radio', { name: /Everyone on the team, once/ }).getAttribute('aria-describedby')).toBe('contract-book-add-secrecy-signer-everyone-says')
    expect(screen.getByText('The read-in. A secret site asks its own people to sign it.')).toBeTruthy()
    expect(screen.getByRole('note').textContent).toBe('Not chosen yet. Until it is, a site offers this paper to its own people and to outside companies.')
    expect(screen.getAllByRole('radio').some((r) => (r as HTMLInputElement).checked)).toBe(false)
  })

  it('marks the choice kept, drops the line, and hands a new choice up', () => {
    const onChange = vi.fn()
    render(<SecrecySignerChoice form="edit" value="site-people" onChange={onChange} />)
    expect((screen.getByRole('radio', { name: /Our own people at a site/ }) as HTMLInputElement).checked).toBe(true)
    expect(screen.queryByRole('note')).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /An outside company at a site/ }))
    expect(onChange).toHaveBeenCalledWith('site-company')
  })

  it('takes no press while the form is saving, and each line stands a thumb tall', () => {
    render(<SecrecySignerChoice form="edit" value={null} onChange={() => {}} disabled />)
    expect((screen.getByRole('group', { name: 'Who signs it' }) as HTMLFieldSetElement).disabled).toBe(true)
    for (const radio of screen.getAllByRole('radio')) expect((radio.closest('label') as HTMLElement).style.minHeight).toBe('44px')
  })
})
