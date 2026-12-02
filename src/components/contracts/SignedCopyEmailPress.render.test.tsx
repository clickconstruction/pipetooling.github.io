// @vitest-environment jsdom
/**
 * **Email the signed copy…** on a signed paper's record (punch list #458, call 15). The press draws for the office on
 * a signed agreement, opens on the address the paper kept, shows the mobile a walk-up gave, and sends to the address
 * on its line. Every name, number and address is made up.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'

const auth = vi.hoisted(() => ({ role: 'assistant' as string, readOnly: false }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: auth.role, readOnly: auth.readOnly, user: { id: 'u1' } }) }))
vi.mock('../../lib/supabase', () => ({ supabase: {} }))

import { renderWithProviders } from '../../test/renderSmokeMocks'
import { SignedCopyEmailPress, type SignedCopyEmailIo } from './SignedCopyEmailPress'
import type { SignedCopyFacts } from '../../lib/contracts/signedCopyEmail'

const signed: SignedCopyFacts = { status: 'signed', docType: 'agreement', email: 'zz.walker@example.com', mobile: null, sentAt: '2026-12-01T05:25:00Z' }

const sendsFine: SignedCopyEmailIo['send'] = async (_id, to) => ({ to, sentAt: '2026-12-01T06:00:00Z' })

function ioOf(facts: SignedCopyFacts | null, send: SignedCopyEmailIo['send'] = sendsFine) {
  const read: SignedCopyEmailIo['read'] = async () => facts
  return { read: vi.fn(read), send: vi.fn(send) }
}

async function openPress() {
  fireEvent.click(await screen.findByRole('button', { name: 'Email the signed copy…' }))
}

beforeEach(() => {
  auth.role = 'assistant'
  auth.readOnly = false
})

describe('SignedCopyEmailPress', () => {
  it('draws one press on a signed agreement, closed', async () => {
    renderWithProviders(<SignedCopyEmailPress documentId="pcd-1" io={ioOf(signed)} />)
    expect(await screen.findByRole('button', { name: 'Email the signed copy…' })).toBeTruthy()
    expect(screen.queryByText('Email it to')).toBeNull()
  })

  it('opens on the address the paper kept and says when a copy last went', async () => {
    renderWithProviders(<SignedCopyEmailPress documentId="pcd-1" io={ioOf(signed)} />)
    await openPress()
    expect(screen.getByText('Email it to')).toBeTruthy()
    expect(screen.getByText('zz.walker@example.com')).toBeTruthy()
    expect(screen.getByText('Copy last emailed')).toBeTruthy()
    expect(screen.queryByText('Not yet')).toBeNull()
    expect(screen.queryByText('Mobile they gave')).toBeNull()
  })

  it('sends to the address on its line and says where the copy went', async () => {
    const io = ioOf(signed)
    renderWithProviders(<SignedCopyEmailPress documentId="pcd-1" io={io} />)
    await openPress()
    fireEvent.click(screen.getByRole('button', { name: 'Email the copy' }))
    await waitFor(() => expect(screen.getByTestId('signed-copy-email-said').textContent).toBe('The signed copy was emailed to zz.walker@example.com.'))
    expect(io.send).toHaveBeenCalledWith('pcd-1', 'zz.walker@example.com')
  })

  it('for a walk-up with a mobile and no email: shows the mobile, opens the address as a field and says Not yet', async () => {
    const io = ioOf({ ...signed, email: null, mobile: '5125550142', sentAt: null })
    renderWithProviders(<SignedCopyEmailPress documentId="pcd-2" io={io} />)
    await openPress()
    expect(screen.getByText('Mobile they gave')).toBeTruthy()
    expect(screen.getByText('(512) 555-0142')).toBeTruthy()
    expect(screen.getByText('Not yet')).toBeTruthy()
    // The address is the next thing to type, so its field is open already.
    expect(screen.getByRole('textbox')).toBeTruthy()
  })

  it('sends nothing with no address, and says to type one', async () => {
    const io = ioOf({ ...signed, email: null })
    renderWithProviders(<SignedCopyEmailPress documentId="pcd-2" io={io} />)
    await openPress()
    fireEvent.click(screen.getByRole('button', { name: 'Email the copy' }))
    expect(screen.getByTestId('signed-copy-email-failed').textContent).toBe('Type the email address the copy goes to.')
    expect(io.send).not.toHaveBeenCalled()
  })

  it('shows the function’s own reason when the copy does not go', async () => {
    const io = ioOf(signed, async () => {
      throw new Error('This form waits for the office’s half. Finish it, then email the copy.')
    })
    renderWithProviders(<SignedCopyEmailPress documentId="pcd-1" io={io} />)
    await openPress()
    fireEvent.click(screen.getByRole('button', { name: 'Email the copy' }))
    await waitFor(() => expect(screen.getByTestId('signed-copy-email-failed').textContent).toBe('This form waits for the office’s half. Finish it, then email the copy.'))
    expect(screen.queryByTestId('signed-copy-email-said')).toBeNull()
  })

  it('puts the cursor back on the press that opened the part when Close closes it (finding 790)', async () => {
    renderWithProviders(<SignedCopyEmailPress documentId="pcd-1" io={ioOf(signed)} />)
    const first = await screen.findByRole('button', { name: 'Email the signed copy…' })
    // The first draw takes no cursor: the record opens with the cursor where it was.
    expect(document.activeElement).not.toBe(first)
    fireEvent.click(first)
    const shut = screen.getByRole('button', { name: 'Close' })
    shut.focus()
    fireEvent.click(shut)
    const again = await screen.findByRole('button', { name: 'Email the signed copy…' })
    await waitFor(() => expect(document.activeElement).toBe(again))
    expect(screen.queryByText('Email it to')).toBeNull()
    // The press still opens the part, and a second Close brings the cursor back again.
    fireEvent.click(again)
    expect(screen.getByText('Email it to')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Email the signed copy…' })))
  })

  it('takes no cursor when the record changes its paper', async () => {
    const io = ioOf(signed)
    const view = renderWithProviders(<SignedCopyEmailPress documentId="pcd-1" io={io} />)
    await openPress()
    view.rerender(<SignedCopyEmailPress documentId="pcd-2" io={io} />)
    const press = await screen.findByRole('button', { name: 'Email the signed copy…' })
    await waitFor(() => expect(io.read).toHaveBeenCalledWith('pcd-2'))
    expect(document.activeElement).not.toBe(press)
  })

  it('draws nothing for an estimator, and reads nothing', async () => {
    auth.role = 'estimator'
    const io = ioOf(signed)
    renderWithProviders(<SignedCopyEmailPress documentId="pcd-1" io={io} />)
    await Promise.resolve()
    expect(screen.queryByTestId('signed-copy-email')).toBeNull()
    expect(io.read).not.toHaveBeenCalled()
  })

  it('draws nothing in training mode', async () => {
    auth.readOnly = true
    renderWithProviders(<SignedCopyEmailPress documentId="pcd-1" io={ioOf(signed)} />)
    await Promise.resolve()
    expect(screen.queryByTestId('signed-copy-email')).toBeNull()
  })

  it.each([
    ['a paper that is not signed', { ...signed, status: 'sent' }],
    ['a W-9', { ...signed, docType: 'w9' }],
    ['a paper the reader is not answered', null],
  ])('draws nothing for %s', async (_what, facts) => {
    const io = ioOf(facts as SignedCopyFacts | null)
    renderWithProviders(<SignedCopyEmailPress documentId="pcd-3" io={io} />)
    await waitFor(() => expect(io.read).toHaveBeenCalled())
    expect(screen.queryByTestId('signed-copy-email')).toBeNull()
  })

  it('draws nothing when the read fails, and does not throw', async () => {
    const fails: SignedCopyEmailIo['read'] = async () => Promise.reject(new Error('lost signal'))
    const io = { read: vi.fn(fails), send: vi.fn(sendsFine) }
    renderWithProviders(<SignedCopyEmailPress documentId="pcd-4" io={io} />)
    await waitFor(() => expect(io.read).toHaveBeenCalled())
    expect(screen.queryByTestId('signed-copy-email')).toBeNull()
  })
})
