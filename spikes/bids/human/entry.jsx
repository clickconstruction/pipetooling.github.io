import { createRoot } from 'react-dom/client'
import { MemoryRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ThemeProvider } from '../../../src/contexts/ThemeContext'
import { ToastProvider } from '../../../src/contexts/ToastContext'
import { ConfirmDialogProvider } from '../../../src/contexts/ConfirmDialogContext'
import Bids from '../../../src/pages/Bids'
import GcProjects from '../../../src/pages/GcProjects'
import '../../../src/index.css'

createRoot(document.getElementById('root')).render(
  <ThemeProvider>
    <ToastProvider>
      <ConfirmDialogProvider>
        <MemoryRouter
          initialEntries={['/bids?tab=bid-board']}
          future={{ v7_relativeSplatPath: true }}
        >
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
