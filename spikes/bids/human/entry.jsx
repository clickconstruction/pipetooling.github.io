import { workspace } from './fixture'
import { useEffect } from 'react'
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
  const initialTab = original.get('tab')
  const tab = new URLSearchParams(location.search).get('tab')
  useEffect(() => {
    // A contextual action (for example Pricing → Labor) may open another
    // detail. Never expose an unrelated board or bid picker in the frame.
    if (
      location.pathname !== '/bids' ||
      ![
        'counts',
        'takeoffs',
        'pricing',
        'labor',
        'cover-letter',
        'submittals',
        'rfi',
        'change-order',
        'lien-release',
        'submission-followup',
      ].includes(tab)
    ) {
      navigate(workspace.path, { replace: true })
      return
    }
    workspace.route(location.pathname + location.search)
  }, [location, navigate, tab])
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
  if (tab === initialTab) return null
  return (
    <button
      type="button"
      onClick={() => navigate(workspace.path, { replace: true })}
      style={{ margin: '10px 16px 0', color: 'var(--text-link)' }}
    >
      ← Back to {initialTab.charAt(0).toUpperCase() + initialTab.slice(1)}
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
                    <GcProjects />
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
