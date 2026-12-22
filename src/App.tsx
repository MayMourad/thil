import { lazy, Suspense, useEffect } from 'react'
import { NavLink, Route, Routes, useLocation, Link } from 'react-router-dom'
import GuidedDemo from './demo/GuidedDemo'

const Landing = lazy(() => import('./landing/LandingPage'))
const Studio = lazy(() => import('./studio/StudioPage'))
const Results = lazy(() => import('./results/ResultsPage'))
const Report = lazy(() => import('./report/ReportPage'))
const Method = lazy(() => import('./method/MethodPage'))

export function Wordmark() {
  return (
    <Link to="/" className="wordmark" aria-label="THIL — ظل, home">
      <span className="en">THIL</span>
      <span className="sep" />
      <span className="ar" lang="ar">ظل</span>
    </Link>
  )
}

const TITLES: Record<string, string> = {
  '/': 'THIL | ظل — The Architecture of Shade',
  '/studio': 'Design Studio — THIL | ظل',
  '/results': 'Scenario comparison — THIL | ظل',
  '/report': 'Preliminary assessment — THIL | ظل',
  '/method': 'Methodology & sources — THIL | ظل',
}

export default function App() {
  const loc = useLocation()
  useEffect(() => {
    document.title = TITLES[loc.pathname] ?? TITLES['/']
    if (loc.pathname !== '/studio') window.scrollTo(0, 0)
  }, [loc.pathname])
  const isReport = loc.pathname === '/report'
  return (
    <>
      <a href="#main" className="sr-only">Skip to content</a>
      {!isReport && (
        <>
          <div className="notice">
            <span>Prototype · hypothetical courtyard · computed live in your browser</span>
            <span>Tatweer Hackathon 2026 · Al Dhafra Students Track</span>
          </div>
          <nav className="nav" aria-label="Primary">
            <Wordmark />
            <span className="eyebrow nav-desc">Climate-responsive public spaces</span>
            <div className="links">
              <NavLink to="/" end>Home</NavLink>
              <NavLink to="/studio">Studio</NavLink>
              <NavLink to="/results">Compare</NavLink>
              <NavLink to="/method">Method</NavLink>
            </div>
            <button className="btn sm ochre nav-demo" onClick={() => window.dispatchEvent(new CustomEvent('thil:demo'))}>Guided demo</button>
          </nav>
        </>
      )}
      <div id="main">
        <Suspense fallback={<div className="pageload eyebrow">Loading…</div>}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/studio" element={<Studio />} />
            <Route path="/results" element={<Results />} />
            <Route path="/report" element={<Report />} />
            <Route path="/method" element={<Method />} />
            <Route path="*" element={<div className="pageload"><h1 className="serif">Not found</h1><Link to="/">Return home</Link></div>} />
          </Routes>
        </Suspense>
      </div>
      <GuidedDemo />
    </>
  )
}
