// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BoxScan from './BoxScan'

vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: null, loading: false }) }))

function mount() {
  return render(
    <MemoryRouter initialEntries={['/b']}>
      <Routes>
        <Route path="/b" element={<BoxScan />} />
        <Route path="/b/:code" element={<div data-testid="box-page">box page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('BoxScan (the bare /b page, v2.6799)', () => {
  it('names the tab while it is open and gives the tab back when it closes (v2.7630)', () => {
    document.title = 'ClickTooling'
    const view = mount()
    // The tab read the app's name, where a box's own page reads the box and the company.
    expect(document.title).toBe('Scan a label · Click Plumbing & Electrical')
    view.unmount()
    // Nothing else sets the title, so a name left behind stayed on the tab through the sign-in and after it.
    expect(document.title).toBe('ClickTooling')
  })

  it('puts the dash in as the code is typed and opens the box', async () => {
    mount()
    const input = screen.getByTestId('box-scan-input') as HTMLInputElement
    fireEvent.change(input, { target: { value: '4f2a9c' } })
    expect(input.value).toBe('4F2A-9C')
    fireEvent.click(screen.getByTestId('box-scan-open'))
    expect(screen.getByTestId('box-scan-slip').textContent).toContain('all eight characters')
    fireEvent.change(input, { target: { value: '4f2a-9c18' } })
    fireEvent.click(screen.getByTestId('box-scan-open'))
    expect(await screen.findByTestId('box-page')).toBeTruthy()
  })

  it('reads a typed O as the label\'s zero and opens the box (finding 897)', async () => {
    mount()
    const input = screen.getByTestId('box-scan-input') as HTMLInputElement
    fireEvent.change(input, { target: { value: '1A2B3C4O' } })
    expect(input.value).toBe('1A2B-3C40')
    fireEvent.click(screen.getByTestId('box-scan-open'))
    expect(await screen.findByTestId('box-page')).toBeTruthy()
  })

  it('never tells a person who typed all eight to type all eight: a character no code uses gets its own line (finding 897)', () => {
    mount()
    const input = screen.getByTestId('box-scan-input') as HTMLInputElement
    fireEvent.change(input, { target: { value: '1A2B3C4G' } })
    fireEvent.click(screen.getByTestId('box-scan-open'))
    const slip = screen.getByTestId('box-scan-slip').textContent ?? ''
    expect(slip).toContain('0 to 9')
    expect(slip).not.toContain('all eight')
    expect(screen.queryByTestId('box-page')).toBeNull()
  })

  it('offers no search of a site, even on a phone that scanned a box before v2.7379: what is in a box needs a sign-in', () => {
    localStorage.setItem('pt.boxPage.last', JSON.stringify({ code: '4F2A9C18', stencil: 'B3', kind: 'cage', at: Date.now() - 60_000 }))
    mount()
    expect(screen.queryByTestId('box-scan-last')).toBeNull()
    expect(screen.queryByTestId('box-scan-find')).toBeNull()
    expect(screen.getByTestId('box-scan-open')).toBeTruthy()
  })
})
