import { HumanModeSwitch } from '../BidMode'
import { workspace } from './fixture'
import { useEffect, useState } from 'react'
import { tabPath, tabFromKey } from '../tabs'
import { useLocation, useNavigate } from 'react-router-dom'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ThemeProvider } from '../../../src/contexts/ThemeContext'
import { ToastProvider } from '../../../src/contexts/ToastContext'
import { ConfirmDialogProvider } from '../../../src/contexts/ConfirmDialogContext'
import Bids from '../../../src/pages/Bids'
import GcProjects from '../../../src/pages/GcProjects'
import '../../../src/index.css'

function WorkspaceNavigation() {
  const location = useLocation()
  const navigate = useNavigate()
  const original = new URL(workspace.path, 'http://localhost').searchParams
  const bidId = original.get('bidId')
  const [home, setHome] = useState(tabFromKey(original.get('tab')))
  const homePath = tabPath(home, bidId)
  useEffect(
    () =>
      workspace.connect((next) => {
        setHome(next)
        navigate(tabPath(next, bidId), { replace: true })
        window.scrollTo(0, 0)
      }),
    [navigate, bidId],
  )
  const tab = new URLSearchParams(location.search).get('tab')
  useEffect(() => {
    // A contextual action (for example Pricing → Labor) may open another
    // detail. Never expose an unrelated board or bid picker in the frame.
    if (
      location.pathname !== '/bids' ||
      (!tabFromKey(tab) && tab !== 'submission-followup')
    ) {
      navigate(homePath, { replace: true })
      return
    }
    workspace.route(location.pathname + location.search)
  }, [location, navigate, tab, homePath])
  useEffect(() => {
    const escape = (e) => {
      if (
        e.key !== 'Escape' ||
        e.defaultPrevented ||
        document.querySelector(
          'dialog[open], [role="dialog"], [role="alertdialog"],[aria-modal="true"]',
        )
      )
        return
      if (
        e.target instanceof HTMLElement &&
        e.target.matches('input, textarea, select, [contenteditable]')
      ) {
        e.preventDefault()
        e.target.blur()
        return
      }
      workspace?.back()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])
  if (tabFromKey(tab) === home) return null
  return (
    <button
      type="button"
      onClick={() => navigate(homePath, { replace: true })}
      style={{ margin: '10px 16px 0', color: 'var(--text-link)' }}
    >
      ← Back to {home}
    </button>
  )
}

createRoot(document.getElementById('root')).render(
  <ThemeProvider>
    <ToastProvider>
      <ConfirmDialogProvider>
        <MemoryRouter
          initialEntries={[workspace?.path ?? '/bids?tab=bid-board']}
          future={{ v7_relativeSplatPath: true }}
        >
          {workspace && <WorkspaceNavigation />}
          <main
            className="appMain"
            style={{ padding: 'clamp(8px, 1.5vw, 24px)' }}
          >
            <Routes>
              <Route path="/bids" element={<Bids />} />
              <Route
                path="/gc"
                element={
                  workspace ? (
                    <Navigate replace to={workspace.path} />
                  ) : (
                    <>
                      <HumanModeSwitch />
                      <GcProjects />
                    </>
                  )
                }
              />
              <Route path="*" element={<Navigate replace to="/bids" />} />
            </Routes>
          </main>
        </MemoryRouter>
      </ConfirmDialogProvider>
    </ToastProvider>
  </ThemeProvider>,
)
