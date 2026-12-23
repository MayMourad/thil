import { lazy, Suspense, useEffect } from 'react'
import { NavLink, Route, Routes, useLocation, Link } from 'react-router-dom'
import GuidedDemo from './demo/GuidedDemo'
import { useLang, useT } from './i18n'
import LangToggle from './components/LangToggle'

const Landing = lazy(() => import('./landing/LandingPage'))
const Studio = lazy(() => import('./studio/StudioPage'))
const Results = lazy(() => import('./results/ResultsPage'))
const Report = lazy(() => import('./report/ReportPage'))
const Method = lazy(() => import('./method/MethodPage'))

export function Wordmark() {
  const t = useT()
  return (
    <Link to="/" className="wordmark" aria-label={t('THIL — ظل, home')}>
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
  const t = useT()
  const lang = useLang((s) => s.lang)
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang])
  useEffect(() => {
    document.title = t(TITLES[loc.pathname] ?? TITLES['/'])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loc.pathname, lang])
  useEffect(() => {
    if (loc.pathname !== '/studio') window.scrollTo(0, 0)
  }, [loc.pathname])
  const isReport = loc.pathname === '/report'
  return (
    <>
      <a href="#main" className="sr-only">{t('Skip to content')}</a>
      {!isReport && (
        <>
          <div className="notice">
            <span>{t('Prototype · hypothetical courtyard · computed live in your browser')}</span>
            <span>{t('Tatweer Hackathon 2026 · Al Dhafra Students Track')}</span>
          </div>
          <nav className="nav" aria-label={t('Primary')}>
            <Wordmark />
            <span className="eyebrow nav-desc">{t('Climate-responsive public spaces')}</span>
            <div className="links">
              <NavLink to="/" end>{t('Home')}</NavLink>
              <NavLink to="/studio">{t('Studio')}</NavLink>
              <NavLink to="/results">{t('Compare')}</NavLink>
              <NavLink to="/method">{t('Method')}</NavLink>
            </div>
            <LangToggle />
            <button className="btn sm ochre nav-demo" onClick={() => window.dispatchEvent(new CustomEvent('thil:demo'))}>{t('Guided demo')}</button>
          </nav>
        </>
      )}
      <div id="main">
        <Suspense fallback={<div className="pageload eyebrow">{t('Loading…')}</div>}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/studio" element={<Studio />} />
            <Route path="/results" element={<Results />} />
            <Route path="/report" element={<Report />} />
            <Route path="/method" element={<Method />} />
            <Route path="*" element={<div className="pageload"><h1 className="serif">{t('Not found')}</h1><Link to="/">{t('Return home')}</Link></div>} />
          </Routes>
        </Suspense>
      </div>
      <GuidedDemo />
    </>
  )
}
