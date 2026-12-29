import { workoutEquipment } from './routine'
import { mixedRounds, planText, previewText } from './strength'
import { MediaImage, preloadPreviews } from './MediaImage'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  ChevronsRight,
  Clock3,
  Dumbbell,
  Image as ImageIcon,
  Import,
  ShieldCheck,
} from 'lucide-react'
import { Arena, PlayerArt } from './Awakening'
import { builds, moves, priorities, workoutName, type Build } from './catalog'
import { pretty, weekNames } from './dates'
import { planForDay, minutes, scheduledFor, upcoming } from './engine'
import { nextSessionXP } from './experience'
import { equipment, movementLimits, suggestedMinutes, type Data } from './model'
import { usePlanDraft } from './Profile'
import { AssessmentSheet } from './AssessmentSheet'
import { assessmentPatch, type Assessment } from './assessment'
import { nextGuidedStep, readSetupDraft, useSetupSteps } from './setupDraft'
import { BuildChoices, headings, SetupProgress, SetupQuestion } from './SetupQuestion'
import { SoundButton } from './sound'
import { useApp } from './ui'

export function setupMode(data: Data) {
  if (data.profile.configured || data.active || data.hold) return null
  return data.skippedIntro || data.history.length ? 'profile' : 'intro'
}

function FirstQuest({ draft }: { draft: Data }) {
  const { data, today, xp: status } = useApp()
  const { profile } = draft
  const prize = nextSessionXP(status.days)
  const limits = movementLimits(profile)
  const id = scheduledFor(draft, today)
  const { date, plan } =
    id === 'flow' || status.completed
      ? upcoming(draft, today)
      : { date: today, plan: planForDay(draft, id, today) }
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
        {plan.targets ? '~' : ''}
        {minutes(plan)} min · {planText(plan)}
      </p>
      <p>
        <Dumbbell size={16} />
        {equipment(workoutEquipment(plan))}
      </p>
      {limits && (
        <p>
          <BadgeCheck size={16} />
          {limits}
        </p>
      )}
      {plan.targets && plan.layout?.format === 'circuit' && plan.rounds > 1 && (
        <span className="round-header">{mixedRounds(plan) ? 'Sets per exercise' : 'Each round'}</span>
      )}
      <div className="quest-moves" data-count={plan.exercises.length}>
        {plan.exercises.map((m, i) => (
          <div key={m}>
            <MediaImage thumbnail alt="" src={'/demos/' + m + '.webp'} />
            <span>{moves[m][0]}</span>
            {plan.targets && <small>{previewText(plan, i)}</small>}
          </div>
        ))}
      </div>
      <p>
        {date !== today && !status.completed && 'Today is a rest day. '}Includes 6 min warm-up and 4 min
        cooldown.
      </p>
    </div>
  )
}

export function Onboarding({ error, guided }: { error: boolean; guided: boolean }) {
  const { data, update, go, open, xp, today } = useApp()
  const [restored] = useState(() => {
    // An unfinished first visit can remain in this tab after a plan is saved elsewhere.
    // Reopening the editor must start from the saved profile in that case.
    const saved = readSetupDraft()
    return saved?.guided === guided ? saved : undefined
  })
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
  const [assessment, assess] = useState<Assessment | undefined>(restored?.assessment)
  const [retaking, retake] = useState(false)
  const { question, next, leave, validDays } = useSetupSteps(
    restored,
    guided,
    !!build,
    timeChosen,
    p,
    assessment,
  )
  const pickingBuild = question === 'build'
  const reviewing = question === 'review'
  const player = { ...data, profile, adjustment }
  const results = !existing && assessment ? assessmentPatch(player, today, assessment) : {}
  const assessing = reviewing && !existing && (!assessment || retaking)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    if (question === 'focus') void preloadPreviews()
    title.current?.focus({ preventScroll: true })
  }, [question])

  const canContinue =
    !!build && (validDays || (question !== 'days' && question !== 'schedule' && !reviewing))
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!canContinue || assessing) return
    if (!reviewing) {
      next()
      return
    }
    // Apply the reviewed choices together and preserve the rest of the local journal.
    leave(() => {
      update({ profile, weights, adjustment, skippedIntro: undefined, ...results })
      go('Home')
    })
  }
  return (
    <div className={'intro stage-' + question} data-build={build}>
      <Arena />
      <header className="intro-bar">
        <div className="logo">
          <img src="/mark.svg" alt="" />
          <span className="display">
            Toji<em>Maker</em>
          </span>
        </div>
        <SetupProgress step={question} guided />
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
        {error && (
          <p role="alert" className="notice">
            Browser storage is unavailable. Changes will only last until you close this page.
          </p>
        )}
        <form className="intro-form" onSubmit={submit}>
          <div className="setup-content" key={question}>
            <div className="setup-heading">
              {pickingBuild ? (
                <div className="player-status">
                  <span>Level {xp.level}</span>
                  <i aria-hidden="true" />
                  <span>Rank {xp.rank.letter}</span>
                </div>
              ) : (
                <div className="setup-art">
                  <PlayerArt build={profile.build} style={p.style} />
                </div>
              )}
              <h1 className="display" tabIndex={-1} ref={title}>
                {reviewing && profile.playerName ? (
                  <>
                    <bdi>{profile.playerName}</bdi>’s <em>plan</em>
                  </>
                ) : (
                  <>
                    {headings[question][0]} <em>{headings[question][1]}</em>
                  </>
                )}
              </h1>
              {reviewing && (
                <p>
                  {builds[profile.build].name} · {profile.returning ? 'Returning' : profile.level} ·{' '}
                  {profile.weeks} weeks
                  {profile.priority && (
                    <span className="plan-focus">
                      {priorities[profile.priority]} every third session
                    </span>
                  )}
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
                {!existing && (
                  <button className="link" type="button" onClick={() => retake(true)}>
                    Review fitness assessment
                  </button>
                )}
                {validDays && <FirstQuest draft={{ ...player, ...results }} />}
                <p className="setup-hint">
                  <BadgeCheck size={19} />
                  {xp.level === 1
                    ? 'Finish a workout to reach Level 2.'
                    : 'Your logged sets and feedback guide your next targets.'}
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
                : nextGuidedStep(question) === 'review'
                  ? 'Preview plan'
                  : 'Continue'}
              <ChevronsRight size={21} />
            </button>
            {pickingBuild && (
              <button
                type="button"
                className="link intro-switch"
                onClick={() => edit({ style: p.style ? 0 : 1 })}
              >
                <ImageIcon size={17} />
                Switch artwork
              </button>
            )}
          </div>
        </form>
      </main>
      {assessing && (
        <AssessmentSheet
          player={player}
          previous={assessment}
          cancel={() => (assessment ? retake(false) : history.back())}
          finish={(levels) => {
            assess(levels)
            retake(false)
          }}
        />
      )}
    </div>
  )
}
