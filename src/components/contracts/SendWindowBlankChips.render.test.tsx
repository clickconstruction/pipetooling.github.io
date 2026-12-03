// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import type { ReadThePaperSource } from '../../lib/contracts/readThePaper'
import { NO_ROW_GROUND, SEND_BLANK_WORDS, type SendBlankGround } from '../../lib/contracts/sendBlankChips'

const read = vi.fn()
vi.mock('../../lib/contracts/personPaperSendIo', () => ({ readSendBlankGround: (source: unknown) => read(source) }))

import { useSendBlankChips } from '../../hooks/useSendBlankChips'
import { SendWindowBlankChips } from './SendWindowBlankChips'

const BODY = 'Between {company_name} and {signer_name}, {signer_title}, at {code_name}. Vendor: [Vendor legal name].'
const words = { body: BODY, format: 'plain' }
const copy: ReadThePaperSource = { kind: 'copy', docId: 'doc-1' }
const held: ReadThePaperSource = { kind: 'held', words }

/** The strip with the window's two boxes over it, and the line the window draws beside its press. */
function Harness({ source, name = '' }: { source: ReadThePaperSource | null; name?: string }) {
  const [signerName, setSignerName] = useState(name)
  const [signerTitle, setSignerTitle] = useState('')
  const strip = useSendBlankChips(source, { name: signerName, title: signerTitle })
  return (
    <div>
      <input aria-label="Signer name" value={signerName} onChange={(e) => setSignerName(e.target.value)} />
      <input aria-label="Title" value={signerTitle} onChange={(e) => setSignerTitle(e.target.value)} />
      <SendWindowBlankChips strip={strip} />
      {strip.state === 'read' && strip.held ? <p data-testid="held">{strip.held}</p> : null}
    </div>
  )
}

const ground = (values: Record<string, string>): SendBlankGround => ({ hasRow: true, values, facts: { siteNamed: true, addressCanPrint: false } })
const chipOf = (label: string) => screen.getByText(label).closest('[data-send-blank-chip]') as HTMLElement

beforeEach(() => {
  read.mockReset()
})

describe('the send window’s strip of blanks', () => {
  it('draws a saved copy’s blanks, each against its value in bold with where it comes from', async () => {
    read.mockResolvedValue({ words, ground: ground({ company_name: 'Example Plumbing LLC', code_name: 'Bluebird', signer_name: 'Kept Name' }) })
    render(<Harness source={copy} />)
    const strip = await screen.findByTestId('contract-send-blank-chips')
    expect(read).toHaveBeenCalledWith(copy)
    expect(within(strip).getByText(SEND_BLANK_WORDS.heading)).toBeTruthy()
    expect(within(strip).getByText('5')).toBeTruthy()
    expect(chipOf('The code name').getAttribute('data-send-blank-chip')).toBe('filled')
    expect(within(strip).getByText('Bluebird').tagName).toBe('B')
    expect(within(strip).getByText('from the site')).toBeTruthy()
    // An empty name box keeps the name the copy had.
    expect(within(strip).getByText('Kept Name')).toBeTruthy()
  })

  it('shows a blank with no value in amber with its door, and says the press will hold', async () => {
    read.mockResolvedValue({ words, ground: ground({ company_name: 'Example Plumbing LLC', code_name: 'Bluebird', signer_name: 'Kept Name' }) })
    render(<Harness source={copy} />)
    await screen.findByTestId('contract-send-blank-chips')
    expect(chipOf('The signer’s title').getAttribute('data-send-blank-chip')).toBe('empty')
    expect(screen.getByText(SEND_BLANK_WORDS.noValue)).toBeTruthy()
    expect(screen.getByText('Type Title in this window.')).toBeTruthy()
    expect(screen.getByTestId('held').textContent).toBe(`1 blank has no value yet. ${SEND_BLANK_WORDS.heldLead}`)
  })

  it('follows the boxes as they are typed, with no read between', async () => {
    read.mockResolvedValue({ words, ground: ground({ company_name: 'Example Plumbing LLC', code_name: 'Bluebird', signer_name: 'Kept Name' }) })
    render(<Harness source={copy} />)
    await screen.findByTestId('contract-send-blank-chips')
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Owner' } })
    expect(chipOf('The signer’s title').getAttribute('data-send-blank-chip')).toBe('filled')
    expect(screen.getByText('Owner')).toBeTruthy()
    expect(screen.queryByTestId('held')).toBeNull()
    fireEvent.change(screen.getByLabelText('Signer name'), { target: { value: 'Dana Example' } })
    expect(screen.getByText('Dana Example')).toBeTruthy()
    expect(screen.queryByText('Kept Name')).toBeNull()
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '' } })
    expect(screen.getByTestId('held')).toBeTruthy()
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('draws a blank nobody fills as a line to fill by pen', async () => {
    read.mockResolvedValue({ words, ground: ground({}) })
    render(<Harness source={copy} />)
    await screen.findByTestId('contract-send-blank-chips')
    expect(chipOf('Vendor legal name').getAttribute('data-send-blank-chip')).toBe('ruled')
    expect(screen.getByText(SEND_BLANK_WORDS.byPen)).toBeTruthy()
  })

  it('shows what is known of a send with no row yet, and says a site’s blank shows once the paper is made', async () => {
    read.mockResolvedValue({ words, ground: { ...NO_ROW_GROUND, values: { company_name: 'Example Plumbing LLC' } } })
    render(<Harness source={held} name="Dana Example" />)
    await screen.findByTestId('contract-send-blank-chips')
    expect(screen.getByText('Example Plumbing LLC')).toBeTruthy()
    expect(screen.getByText('Dana Example')).toBeTruthy()
    expect(chipOf('The code name').getAttribute('data-send-blank-chip')).toBe('later')
    expect(screen.getByText(SEND_BLANK_WORDS.later)).toBeTruthy()
    // The title is empty and known to be, so the press is said to hold. The site's blank is not counted.
    expect(screen.getByTestId('held').textContent).toContain('1 blank has')
  })

  it('draws nothing for a paper with no blank, for no paper, and when the read fails', async () => {
    read.mockResolvedValue({ words: { body: 'Plain words.', format: 'plain' }, ground: ground({}) })
    const first = render(<Harness source={copy} />)
    await waitFor(() => expect(read).toHaveBeenCalled())
    expect(screen.queryByTestId('contract-send-blank-chips')).toBeNull()
    first.unmount()

    render(<Harness source={null} />).unmount()
    expect(read).toHaveBeenCalledTimes(1)

    read.mockRejectedValue(new Error('offline'))
    render(<Harness source={{ kind: 'copy', docId: 'doc-2' }} />)
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    expect(screen.queryByTestId('contract-send-blank-chips')).toBeNull()
  })
})
