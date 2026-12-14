import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import '../../src/index.css'
import Bids from '../../src/pages/Bids'
import Layout from '../../src/components/Layout'
import { Providers } from './Providers'
import { AstraSurfaceContext } from '../../src/components/bids/AstraSurface'
import { line, start, viewer, needs, detail, transition, type Action } from './model'
import { DashboardNeedsYouCard } from '../../src/components/dashboard/DashboardNeedsYouCard'
import type { NeedsYouItem } from '../../src/lib/dashboardNeedsYou'
import { Board, Tools, Sheet, Summary } from './ui'
import './style.css'

function Preview() {
  const [fleet, setFleet] = useState(start)
  const [selected, open] = useState('')
  const [tools, toggle] = useState(false)
  const [person, switchRole] = useState(viewer.id)
  const navigate = useNavigate()
  const go = (tab: string) => {
    open('')
    navigate(tab === 'needs' ? '/dashboard' : '/bids?tab=' + tab)
    window.scrollTo(0, 0)
  }
  const act = (action: Action, input?: string[], id = selected) => setFleet((f) => transition(f, id, action, input))
  const props = { fleet, open, go, act, toggle, show: tools }
  const tasks = fleet.bids.filter(needs)
  const items: NeedsYouItem[] = tasks.map((b) => ({
    key: b.state === 'waiting' ? 'robot-blocked' : b.state === 'stale' ? 'robot-locked' : 'robot-fixtures-wait',
    severity: 'amber',
    kicker: 'Astra · b' + b.id,
    title: b.name,
    detail: detail(fleet, b),
    figure: '1',
    actionLabel: b.state === 'waiting' ? 'Answer' : 'Review',
  }))
  const current = fleet.bids.find((b) => b.id === selected)
  return (
    <AstraSurfaceContext.Provider
      value={{
        line: (id) => {
          const b = fleet.bids.find((x) => x.id === id)
          return b ? line(fleet, b) : null
        },
        open,
        board: <Board {...props} />,
        console: <Board {...props} operator />,
        summary: <Summary {...props} />,
      }}
    >
      <Tools
        {...props}
        change={(id) => {
          viewer.id = id
          switchRole(id)
          go(id === 'ops' ? 'robot-console' : 'bid-board')
        }}
        reset={() => {
          setFleet(start())
          viewer.id = 'mara'
          switchRole('mara')
          go('bid-board')
        }}
      />
      <Providers key={person}>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route path="bids" element={<Bids />} />
            <Route
              path="dashboard"
              element={
                <section style={{ maxWidth: 820, margin: 'auto' }}>
                  <div className="as between">
                    <h2>Dashboard</h2>
                    <button className="inplace" onClick={() => toggle(true)}>
                      Offline spike
                    </button>
                  </div>
                  {items.length ? (
                    <DashboardNeedsYouCard
                      userId={person}
                      role={person === 'ops' ? 'dev' : 'estimator'}
                      items={items}
                      onAction={(item) => {
                        const bid = tasks.find((b) => item.kicker === 'Astra · b' + b.id)
                        if (bid) open(bid.id)
                      }}
                    />
                  ) : (
                    <p>Nothing waiting on you from Astra.</p>
                  )}
                </section>
              }
            />
            <Route
              path="*"
              element={
                <section className="as">
                  <p>This spike covers Bids and the Needs you card.</p>
                  <button onClick={() => go('bid-board')}>Return to Bids</button>
                </section>
              }
            />
          </Route>
        </Routes>
      </Providers>
      {current && <Sheet {...props} key={current.id} bid={current} />}
    </AstraSurfaceContext.Provider>
  )
}
const route = location.hash === '#robot' ? '/bids?tab=robot-board' : '/bids?tab=bid-board'
createRoot(document.getElementById('root')!).render(
  <MemoryRouter initialEntries={[route]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    {location.hash === '#integration' ? (
      <Providers>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route path="bids" element={<Bids />} />
          </Route>
        </Routes>
      </Providers>
    ) : <Preview />}
  </MemoryRouter>,
)
