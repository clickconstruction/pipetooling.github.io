// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders, settle } from '../test/renderSmokeMocks'
import { drawFinalCheck } from '../lib/training/courseContent'
import { findCourse } from '../lib/training/courseRegistry'
import Training from './Training'

const io = vi.hoisted(() => ({ rpc: vi.fn(), latest: '', retake: null as string | null }))
vi.mock('../lib/supabase', () => ({ supabase: { rpc: io.rpc } }))
vi.mock('../hooks/useAuth', async () => (await import('../test/renderSmokeMocks')).useAuthModuleMock({ role: 'helpers' }))
vi.mock('../hooks/useIsMobile', () => ({ useIsMobile: () => false }))
vi.mock('../lib/navClickTelemetry', () => ({ recordNavClick: () => {} }))
vi.mock('../lib/training/trainingIo', async (original) => {
  const { TRAINING_COURSES } = await import('../lib/training/courseRegistry')
  return {
    ...(await original<typeof import('../lib/training/trainingIo')>()),
    loadTrainingCatalog: async () => ({
      policies: TRAINING_COURSES.map(({ slug }) => ({ slug, on: true, requiredRoles: ['helpers'], goodForMonths: 12, dueSoonDays: 30, retakeFrom: io.retake })),
    }),
    loadMyTraining: async () => ({
      lessonPasses: Object.fromEntries(TRAINING_COURSES.map(({ slug, lessons }) => [slug, lessons.map((l) => l.key)])),
      passes: io.latest ? TRAINING_COURSES.map(({ slug }) => ({ slug, id: io.latest, passedOn: '2026-12-15' })) : [],
    }),
  }
})

const courses = ['osha-30-refresher', 'intro-to-plumbing', 'intro-hvac']
const boxes = () => Array.from(document.querySelectorAll<HTMLElement>('[data-final-check] [data-question]'))
const snapshot = () => boxes().map((q) => [q.dataset.question, ...Array.from(q.querySelectorAll('label'), (l) => [l.textContent, l.querySelector('input')?.checked])])
async function open(slug: string) {
  window.scrollTo = () => {}
  const page = renderWithProviders(<Routes><Route path="/training/:slug" element={<Training />} /></Routes>, { route: `/training/${slug}?final=1` })
  await screen.findByRole('heading', { name: /20 questions/ })
  return page
}

async function submit(slug: string, score = 14) {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(123456)
  const page = await open(slug)
  clock.mockRestore()
  const draw = drawFinalCheck(findCourse(slug)!, 123456)
  boxes().forEach((box, i) => {
    const index = draw[i]!.options.findIndex((o) => o.right === (i < score))
    fireEvent.click(box.querySelectorAll('input')[index]!)
  })
  const send = screen.getByText('Hand it in')
  act(() => {
    send.click()
    if (score >= 14) send.click()
  })
  await settle()
  return page
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  sessionStorage.clear()
  io.rpc.mockReset()
  io.latest = ''
  io.retake = null
})

