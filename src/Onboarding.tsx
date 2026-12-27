import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Clock3,
  Dumbbell,
  Image as ImageIcon,
  Import,
  ShieldCheck,
} from 'lucide-react'
import { builds, moves, workoutName, type Build } from './catalog'
import { pretty, weekNames } from './dates'
import { makePlan, scheduledFor, upcoming } from './engine'
import { character, experience, rewards } from './experience'
import { equipment, suggestedMinutes, type Data, type Profile } from './model'
import { usePlanDraft } from './Profile'
import { nextStep, readSetupDraft, useSetupSteps } from './setupDraft'
import { BuildChoices, headings, SetupProgress, SetupQuestion } from './SetupQuestion'
import { SoundButton } from './sound'
import { useApp } from './ui'

export function setupMode(data: Data) {
  if (data.profile.configured || data.active || data.hold) return null
  return data.skippedIntro || data.history.length ? 'profile' : 'intro'
}

function FirstQuest({ profile, adjustment }: { profile: Profile; adjustment: number }) {
  const { data, today } = useApp()
  const draft = { ...data, profile, adjustment }
  const status = experience(data, today)
  const prize = rewards.session + ((status.days + 1) % rewards.cycle === 0 ? rewards.bonus : 0)
  const id = scheduledFor(draft, today)
  const { date, plan } =
    id === 'flow' || status.completed
      ? upcoming(draft, today)
      : { date: today, plan: makePlan(id, profile, draft.adjustment) }
  return (
    <div className="first-quest">
      <div className="quest-title">
        <span>
          {data.profile.configured ? 'Next' : 'First'} quest ·{' '}
          {date === today ? 'Today' : pretty(date, { weekday: 'short', month: 'short', day: 'numeric' })}
        </span>
        <b>+{prize} XP</b>
      </div>
      <h2 className="display">{workoutName(plan.id)}</h2>
      <p>
        <Clock3 size={16} />
        {profile.minutes} min · {plan.rounds} {plan.rounds === 1 ? 'round' : 'rounds'} · {plan.work}s
        work / {60 - plan.work}s rest
      </p>
      <p>
        <Dumbbell size={16} />
        {equipment(plan.exercises)}
      </p>
      <div className="quest-moves">
        {plan.exercises.map((m) => (
          <div key={m}>
            <img alt="" src={'/demos/' + m + '.webp'} />
            <span>{moves[m][0]}</span>
          </div>
        ))}
      </div>
      <p>
        {date !== today && !status.completed && 'Today is a rest day. '}Includes a 6-minute warm-up and
        4-minute cooldown.
      </p>
    </div>
  )
}

