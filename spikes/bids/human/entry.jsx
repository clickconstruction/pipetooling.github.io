import { workspace } from './fixture'
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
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
  useEffect(() => {
    workspace?.route(location.pathname + location.search)
  }, [location])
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
  return null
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
              <Route path="/gc" element={<GcProjects />} />
              <Route path="*" element={<Navigate replace to="/bids" />} />
            </Routes>
          </main>
        </MemoryRouter>
      </ConfirmDialogProvider>
    </ToastProvider>
  </ThemeProvider>,
)
