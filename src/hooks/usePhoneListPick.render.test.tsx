// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { usePhoneListPick } from './usePhoneListPick'

function List({ narrow }: { narrow: boolean }) {
  const { picked, pick } = usePhoneListPick(narrow, 'who')
  const navigate = useNavigate()
  const location = useLocation()
  return (
    <>
      <p data-testid="at">{`${location.pathname}${location.search} ${picked ?? 'the list'}`}</p>
      <button onClick={() => pick('ann')}>Ann</button>
      <button onClick={() => pick(null)}>All people</button>
      <button onClick={() => navigate(-1)}>The phone’s Back</button>
    </>
  )
}
const at = () => screen.getByTestId('at').textContent
const open = (narrow: boolean) =>
  render(
    <MemoryRouter initialEntries={['/before', '/people?tab=employment']} initialIndex={1}>
      <List narrow={narrow} />
    </MemoryRouter>,
  )

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('usePhoneListPick', () => {
  it('on a phone, Back comes back to the list and the address never names the person', () => {
    open(true)
    fireEvent.click(screen.getByText('Ann'))
    expect(at()).toBe('/people?tab=employment ann')
    fireEvent.click(screen.getByText('The phone’s Back'))
    expect(at()).toBe('/people?tab=employment the list')
  })

  it('the screen’s own way back leaves no second step behind it', () => {
    open(true)
    fireEvent.click(screen.getByText('Ann'))
    fireEvent.click(screen.getByText('All people'))
    expect(at()).toBe('/people?tab=employment the list')
    fireEvent.click(screen.getByText('The phone’s Back'))
    expect(at()).toBe('/before the list')
  })

  it('puts the list back where it was', () => {
    vi.stubGlobal('scrollY', 420)
    open(true)
    fireEvent.click(screen.getByText('Ann'))
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 0)
    fireEvent.click(screen.getByText('All people'))
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 420)
  })

  it('at a desk the pick adds no step and moves nothing', () => {
    open(false)
    fireEvent.click(screen.getByText('Ann'))
    expect(at()).toBe('/people?tab=employment ann')
    expect(window.scrollTo).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('The phone’s Back'))
    expect(at()).toBe('/before ann')
  })
})
