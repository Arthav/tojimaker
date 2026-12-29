import { useState } from 'react'
import { Check, ChevronRight, RotateCcw } from 'lucide-react'
import { availableSteps, type Assessment, type Family } from './assessment'
import { moves } from './catalog'
import { coaching } from './coaching'
import { Film } from './Guide'
import { MediaImage } from './MediaImage'
import { equipment, isHold, type Data } from './model'
import { skillTree, trialAmount, type Skill } from './progression'
import { SheetFrame, useApp } from './ui'
import './assessment.css'

type Props = {
  player: Data
  family?: Family
  previous?: Assessment
  finish: (results: Assessment) => void
  cancel: () => void
}

export function AssessmentSheet({ player, family, previous, finish, cancel }: Props) {
  const { today, update, open } = useApp()
  const [results, setResults] = useState<Assessment>(previous ?? {})
  const [amounts, setAmounts] = useState<Partial<Record<Skill, string>>>(() =>
    Object.fromEntries(
      Object.entries(previous?.capacity ?? {}).map(([move, value]) => [move, String(value)]),
    ),
  )
  const [bar, setBar] = useState(!!player.bar || previous?.hang !== undefined)
  const [queue, setQueue] = useState<Family[] | null>(previous ? [] : null)
  const [index, setIndex] = useState(0)
  const [load, setLoad] = useState('')
  const paths = skillTree(player, today).filter((b) => !family || b.key === family)
  const usable = paths.filter((b) => availableSteps(b).length && (b.key !== 'hang' || bar))
  const branch = usable.find((b) => b.key === queue?.[0])
  const steps = branch && availableSteps(branch)
  const step = steps?.[index]
  const reviewing = !!queue && !queue.length
  const intro = !queue
  const skip = () => (family ? cancel() : finish(previous ?? {}))
  // A capacity belongs to one variation at the tested load. Never transfer
  // it to a different variation after editing limits or retaking a path.
  const measured = usable.flatMap((path) => {
    const level = results[path.key]
    const node = level && availableSteps(path)[level - 1]
    return node ? [node.move] : []
  })
  const capacity: Assessment['capacity'] = {}
  const invalid = new Set<Skill>()
  for (const move of measured) {
    const value = amounts[move]
    if (!value) continue
    if (!/^\d{1,3}$/.test(value) || +value < trialAmount(move)) invalid.add(move)
    else capacity[move] = +value
  }

  // Only completed paths are staged. Skipping a retake keeps its previous result.
  function advance(level?: number) {
    if (!branch || !queue) return
    if (level !== undefined) {
      const remaining = { ...amounts }
      for (const node of branch.nodes) delete remaining[node.move]
      setAmounts(remaining)
      setResults({
        ...results,
        [branch.key]: level,
        ...(branch.key === 'sit'
          ? { load: level === 4 ? +load : undefined, unit: player.profile.unit }
          : {}),
      })
    }
    setQueue(queue.slice(1))
    setIndex(0)
    setLoad('')
  }

  if (player.active || player.hold || (queue?.length && !step))
    return (
      <SheetFrame title="Assessment paused" onClose={cancel}>
        <div className="form-body">Your plan changed. Check your settings before restarting.</div>
        <div className="sheet-foot">
          <button className="primary" onClick={cancel}>
            Go back
          </button>
        </div>
      </SheetFrame>
    )

  if (branch && step && steps) {
    const { move, level } = step
    const amount = trialAmount(move)
    const dose = amount + (isHold(move) ? ' seconds' : amount === 1 ? ' rep' : ' reps')
    const valid = move !== 'goblet' || (+load >= 0.1 && +load <= 999 && Number.isInteger(+load * 10))
    return (
      <SheetFrame key={move} title={branch.name} onClose={cancel}>
        <div className="form-body assess-test">
          <div className="assess-heading">
            <span className="over">
              Level {level} of {branch.nodes.length}
            </span>
            <h3>{moves[move][0]}</h3>
            <strong>{dose}</strong>
          </div>
          <Film move={move} />
          <div className="assess-cue">
            <b>{coaching[move][0]}</b>
            <span>{equipment([move]).replaceAll(' · ', ', ')}</span>
            <details>
              <summary>How to do it</summary>
              <p>{moves[move][1]}</p>
            </details>
          </div>
          {move === 'goblet' && (
            <label className="field">
              Dumbbell weight ({player.profile.unit})
              <input
                type="number"
                min="0.1"
                max="999"
                step="0.1"
                inputMode="decimal"
                value={load}
                onChange={(e) => setLoad(e.target.value)}
              />
            </label>
          )}
          <p>
            Rest as needed. Choose Comfortable only after completing {dose} with control and without
            pain.
          </p>
          {index > 0 && (
            <button className="link" onClick={() => advance(index)}>
              Keep level {index} without trying this step
            </button>
          )}
        </div>
        <div className="sheet-foot assess-actions">
          <button className="secondary" onClick={() => advance(index)}>
            Too hard
          </button>
          <button
            className="primary"
            disabled={!valid}
            onClick={() => {
              if (level === steps.length) advance(level)
              else setIndex(level)
            }}
          >
            Comfortable
          </button>
          <button
            className="link"
            onClick={() => {
              update({ hold: true, adjustment: -2 })
              open({ kind: 'hold' })
            }}
          >
            I felt pain
          </button>
          <button className="link" onClick={() => (family ? cancel() : advance())}>
            Skip {branch.name.toLowerCase()}
          </button>
        </div>
      </SheetFrame>
    )
  }
  return (
    <SheetFrame
      key={reviewing ? 'results' : 'intro'}
      title={reviewing ? 'Your starting levels' : 'Fitness assessment'}
      onClose={cancel}
    >
      <div className="form-body assess-overview">
        {intro && (
          <p>
            Try a short set at each level. Your workouts will use the hardest variation you can do
            comfortably.
          </p>
        )}
        {reviewing && measured.length > 0 && (
          <p>
            How many reps or seconds can you comfortably manage in one set? Use a recent effort. Leave a
            field blank to use the short trial.
          </p>
        )}
        <div className="assess-paths">
          {paths.map((path) => {
            const options = availableSteps(path)
            const enabled = usable.includes(path)
            const result = results[path.key]
            const reached = result && options[Math.min(result, options.length) - 1]
            const move = reached ? reached.move : path.key
            const metric = isHold(move) ? 'seconds' : 'reps'
            const status = !options.length
              ? 'Outside your plan'
              : !enabled
                ? 'Fixed bar needed'
                : !reviewing
                  ? options.length + (options.length === 1 ? ' level' : ' levels')
                  : result === 0
                    ? 'Use an alternative'
                    : reached
                      ? 'Level ' + reached.level + ' — ' + moves[move][0]
                      : 'Skipped'
            return (
              <div key={path.key} className="assess-row">
                <MediaImage src={'/skills/' + move + '.webp'} alt="" />
                <div>
                  <strong>{path.name}</strong>
                  <small>{status}</small>
                </div>
                {reviewing && enabled && (
                  <button
                    className="link"
                    aria-label={'Retake ' + path.name.toLowerCase()}
                    onClick={() => setQueue([path.key])}
                  >
                    <RotateCcw size={15} />
                    Retake
                  </button>
                )}
                {reviewing && measured.includes(move) && (
                  <label className="field assess-capacity">
                    <span>
                      Comfortable {metric}
                      {move === 'goblet' && ' at ' + results.load + ' ' + results.unit}
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      aria-label={moves[move][0] + ' comfortable ' + metric}
                      aria-invalid={invalid.has(move)}
                      aria-describedby={invalid.has(move) ? 'error-' + move : undefined}
                      placeholder="Auto"
                      value={amounts[move] ?? ''}
                      onChange={(event) => setAmounts({ ...amounts, [move]: event.target.value })}
                    />
                    {invalid.has(move) && (
                      <small role="alert" id={'error-' + move}>
                        Enter a whole number from {trialAmount(move)} to 999.
                      </small>
                    )}
                  </label>
                )}
              </div>
            )
          })}
        </div>
        {paths.some((b) => b.key === 'hang' && availableSteps(b).length > 0) &&
          results.hang === undefined && (
            <label className="switch">
              <input type="checkbox" checked={bar} onChange={(e) => setBar(e.target.checked)} />I have a
              fixed pull-up bar
            </label>
          )}
        {intro && (
          <p className="notice">
            Warm up first. Use stable supports. Stop if you feel pain or unwell. Skip any activity you’re
            unsure about.
          </p>
        )}
      </div>
      <div className="sheet-foot assess-footer">
        {intro ? (
          <>
            <button
              className="primary"
              disabled={!usable.length}
              onClick={() => setQueue(usable.map((b) => b.key))}
            >
              Start assessment <ChevronRight size={18} />
            </button>
            <button className="link" onClick={skip}>
              {family ? 'Skip ' + paths[0].name.toLowerCase() : 'Skip assessment'}
            </button>
          </>
        ) : (
          <button
            className="primary"
            disabled={invalid.size > 0}
            onClick={() => finish({ ...results, capacity })}
          >
            <Check size={18} />
            Use these levels
          </button>
        )}
      </div>
    </SheetFrame>
  )
}