export function Onboarding({ error, guided }: { error: boolean; guided: boolean }) {
  const { data, update, go, open, look } = useApp()
  const [restored] = useState(readSetupDraft)
  const existing = data.profile.configured
  const [build, setBuild] = useState<Build | undefined>(
    restored?.selected ? restored.choices.build : existing ? data.profile.build : undefined,
  )
  const [timeChosen, chooseTime] = useState(restored?.timeChosen ?? existing)
  const draft = usePlanDraft(
    existing ? undefined : suggestedMinutes[data.profile.level],
    restored?.choices,
  )
  const { p, edit, profile, weights, adjustment } = draft
  const { question, next, leave, validDays } = useSetupSteps(restored, guided, !!build, timeChosen, p)
  const pickingBuild = question === 'build'
  const reviewing = question === 'review'
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    title.current?.focus({ preventScroll: true })
  }, [question])

  const canContinue = !!build && (validDays || (question !== 'days' && !reviewing))
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!canContinue) return
    if (!reviewing) {
      next()
      return
    }
    // Apply the reviewed choices together and preserve the rest of the local journal.
    leave(() => {
      update({ profile, weights, adjustment, skippedIntro: undefined })
      go('Home')
    })
  }
  return (
    <div className={'intro stage-' + question + ' theme-' + profile.build}>
      <header className="intro-bar">
        <div className="logo">
          <img src="/mark.svg" alt="" />
          <span className="display">
            Toji<em>Maker</em>
          </span>
        </div>
        <SoundButton />
        {pickingBuild && guided ? (
          <button type="button" className="link" onClick={() => leave(() => open(null))}>
            Cancel
          </button>
        ) : pickingBuild ? (
          <button
            data-cue="page"
            type="button"
            className="link"
            onClick={() => {
              leave(() => update({ skippedIntro: true }))
              window.scrollTo(0, 0)
            }}
          >
            Explore first
            <ArrowRight size={16} />
          </button>
        ) : (
          <button type="button" className="link" data-cue="close" onClick={() => history.back()}>
            <ArrowLeft size={16} />
            Back
          </button>
        )}
      </header>
      <main className="intro-main">
        <SetupProgress step={question} />
        {error && (
          <p role="alert" className="notice">
            Browser storage is unavailable. Changes will only last until you close this page.
          </p>
        )}
        <form className="intro-form" onSubmit={submit}>
          <div className="setup-content" key={question}>
            <div className="setup-heading">
              {!pickingBuild && (
                <div className="setup-art">
                  <img src={character(profile.build, p.style, look.letter)} alt="" />
                </div>
              )}
              <h1 className="display" tabIndex={-1} ref={title}>
                {headings[question][0]} <em>{headings[question][1]}</em>
              </h1>
              {pickingBuild && (
                <div className="intro-switch">
                  <p>What do you want to train for?</p>
                  <button
                    type="button"
                    className="link"
                    onClick={() => edit({ style: p.style ? 0 : 1 })}
                  >
                    <ImageIcon size={16} />
                    Switch artwork
                  </button>
                </div>
              )}
              {reviewing && (
                <p>
                  {builds[profile.build].name} · {profile.level} · {profile.weeks} weeks
                </p>
              )}
            </div>
            {pickingBuild && (
              <BuildChoices
                selected={build}
                style={p.style}
                onPick={(choice) => {
                  setBuild(choice)
                  edit({ build: choice })
                }}
              />
            )}
            {!pickingBuild && !reviewing && (
              <div className="questions">
                <SetupQuestion
                  step={question}
                  draft={draft}
                  next={next}
                  timeChosen={timeChosen}
                  chooseTime={chooseTime}
                />
              </div>
            )}
            {reviewing && (
              <div className="questions review-plan">
                <div className="plan-days" aria-label="Weekly schedule">
                  {weekNames.map((day, i) => (
                    <div key={day} className={profile.days.includes(i) ? 'training' : ''}>
                      {day}
                      <span>
                        {profile.days.includes(i) ? (
                          <Dumbbell aria-label="Training" size={17} />
                        ) : (
                          <span aria-label="Rest">–</span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
                {validDays && <FirstQuest profile={profile} adjustment={adjustment} />}
                <p className="setup-hint">
                  <BadgeCheck size={20} />
                  {!existing && 'Finish a session to reach Level 2. '}Your feedback sets the pace for the
                  next workout.
                </p>
              </div>
            )}
          </div>
          <div className="setup-actions">
            {pickingBuild && !guided ? (
              <button
                type="button"
                className="link import-intro"
                onClick={() => open({ kind: 'settings' })}
              >
                <Import size={16} />
                Import backup
              </button>
            ) : (
              <span className="local-hint">
                <ShieldCheck size={17} />
                Stays on this device
              </span>
            )}
            <button
              type="submit"
              className="primary"
              data-cue={reviewing ? 'save' : 'page'}
              disabled={!canContinue}
            >
              {reviewing
                ? 'Save my plan'
                : nextStep(question) === 'review'
                  ? 'Preview plan'
                  : 'Continue'}
              <ArrowRight size={19} />
            </button>
          </div>
        </form>
      </main>
    </div>
  )
}
