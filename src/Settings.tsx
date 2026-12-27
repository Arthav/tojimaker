import { useRef, useState } from 'react'
import {
  ChevronRight,
  Download,
  ExternalLink,
  HeartPulse,
  Trash2,
  Upload,
  ListChecks,
} from 'lucide-react'
import { workoutName } from './catalog'
import { adaptation, makePlan, minutes, recoveryMessage, scheduledFor } from './engine'
import { fresh, schema, type Data } from './model'
import { AdjustPlanButton, ProfileSummary } from './Profile'
import { SheetFrame, useApp } from './ui'
import { SoundSettings } from './sound'

export function Settings({
  replace,
  restoreOnly = false,
}: {
  replace: (data: Data) => boolean
  restoreOnly?: boolean
}) {
  const { data, open, toast, today } = useApp()
  const [pending, setPending] = useState<Data | 'erase' | null>(null)
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  function download() {
    const a = document.createElement('a')
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
    a.href = url
    a.download = 'TojiMaker-' + today + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
  async function read(input: File) {
    setError('')
    try {
      if (input.size > 5_000_000) throw new Error()
      setPending(schema.parse(JSON.parse(await input.text())))
    } catch {
      setError('Choose a valid TojiMaker JSON backup up to 5 MB.')
    }
  }
  return (
    <SheetFrame title={restoreOnly ? 'Import backup' : 'Profile & data'}>
      <div className="form-body">
        {pending ? (
          <>
            <h3>{pending === 'erase' ? 'Delete all local data?' : 'Replace your local data?'}</h3>
            {pending !== 'erase' && (
              <p>
                {pending.history.length} sessions · {pending.meals.length} meals ·{' '}
                {Object.keys(pending.weights).length} weigh-ins · {Object.keys(pending.water).length}{' '}
                days of water logs · {pending.saved.length} saved workouts
                {' · ' + Object.keys(pending.walks ?? {}).length + ' walking days'}
                {pending.active && ' · 1 unfinished workout'}
                {!!pending.practice?.length && ' · ' + pending.practice.length + ' skill entries'}
              </p>
            )}
            <p>
              Your current plan, active session and history on this browser will be{' '}
              {pending === 'erase' ? 'deleted' : 'replaced'}. This cannot be undone.
            </p>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button
              className={pending === 'erase' ? 'primary destructive' : 'primary'}
              onClick={() => {
                if (!replace(pending === 'erase' ? fresh() : pending)) {
                  setError(
                    'Couldn’t save changes. Your data is unchanged. Check browser storage and try again.',
                  )
                  return
                }
                open(null)
                toast(pending === 'erase' ? 'Local data cleared' : 'Backup restored')
              }}
            >
              {pending === 'erase' ? 'Delete all data' : 'Restore backup'}
            </button>
            <button
              className="secondary"
              onClick={() => {
                setPending(null)
                setError('')
              }}
            >
              Cancel
            </button>
          </>
        ) : restoreOnly ? (
          <div className="stack">
            <p>Choose your TojiMaker JSON backup to restore your saved plan, XP and journal.</p>
            <button className="primary" onClick={() => file.current?.click()}>
              Choose backup
            </button>
            <input
              ref={file}
              type="file"
              hidden
              accept=".json,application/json"
              onChange={(e) => {
                if (e.target.files?.[0]) void read(e.target.files[0])
                e.target.value = ''
              }}
            />
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
        ) : (
          <>
            <ProfileSummary />
            <SoundSettings />
            <div className="list">
              <AdjustPlanButton />
              {!data.active && !data.hold && (
                <button className="option" onClick={() => open({ kind: 'setup' })}>
                  <ListChecks />
                  Guided setup
                </button>
              )}
              <button className="option" onClick={() => open({ kind: 'safety' })}>
                <HeartPulse />
                Training safety
              </button>
            </div>
            <div className="stack">
              <h3>Local data</h3>
              <p>
                Saved only in this browser on this site. To switch sites or devices, export a backup here
                and import it there. Keep the file private. It contains unencrypted health data.
              </p>
              <div className="list">
                <button className="option" onClick={download}>
                  <Download />
                  Export backup
                </button>
                <button className="option" onClick={() => file.current?.click()}>
                  <Upload />
                  Import backup
                </button>
                <input
                  ref={file}
                  type="file"
                  hidden
                  accept=".json,application/json"
                  onChange={(e) => {
                    if (e.target.files?.[0]) void read(e.target.files[0])
                    e.target.value = ''
                  }}
                />
                <button
                  className="option danger"
                  onClick={() => {
                    setError('')
                    setPending('erase')
                  }}
                >
                  <Trash2 />
                  Delete data
                </button>
              </div>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </SheetFrame>
  )
}

export function Safety({ back }: { back?: () => void }) {
  return (
    <SheetFrame title="Training safety" onBack={back} onClose={back}>
      <div className="form-body">
        <h3>General fitness for adults</h3>
        <p>
          Choose a level you can do comfortably. Warm up, use a clear space, and take extra rest whenever
          you need it. Only use sturdy, non-slip supports.
        </p>
        <p>
          {recoveryMessage} Consult a healthcare professional before starting if you’re pregnant,
          recently gave birth or are unsure whether a routine is suitable.
        </p>
        <p>
          These plans use your settings, logged sets and feedback. They can’t diagnose conditions or
          predict a body shape. A qualified clinician can help you decide whether a weight goal is
          appropriate.
        </p>
        <details className="limits">
          <summary>How strength targets work</summary>
          <p>
            TojiMaker builds sessions from its own exercise library. Start with a manageable weight. For
            two dumbbells, log the weight of one. Stop before your form breaks down.
          </p>
          <p>
            Meet every set comfortably to build reps. After two days at 12 reps in every set with the
            same weight, the app may suggest a small increase. Keep your weight if the next jump feels
            too big.
          </p>
          <p>These are general starting points. The exact targets and rest times are app defaults.</p>
          <a
            className="option"
            href="https://pubmed.ncbi.nlm.nih.gov/41843416/"
            target="_blank"
            rel="noreferrer"
          >
            ACSM resistance training review <ExternalLink />
          </a>
          <a
            className="option"
            href="https://pubmed.ncbi.nlm.nih.gov/38286426/"
            target="_blank"
            rel="noreferrer"
          >
            Study on adding reps or weight <ExternalLink />
          </a>
        </details>
        <div className="list">
          <a
            className="option"
            href="https://www.nhs.uk/live-well/exercise/how-to-warm-up-before-exercising/"
            target="_blank"
            rel="noreferrer"
          >
            NHS warm-up &amp; safety guide <ExternalLink />
          </a>
          <a
            className="option"
            href="https://www.nhs.uk/live-well/exercise/how-to-stretch-after-exercising/"
            target="_blank"
            rel="noreferrer"
          >
            NHS cooldown stretches <ExternalLink />
          </a>
          <a
            className="option"
            href="https://www.cdc.gov/physical-activity-basics/guidelines/adults.html"
            target="_blank"
            rel="noreferrer"
          >
            CDC activity guidelines <ExternalLink />
          </a>
          <a
            className="option"
            href="https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html"
            target="_blank"
            rel="noreferrer"
          >
            CDC healthy weight guide <ExternalLink />
          </a>
        </div>
      </div>
    </SheetFrame>
  )
}
export function Hold() {
  const { open } = useApp()
  return (
    <SheetFrame title="Training paused">
      <div className="form-body">
        <p>Your last session included pain or discomfort. {recoveryMessage}</p>
        <p>Resume only when it’s safe. Your next training session uses easier targets.</p>
        <button className="primary" onClick={() => open(null)}>
          Keep plan paused
        </button>
        <button className="link center" onClick={() => open({ kind: 'profile', reviewing: true })}>
          I’m ready to review and resume
        </button>
      </div>
    </SheetFrame>
  )
}
export function Alerts() {
  const { data, today, open, go } = useApp()
  const id = data.active?.plan.id ?? scheduledFor(data, today)
  const done = data.history.some((log) => log.day === today && log.complete)
  return (
    <SheetFrame title="Training updates">
      <div className="form-body">
        <button
          className="update"
          onClick={() => {
            if (data.hold) open({ kind: 'hold' })
            else if (done && !data.active) go('Progress')
            else open({ kind: 'workout', id })
          }}
        >
          <div>
            <h3>
              {data.hold
                ? 'Training on hold'
                : data.active
                  ? 'Finish your session'
                  : done
                    ? 'Workout completed'
                    : id === 'flow'
                      ? 'Recovery day'
                      : 'Today’s workout'}
            </h3>
            <p>
              {data.hold
                ? recoveryMessage
                : done && !data.active
                  ? 'Review your workout in Progress.'
                  : workoutName(id) +
                    ' · ' +
                    minutes(
                      data.active?.plan ??
                        makePlan(id, data.profile, data.adjustment, data.history, today),
                    ) +
                    ' min'}
            </p>
          </div>
          <ChevronRight />
        </button>
        {!data.profile.configured && (
          <button className="update" onClick={() => open({ kind: 'profile' })}>
            <div>
              <h3>Personalize your plan</h3>
              <p>Set your current ability, schedule and equipment.</p>
            </div>
            <ChevronRight />
          </button>
        )}
        {!!data.history.length && !data.hold && !data.history[0].plan.targets && (
          <p>{adaptation(data.profile, data.adjustment, 'right')}</p>
        )}
      </div>
    </SheetFrame>
  )
}