describe('Final check recovery', () => {
  it.each(courses)('restores the exact 14/20 after navigation and refresh for %s', async (slug) => {
    io.rpc.mockResolvedValueOnce({ error: { message: 'Connection lost' } })
    const page = await submit(slug)
    expect(io.rpc).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/14 of 20 right/)).toBeTruthy()
    expect(document.querySelector('[data-final-result="pending"]')?.textContent).toContain('Connection lost')
    expect(document.querySelector('[data-toast-foot] [role="alert"]')).toBeNull()
    const answers = snapshot()
    expect(document.querySelectorAll('input:checked')).toHaveLength(20)
    expect(screen.queryByText('Final check passed')).toBeNull()
    fireEvent.click(document.querySelector('[data-lesson-row]')!)
    fireEvent.click(document.querySelector('[data-final-row]')!)
    await settle()
    expect.soft(document.querySelectorAll('input:checked')).toHaveLength(20)
    page.unmount()
    await open(slug)
    expect(document.querySelectorAll('input:checked')).toHaveLength(20)
    expect(snapshot()).toEqual(answers)
    expect(screen.getByText(/14 of 20 right/)).toBeTruthy()
    expect(screen.queryByText('Final check passed')).toBeNull()
    expect(io.rpc).toHaveBeenCalledTimes(1)
    io.rpc.mockResolvedValueOnce({ error: { message: 'Second refusal' } })
    fireEvent.click(screen.getByText('Retry save'))
    await settle()
    expect(document.querySelector('[data-final-result="pending"]')?.textContent).toContain('Second refusal')
    expect(document.querySelector('[data-toast-foot] [role="alert"]')).toBeNull()
    expect(snapshot()).toEqual(answers)
    io.rpc.mockResolvedValue({ data: '2026-12-15', error: null })
    const retry = screen.getByText('Retry save')
    act(() => {
      retry.click()
      retry.click()
    })
    await screen.findByText('Final check passed')
    expect(io.rpc).toHaveBeenCalledTimes(3)
    expect(io.rpc.mock.calls[2]).toEqual(io.rpc.mock.calls[0])
    expect(io.rpc.mock.calls[1]).toEqual(io.rpc.mock.calls[0])
    expect(sessionStorage.length).toBe(0)
  })

  it.each(courses)('refreshes the standing when another tab supersedes the pending save for %s', async (slug) => {
    io.rpc.mockResolvedValueOnce({ error: { message: 'Failed to fetch' } })
    await submit(slug)
    const first = io.rpc.mock.calls[0]![1]
    expect(first.p_score).toBe(14)
    io.latest = crypto.randomUUID() // another tab recorded its own 18/20
    io.rpc.mockResolvedValueOnce({ error: { code: 'PT409', message: 'The training record changed.' } })
    fireEvent.click(screen.getByText('Retry save'))
    await settle()
    expect(screen.queryByText('Retry save')).toBeNull()
    expect(io.rpc.mock.calls[1]![1]).toEqual(first)
    expect(first.p_previous_id).toBeNull()
    expect(sessionStorage.length).toBe(0)
    expect(screen.getByText('Final check passed')).toBeTruthy()
    expect(document.querySelector('[data-final-result="superseded"]')?.textContent).toContain('record changed')
    expect(document.querySelector('[data-final-result="passed"]')).toBeNull()
    expect(screen.queryByText(/14 of 20 right/)).toBeNull()
    fireEvent.click(screen.getByText('Start a new final check'))
    expect(screen.getByText('0 of 20 answered')).toBeTruthy()
    expect(io.rpc).toHaveBeenCalledTimes(2)
  })

  it('binds a future retake and its lost-response retry to the original prior pass', async () => {
    io.latest = crypto.randomUUID()
    io.rpc.mockResolvedValueOnce({ error: { message: 'Failed to fetch' } })
    await submit(courses[0]!, 18)
    expect(io.rpc.mock.calls[0]![1].p_previous_id).toBe(io.latest)
    io.rpc.mockResolvedValueOnce({ data: '2026-12-16', error: null })
    fireEvent.click(screen.getByText('Retry save'))
    await screen.findByText(/Passed. 18 of 20 right/)
    expect(io.rpc.mock.calls[1]).toEqual(io.rpc.mock.calls[0])
    expect(sessionStorage.length).toBe(0)
  })

  it('recovers a committed pass after the response was lost without submitting again', async () => {
    io.rpc.mockResolvedValueOnce({ error: { message: 'Failed to fetch' } })
    const page = await submit(courses[0]!)
    const pending = document.querySelector('[data-final-result="pending"]')?.textContent
    expect(pending).not.toContain('nothing was saved')
    expect(pending).toContain('Check your connection')
    io.latest = io.rpc.mock.calls[0]![1].p_attempt_id
    page.unmount()
    await open(courses[0]!)
    await waitFor(() => expect(screen.getByText(/Passed. 14 of 20 right/)).toBeTruthy())
    expect(screen.queryByText('Retry save')).toBeNull()
    expect(io.rpc).toHaveBeenCalledTimes(1)
    expect(sessionStorage.length).toBe(0)
  })

  it('replays the same id after an ambiguous commit and clears it only after confirmation', async () => {
    const rows = new Set<string>()
    io.rpc.mockImplementation(async (name, args) => {
      expect(name).toBe('training_finish_course_once')
      const existed = rows.has(args.p_attempt_id)
      rows.add(args.p_attempt_id)
      if (!existed) throw new Error('Response lost')
      return { data: '2026-12-14', error: null }
    })
    await submit(courses[0]!)
    expect(screen.queryByText('Final check passed')).toBeNull()
    fireEvent.click(screen.getByText('Retry save'))
    await screen.findByText('Final check passed')
    expect(io.rpc).toHaveBeenCalledTimes(2)
    expect(rows.size).toBe(1)
    expect(sessionStorage.length).toBe(0)
  })

  it('leaves a 13/20 miss to Try again, without a pending save', async () => {
    await submit(courses[0]!, 13)
    expect(screen.getByText(/13 of 20 right/)).toBeTruthy()
    fireEvent.click(screen.getByText('Try again'))
    expect(screen.getByText('0 of 20 answered')).toBeTruthy()
    expect(io.rpc).not.toHaveBeenCalled()
    expect(sessionStorage.length).toBe(0)
  })
})
