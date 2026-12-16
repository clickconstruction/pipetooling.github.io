// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { DispatchModeFooter } from './DispatchModeFooter'

const state = vi.hoisted(() => ({ role: 'helpers', waiting: 1 }))
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ role: state.role, user: { id: 'u1' } }) }))
vi.mock('../../hooks/useMyNoteTags', () => ({ useMyNoteTags: (enabled: boolean) => ({ tags: enabled ? [
  ...Array.from({ length: state.waiting }, () => ({ kind: 'waiting', source: 'job' })),
  { kind: 'asked', source: 'job', unseen: true },
  { kind: 'waiting', source: 'task' },
] : null }) }))
vi.mock('../../hooks/useOnScreenKeyboardOpen', () => ({ useOnScreenKeyboardOpen: () => false }))
vi.mock('../../lib/navClickTelemetry', () => ({ recordNavClick: vi.fn() }))
afterEach(cleanup)

it.each(['helpers', 'dev', 'assistant', 'master_technician', 'controller', 'primary', 'superintendent', 'estimator', 'subcontractor'])('counts only unanswered job tags for %s', (role) => {
  state.role = role
  state.waiting = 1
  const draw = () => <MemoryRouter><DispatchModeFooter variant="job" /></MemoryRouter>
  const { rerender } = render(draw())
  const canBeTagged = !['estimator', 'subcontractor'].includes(role)
  expect(screen.getByRole('button', { name: canBeTagged ? 'Inbox, 1 tagged job note needs your reply' : 'Inbox' })).toBeTruthy()
  state.waiting = 0
  rerender(draw())
  expect(screen.getByRole('button', { name: 'Inbox' }).textContent).toBe('Inbox')
})
