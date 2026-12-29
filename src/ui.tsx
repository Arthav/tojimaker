import { MediaImage } from './MediaImage'
import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChartNoAxesColumnIncreasing,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Dumbbell,
  Repeat2,
  X,
} from 'lucide-react'
import { shift, pretty } from './dates'
import { minutes } from './engine'
import type { Move, Workout } from './catalog'
import type { Period } from './volume'
import type { Skill } from './progression'
import type { Family } from './assessment'
import type { experience, Gain, Rank } from './experience'
import { feedback, pendingFeedback } from './sound'
import { setCount, type Data, type Meal, type Plan, type Update } from './model'

export const pages = ['Home', 'Workouts', 'Skills', 'Nutrition', 'Progress'] as const
export type Page = (typeof pages)[number]
export type Sheet =
  | { kind: 'skill'; move: Skill }
  | { kind: 'challenge'; move: Skill }
  | { kind: 'assess'; family: Family }
  | { kind: 'evolution'; fromLevel?: boolean; showUnlock?: boolean }
  | { kind: 'records'; series?: string }
  | { kind: 'volume'; move: Move; period: Period }
  | { kind: 'profile'; start?: Workout; reviewing?: boolean; automatic?: boolean }
  | { kind: 'workout'; id: Workout }
  | { kind: 'ready'; id: Workout; restDay?: boolean }
  | { kind: 'summary'; day?: string; gain?: Gain }
  | { kind: 'walkReward'; gain: Gain }
  | { kind: 'walk' | 'program' | 'learn' | 'level' | 'setup' }
  | { kind: 'weight' | 'water'; day: string }
  | { kind: 'meal'; day: string; entry?: Meal }
  | { kind: 'session'; launch?: boolean; settings?: { voice: boolean; vibrate: boolean } }
  | { kind: 'alerts' | 'settings' | 'hold' | 'streak' | 'safety' }
  | null
export type AppState = {
  xp: ReturnType<typeof experience>
  look: Rank
  data: Data
  update: Update
  today: string
  open: (sheet: Sheet) => void
  go: (page: Page) => void
  toast: (text: string) => void
  start: (id: Workout) => void
}
export const AppContext = createContext<AppState | null>(null)
export const useApp = () => useContext(AppContext)!

export function Heading({
  children,
  action,
  art,
}: {
  children: ReactNode
  action?: ReactNode
  art?: 'sword' | 'potions' | 'medal'
}) {
  return (
    <div className={art ? 'chapter' : 'section-head'} data-art={art}>
      {art && <MediaImage src={'/art/' + art + '.webp'} alt="" />}
      <h2>
        <span className="display">{children}</span>
      </h2>
      {action}
    </div>
  )
}
export function Meta({ plan }: { plan: Plan }) {
  const circuit = plan.layout?.format === 'circuit'
  return (
    <div className="meta">
      <span>
        <Clock3 />
        {plan.targets ? '~' : ''}
        {minutes(plan)} min
      </span>
      <span>
        {circuit ? <Repeat2 /> : <Dumbbell />}
        {circuit
          ? plan.rounds + (plan.rounds === 1 ? ' round' : ' rounds')
          : plan.targets
            ? setCount(plan) + ' sets'
            : plan.exercises.length + ' main moves'}
      </span>
      <span>
        <ChartNoAxesColumnIncreasing />
        {plan.level}
      </span>
    </div>
  )
}
// Native scrollIntoView does not account for the sticky sheet actions.
export function revealInSheet(content: HTMLElement | null) {
  const dialog = content?.closest('dialog')
  if (!dialog || !content) return
  const header = dialog.querySelector('.sheet-title')?.getBoundingClientRect()
  const footer = dialog.querySelector('.sheet-foot')?.getBoundingClientRect()
  if (!header || !footer) return
  const rect = content.getBoundingClientRect()
  const distance = Math.min(rect.bottom - footer.top + 12, rect.top - header.bottom - 12)
  if (distance > 0) dialog.scrollTop += distance
}

export function SheetFrame({
  title,
  children,
  onBack,
  wide = false,
  onClose,
}: {
  title: string
  children: ReactNode
  onBack?: () => void
  wide?: boolean
  onClose?: () => void
}) {
  const { open } = useApp()
  const dialog = useRef<HTMLDialogElement>(null)
  function close() {
    feedback('close')
    if (onClose) onClose()
    else open(null)
  }
  useLayoutEffect(() => {
    pendingFeedback('open')
  }, [title])
  // Close before React removes the dialog so the browser can restore focus to its trigger.
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={wide ? 'sheet wide' : 'sheet'}
      ref={dialog}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="sheet-inner">
        <header className="sheet-title">
          {onBack && (
            <button className="icon" data-cue="close" onClick={onBack} aria-label="Back">
              <ArrowLeft />
            </button>
          )}
          <h2 className="display" id="dialog-title">
            {title}
          </h2>
          <button className="icon subtle" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function DateControl({ day, change }: { day: string; change: (d: string) => void }) {
  const { today } = useApp()
  return (
    <div className="date-control">
      <button className="icon" aria-label="Previous day" onClick={() => change(shift(day, -1))}>
        <ChevronLeft />
      </button>
      <button onClick={() => change(today)}>
        {day === today ? 'Today' : pretty(day, { month: 'short', day: 'numeric', year: 'numeric' })}
      </button>
      <button
        className="icon"
        aria-label="Next day"
        disabled={day >= today}
        onClick={() => change(shift(day, 1))}
      >
        <ChevronRight />
      </button>
    </div>
  )
}
export function Choices<T extends string | number>({
  items,
  value,
  change,
  label,
  name,
}: {
  items: readonly T[]
  value: T
  change: (v: T) => void
  label: string
  name?: (v: T) => string
}) {
  return (
    <div className="choices" role="group" aria-label={label}>
      {items.map((item) => (
        <button type="button" aria-pressed={value === item} key={item} onClick={() => change(item)}>
          {name ? name(item) : item}
        </button>
      ))}
    </div>
  )
}
export function TextLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button className="link" onClick={onClick}>
      {children}
      <ArrowRight size={16} />
    </button>
  )
}
