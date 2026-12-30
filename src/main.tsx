import { MediaImage } from './MediaImage'
import { loadAnalytics } from './analytics'
import { StrictMode, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bell,
  ChartNoAxesCombined,
  ChevronDown,
  Dumbbell,
  Flame,
  House,
  Utensils,
  Waypoints,
} from 'lucide-react'
import type { Workout } from './catalog'
import { character, equipped, experience } from './experience'
import { SoundButton, useInteractionFeedback, pendingFeedback } from './sound'
import { Skills, SkillSheet, Evolution } from './Skills'
import { ChallengeSheet } from './Challenges'
import { AssessmentSheet } from './AssessmentSheet'
import { assessmentPatch } from './assessment'
import { RecordSheet } from './Records'
import { localDay } from './dates'
import { weeklyStreak } from './engine'
import { clockKey, readData, saveData, storageKey, type Data } from './model'
import { AppContext, pages, type Page, type Sheet } from './ui'
import Home from './Home'
import { Details, Workouts } from './Workouts'
import { ProfileEditor } from './Profile'
import { Session, Ready } from './Session'
import { ProgramSheet, WalkEditor, Summary } from './Program'
import { WalkReward } from './Victory'
import { MovementLibrary } from './Guide'
import { LevelSheet } from './Level'
import { Onboarding, setupMode } from './Onboarding'
import { clearSetupDraft, readSetupDraft } from './setupDraft'
import { MealLog, Nutrition, WaterLog, WeightLog } from './Journal'
import Progress, { Streak } from './Progress'
import { VolumeSheet } from './TrainingStats'
import { Alerts, Hold, Safety, Settings } from './Settings'
import './styles.css'
import './features.css'
import './mobile.css'
import './coach.css'
import './journey.css'
import './level.css'
import './skills.css'
import './awakening.css'
import './chapters.css'
import './victory.css'

const icons = [House, Dumbbell, Waypoints, Utensils, ChartNoAxesCombined]
const currentPage = () => pages.find((page) => location.hash === '#' + page.toLowerCase()) ?? 'Home'
function App() {
  const [page, setPage] = useState(currentPage)
  const [initial] = useState(readData)
  const [data, setData] = useState(initial.data)
  const [blocked, setBlocked] = useState(initial.error)
  const [error, setError] = useState(false)
  const setup = blocked ? null : setupMode(data)
  // Only prompt at launch so closing the form lets the user explore until the next visit.
  const [sheet, setSheet] = useState<Sheet>(() => {
    if (!blocked && !data.active && !data.hold && readSetupDraft()?.guided) return { kind: 'setup' }
    return setup === 'profile' ? { kind: 'profile', automatic: true } : null
  })
  function open(next: Sheet) {
    pendingFeedback(next ? 'open' : 'close')
    setSheet(next)
  }
  const [today, setToday] = useState(localDay)
  const [message, toast] = useState('')
  const { profile } = data
  useInteractionFeedback()
  const xp = useMemo(
    () => experience({ history: data.history, walks: data.walks }, today),
    [data.history, data.walks, today],
  )
  const look = equipped(xp.rank, data.outfit)
  const guided = sheet?.kind === 'setup' && !data.active && !data.hold
  const onboarding = guided || setup === 'intro'
  const stamp = today + '-' + data.history.length + '-' + profile.configured
  function update(patch: Partial<Data>) {
    setData((d) => ({ ...d, ...patch }))
  }
  function go(next: Page) {
    pendingFeedback('page')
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
      setSheet(null)
      window.scrollTo(0, 0)
    }
    // Read the latest value, since several changes may arrive together after tab suspension.
    const sync = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== clockKey && event.key !== null) return
      const stored = readData(event.key === clockKey)
      setBlocked(stored.error)
      if (!stored.error) {
        setData(stored.data)
        setSheet((s) => {
          if (s?.kind === 'session' && !stored.data.active) return null
          // Completing setup in another tab makes the launch prompt obsolete.
          if (s?.kind === 'profile' && s.automatic && setupMode(stored.data) !== 'profile') return null
          return s
        })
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
  const streak = useMemo(() => weeklyStreak(data.history, today), [data.history, today])
  return (
    <AppContext.Provider value={{ data, update, today, open, go, toast, start, xp, look }}>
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
                <SoundButton />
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
                  <MediaImage
                    alt=""
                    src={character(profile.build, profile.style, look.letter, true)}
                    style={{ borderColor: look.tint }}
                  />
                  <ChevronDown size={16} />
                </button>
              </div>
            </div>
          </header>
          <main className="wrap" key={page} data-page={page}>
            {(error || blocked) && (
              <div role="alert" className="notice">
                Browser storage unavailable or unreadable. Changes are temporary. Export a backup before
                closing.
              </div>
            )}
            {page === 'Home' && <Home />}
            {page === 'Workouts' && <Workouts />}
            {page === 'Skills' && <Skills />}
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
          {sheet?.kind === 'skill' && <SkillSheet key={sheet.move} move={sheet.move} />}
          {sheet?.kind === 'challenge' && <ChallengeSheet key={sheet.move} move={sheet.move} />}
          {sheet?.kind === 'assess' && (
            <AssessmentSheet
              player={data}
              family={sheet.family}
              cancel={() => open(null)}
              finish={(result) => {
                update(assessmentPatch(data, today, result))
                open(null)
                toast('Assessment saved for future workouts')
              }}
            />
          )}
          {sheet?.kind === 'evolution' && (
            <Evolution fromLevel={sheet.fromLevel} showUnlock={sheet.showUnlock} />
          )}
          {sheet?.kind === 'records' && <RecordSheet series={sheet.series} />}
          {sheet?.kind === 'volume' && <VolumeSheet move={sheet.move} period={sheet.period} />}
          {sheet?.kind === 'session' && data.active && (
            <Session state={data.active} launch={sheet.launch} settings={sheet.settings} />
          )}
          {sheet?.kind === 'ready' && <Ready id={sheet.id} restDay={sheet.restDay} />}
          {sheet?.kind === 'learn' && <MovementLibrary />}
          {sheet?.kind === 'program' && <ProgramSheet />}
          {sheet?.kind === 'walk' && <WalkEditor />}
          {sheet?.kind === 'summary' && data.history.length > 0 && (
            <Summary day={sheet.day} gain={sheet.gain} />
          )}
          {sheet?.kind === 'walkReward' && <WalkReward gain={sheet.gain} />}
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
            clearSetupDraft()
            setData(d)
            setBlocked(false)
            return true
          }}
        />
      )}
    </AppContext.Provider>
  )
}

void loadAnalytics()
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
