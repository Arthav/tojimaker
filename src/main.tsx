import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Bell, ChartNoAxesCombined, ChevronDown, Dumbbell, Flame, House, Utensils } from 'lucide-react'
import { portrait, type Workout } from './catalog'
import { localDay } from './dates'
import { weeklyStreak } from './engine'
import { readData, saveData, storageKey, type Data } from './model'
import { AppContext, pages, type Page, type Sheet } from './ui'
import Home from './Home'
import { Details, Workouts } from './Workouts'
import { ProfileEditor } from './Profile'
import { Session, Ready } from './Session'
import { ProgramSheet, WalkEditor, Summary } from './Program'
import { MovementLibrary } from './Guide'
import { LevelSheet } from './Level'
import { Onboarding, needsSetup } from './Onboarding'
import { MealLog, Nutrition, WaterLog, WeightLog } from './Journal'
import Progress, { Streak } from './Progress'
import { Alerts, Hold, Safety, Settings } from './Settings'
import './styles.css'
import './features.css'
import './mobile.css'
import './coach.css'
import './journey.css'
import './level.css'

const icons = [House, Dumbbell, Utensils, ChartNoAxesCombined]
const currentPage = () => pages.find((page) => location.hash === '#' + page.toLowerCase()) ?? 'Home'
function App() {
  const [page, setPage] = useState(currentPage)
  const [initial] = useState(readData)
  const [data, setData] = useState(initial.data)
  const [blocked, setBlocked] = useState(initial.error)
  const [error, setError] = useState(false)
  const [sheet, open] = useState<Sheet>(null)
  const [today, setToday] = useState(localDay)
  const [message, toast] = useState('')
  const { profile } = data
  const guided = sheet?.kind === 'setup' && !data.active && !data.hold
  const onboarding = guided || (!blocked && needsSetup(data))
  const stamp = today + '-' + data.history.length + '-' + profile.configured
  function update(patch: Partial<Data>) {
    setData((d) => ({ ...d, ...patch }))
  }
  function go(next: Page) {
    open(null)
    location.hash = next.toLowerCase()
    window.scrollTo(0, 0)
  }
  function start(id: Workout) {
    if (data.hold) {
      open({ kind: 'hold' })
      return
    }
    if (!data.active) {
      if (!profile.configured) {
        open({ kind: 'profile', start: id })
        return
      }
      open({ kind: 'ready', id })
      return
    }
    open({ kind: 'session' })
  }
  useEffect(() => {
    if (blocked) return
    setError(!saveData(data))
  }, [data, blocked])
  useEffect(() => {
    const date = () => setToday(localDay())
    const hash = () => {
      setPage(currentPage())
      open(null)
      window.scrollTo(0, 0)
    }
    // Read the latest value, since several changes may arrive together after tab suspension.
    const sync = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== null) return
      const stored = readData()
      setBlocked(stored.error)
      if (!stored.error) {
        setData(stored.data)
        if (!stored.data.active) open((s) => (s?.kind === 'session' ? null : s))
      }
    }
    const timer = setInterval(date, 30000)
    window.addEventListener('storage', sync)
    window.addEventListener('hashchange', hash)
    document.addEventListener('visibilitychange', date)
    return () => {
      clearInterval(timer)
      window.removeEventListener('storage', sync)
      document.removeEventListener('visibilitychange', date)
      window.removeEventListener('hashchange', hash)
    }
  }, [])
  useEffect(() => {
    document.title = (onboarding ? 'Plan setup' : page) + ' — TojiMaker'
  }, [page, onboarding])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => toast(''), 3500)
    return () => clearTimeout(timer)
  }, [message])
  const streak = weeklyStreak(data.history, today)
  return (
    <AppContext.Provider value={{ data, update, today, open, go, toast, start }}>
      {onboarding ? (
        <Onboarding error={error || blocked} guided={guided} />
      ) : (
        <>
          <header className="topbar">
            <div className="wrap bar">
              <a
                className="logo"
                href="#home"
                aria-label="TojiMaker Home"
                onClick={() => window.scrollTo(0, 0)}
              >
                <img src="/mark.svg" alt="" />
                <span className="display">
                  Toji<em>Maker</em>
                </span>
              </a>
              <nav aria-label="Main">
                {pages.map((p, i) => {
                  const Icon = icons[i]
                  return (
                    <a
                      key={p}
                      href={'#' + p.toLowerCase()}
                      aria-current={page === p ? 'page' : undefined}
                      onClick={() => window.scrollTo(0, 0)}
                    >
                      <Icon />
                      {p}
                    </a>
                  )
                })}
              </nav>
              <div className="tools">
                <button
                  className="streak"
                  aria-label={'Training streak, ' + streak + ' weeks'}
                  onClick={() => open({ kind: 'streak' })}
                >
                  <Flame fill="currentColor" />
                  {streak}
                </button>
                <button
                  className="icon bell"
                  aria-label="Training updates"
                  onClick={() => {
                    update({ read: stamp })
                    open({ kind: 'alerts' })
                  }}
                >
                  <Bell />
                  {stamp !== data.read && <i />}
                </button>
                <button
                  className="avatar"
                  aria-label="Profile and settings"
                  onClick={() => open({ kind: 'settings' })}
                >
                  <img alt="" src={portrait(profile.build, profile.style, true)} />
                  <ChevronDown size={16} />
                </button>
              </div>
            </div>
          </header>
          <main className="wrap">
            {(error || blocked) && (
              <div role="alert" className="notice">
                Browser storage unavailable or unreadable. Changes are temporary. Export a backup before
                closing.
              </div>
            )}
            {page === 'Home' && <Home />}
            {page === 'Workouts' && <Workouts />}
            {page === 'Nutrition' && <Nutrition />}
            {page === 'Progress' && <Progress />}
          </main>
          <footer className="wrap">
            <button onClick={() => open({ kind: 'safety' })}>Training safety</button>
            <button onClick={() => open({ kind: 'settings' })}>Profile &amp; data</button>
          </footer>
          {message && !sheet && (
            <div className="toast" role="status">
              {message}
            </div>
          )}
          {sheet?.kind === 'profile' && (
            <ProfileEditor start={sheet.start} reviewing={sheet.reviewing} />
          )}
          {sheet?.kind === 'workout' && <Details id={sheet.id} />}
          {sheet?.kind === 'level' && <LevelSheet />}
          {sheet?.kind === 'session' && data.active && (
            <Session state={data.active} launch={sheet.launch} settings={sheet.settings} />
          )}
          {sheet?.kind === 'ready' && <Ready id={sheet.id} restDay={sheet.restDay} />}
          {sheet?.kind === 'learn' && <MovementLibrary />}
          {sheet?.kind === 'program' && <ProgramSheet />}
          {sheet?.kind === 'walk' && <WalkEditor />}
          {sheet?.kind === 'summary' && data.history.length > 0 && <Summary day={sheet.day} />}
          {sheet?.kind === 'weight' && <WeightLog day={sheet.day} />}
          {sheet?.kind === 'meal' && <MealLog day={sheet.day} entry={sheet.entry} />}
          {sheet?.kind === 'water' && <WaterLog day={sheet.day} />}
          {sheet?.kind === 'safety' && <Safety />}
          {sheet?.kind === 'alerts' && <Alerts />}
          {sheet?.kind === 'hold' && <Hold />}
          {sheet?.kind === 'streak' && <Streak />}
        </>
      )}
      {sheet?.kind === 'settings' && (
        <Settings
          restoreOnly={onboarding}
          replace={(d) => {
            // Only switch the current view once the replacement has been saved.
            if (!saveData(d)) return false
            setData(d)
            setBlocked(false)
            return true
          }}
        />
      )}
    </AppContext.Provider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js')
  })
}
