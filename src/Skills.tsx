import { MediaImage } from './MediaImage'
import { useState, type CSSProperties, type FormEvent } from 'react'
import { Check, ChevronRight, CirclePlay, LockKeyhole, Sparkles, Trophy, Undo2 } from 'lucide-react'
import { builds, moves } from './catalog'
import { pretty } from './dates'
import { arenaPortrait, character, outfits, ranks, type Rank } from './experience'
import { Guide } from './Guide'
import { SkillGoals } from './Challenges'
import { useLevelCheck } from './LevelCheck'
import { readiness } from './readiness'
import { Crest } from './Level'
import { isHold, type Practice } from './model'
import { performanceText } from './Program'
import { improvements, records, skillList, skillTree, trialAmount, type Skill } from './progression'
import { feedback } from './sound'
import { repText } from './strength'
import { actualSets } from './setReview'
import { Heading, SheetFrame, useApp } from './ui'

// Eye and brooch positions on each 502px Eclipse portrait, before the responsive crop.
const eclipseLights = {
  lean: [
    [
      [296, 356],
      [287, 178],
      [338, 181],
    ],
    [
      [336, 343],
      [297, 185],
      [357, 181],
    ],
  ],
  athletic: [
    [
      [353, 333],
      [216, 161],
      [287, 159],
    ],
    [
      [362, 338],
      [221, 184],
      [294, 181],
    ],
  ],
  power: [
    [
      [335, 330],
      [292, 105],
    ],
    [
      [204, 321],
      [319, 114],
    ],
  ],
}

function Portrait({ tier }: { tier: Rank['letter'] }) {
  const {
    data: { profile },
  } = useApp()
  return (
    <span key={tier} className="portrait-art" data-tier={tier}>
      <MediaImage src={arenaPortrait(profile.build, profile.style, tier)} alt="" />
      {tier === 'S' && (
        <svg aria-hidden="true" className="eclipse-lights" viewBox="0 0 502 502">
          {eclipseLights[profile.build][profile.style].map(([x, y], i) => (
            <g key={i} transform={'translate(' + x + ' ' + y + ')'}>
              <path d="M-33 0 L-3 -1.8 L0 -10 L3 -1.8 L33 0 L3 1.8 L0 10 L-3 1.8 Z" />
            </g>
          ))}
        </svg>
      )}
      {(tier === 'B' || tier === 'S') && (
        <span className="sparks" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} style={{ left: ((i * 37) % 100) + '%', animationDelay: -i * 0.63 + 's' }} />
          ))}
        </span>
      )}
    </span>
  )
}

export function Evolution({ fromLevel, showUnlock }: { fromLevel?: boolean; showUnlock?: boolean }) {
  const { look, xp, data, open, update, toast } = useApp()
  const [tier, select] = useState(showUnlock ? xp.rank : look)
  const locked = tier.at > xp.level
  const auto = !data.outfit || data.outfit !== look.letter
  const selected = look.letter === tier.letter
  function equip(pinned: Rank['letter']) {
    update({ outfit: pinned })
    feedback('save')
    open(null)
    toast(outfits[pinned] + ' equipped')
  }
  return (
    <SheetFrame
      title="Character evolution"
      onBack={fromLevel ? () => open({ kind: 'level' }) : undefined}
    >
      <div className="form-body wardrobe" style={{ '--rank-color': tier.tint } as CSSProperties}>
        <div className="reveal">
          <Portrait tier={tier.letter} />
          <div className="reveal-caption" aria-live="polite">
            <Crest rank={tier} />
            <span>
              <strong className="display">{outfits[tier.letter]}</strong>
              <small>
                {locked
                  ? 'Unlocks at level ' + tier.at + ' · You’re level ' + xp.level
                  : selected
                    ? 'Equipped'
                    : 'Unlocked'}
              </small>
            </span>
          </div>
        </div>
        <div className="wardrobe-list" role="group" aria-label="Preview outfits">
          {ranks.map((r) => (
            <button
              key={r.letter}
              aria-label={'Preview rank ' + r.letter + ' · ' + outfits[r.letter]}
              aria-pressed={r.letter === tier.letter}
              onClick={() => select(r)}
            >
              <MediaImage
                src={character(data.profile.build, data.profile.style, r.letter, true)}
                alt=""
              />
              <span>
                {r.letter}{' '}
                {r.at > xp.level ? (
                  <LockKeyhole size={12} />
                ) : r.letter === look.letter ? (
                  <Check size={13} />
                ) : null}
              </span>
            </button>
          ))}
        </div>
        <label className="switch">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              update({ outfit: e.target.checked ? undefined : look.letter })
              if (e.target.checked) select(xp.rank)
            }}
          />
          Auto-equip new ranks
        </label>
      </div>
      <div className="sheet-foot">
        {locked ? (
          <button className="secondary" onClick={() => open({ kind: 'level' })}>
            <LockKeyhole size={17} />
            View quests
          </button>
        ) : selected ? (
          <button className="primary" onClick={() => open(null)}>
            Done
          </button>
        ) : (
          <button className="primary" onClick={() => equip(tier.letter)}>
            Equip {outfits[tier.letter]}
          </button>
        )}
      </div>
    </SheetFrame>
  )
}

function BranchLevel({
  branch,
  ready,
}: {
  branch: ReturnType<typeof skillTree>[number]
  ready: boolean
}) {
  const { current, training, next, nodes, name } = branch
  const { open } = useApp()
  const level = branch.working?.level
  const assessed = current?.entries.find((entry) => entry.promotion || entry.assessment?.capacity)
  const capacity = assessed?.promotion?.capacity ?? assessed?.assessment?.capacity
  return (
    <div className="branch-summary">
      <div className="branch-title">
        <h3>{name}</h3>
        <span>
          {!next && <Trophy size={15} />}
          {level
            ? (current ? 'Level ' : 'Training level ') + level + ' of ' + nodes.length
            : branch.deferred
              ? 'Using an alternative'
              : 'Not assessed'}
        </span>
      </div>
      {current && (
        <div className="confirmed-step">
          <Check size={15} /> {moves[current.move][0]} <span>Confirmed</span>
        </div>
      )}
      {assessed && capacity && (
        <div className="training-step">
          {assessed.promotion?.effort === 'limit' ? 'Trial at your limit' : 'Assessed capacity'}{' '}
          {isHold(assessed.move) ? capacity + 's' : repText(assessed.move, capacity)}
          {assessed.load && ' at ' + assessed.load + ' ' + assessed.unit}
        </div>
      )}
      {training && (
        <div className="training-step">
          {current && current.move !== training.set.move && <span>Level {training.level}</span>}
          {current?.move !== training.set.move && <strong>{moves[training.set.move][0]}</strong>}
          <span>
            {actualSets(training.source, training.set.move)}
            {training.set.load &&
              training.source.sets
                ?.filter((e) => e.move === training.set.move)
                .every((e) => e.load === training.set.load && e.unit === training.set.unit) &&
              ' at ' + training.set.load + ' ' + training.set.unit}
          </span>
          <span>Last logged {pretty(training.source.day)}</span>
        </div>
      )}
      {next && !ready && !branch.deferred && (
        <button className="step-link" onClick={() => open({ kind: 'skill', move: next.move })}>
          {next.reason && <LockKeyhole size={13} />}
          <span>
            {next.reason ? 'Locked' : current ? 'Next' : training ? 'First milestone' : 'Start with'}
          </span>
          {moves[next.move][0]}
          <ChevronRight size={15} />
        </button>
      )}
    </div>
  )
}

export function Skills() {
  const { data, today, look, xp, open, update } = useApp()
  const tree = skillTree(data, today)
  const count = tree.reduce((sum, b) => sum + b.done, 0)
  return (
    <>
      <div className="skills-layout">
        <div className="skill-identity">
          <button
            className="evolution-hero"
            style={{ '--rank-color': look.tint } as CSSProperties}
            onClick={() => open({ kind: 'evolution' })}
          >
            <Portrait tier={look.letter} />
            <span className="evolution-copy">
              <span className="rank-kicker">
                {builds[data.profile.build].name} · Level {xp.level}
              </span>
              <strong className="display">{outfits[look.letter]}</strong>
              <span className="evolution-action">
                Character evolution <ChevronRight size={16} />
              </span>
            </span>
          </button>
          <button className="records-jump panel" onClick={() => open({ kind: 'records' })}>
            <Trophy size={19} /> Personal records <ChevronRight size={17} />
          </button>
        </div>
        <section>
          <Heading
            action={
              <span className="skill-count">
                {count} / {skillList.length} <Check size={16} />
              </span>
            }
          >
            Skill tree
          </Heading>
          {data.hold && (
            <button className="link" onClick={() => open({ kind: 'hold' })}>
              Training on hold · Review plan
            </button>
          )}
          <div className="skill-tree">
            {tree.map((branch) => {
              const trial = readiness(data, today, branch)
              const ready = trial?.ready ? trial.next.move : undefined
              return (
                <div
                  key={branch.name}
                  className="branch"
                  style={{ '--skill': branch.color } as CSSProperties}
                >
                  <BranchLevel branch={branch} ready={!!ready} />
                  <div className="nodes">
                    {branch.nodes.map(({ move, done, reason }) => (
                      <button
                        key={move}
                        aria-current={branch.current?.move === move ? 'step' : undefined}
                        className={
                          'node ' +
                          (done ? 'achieved' : reason && ready !== move ? 'locked' : 'available')
                        }
                        aria-label={
                          moves[move][0] +
                          (ready === move
                            ? ', challenge ready'
                            : done
                              ? ', comfortable'
                              : reason
                                ? ', locked'
                                : ', available')
                        }
                        onClick={() =>
                          open(ready === move ? { kind: 'challenge', move } : { kind: 'skill', move })
                        }
                      >
                        <span className="node-ring">
                          <MediaImage src={'/skills/' + move + '.webp'} alt="" />
                          <span>
                            {done ? (
                              <Check size={13} />
                            ) : ready === move ? (
                              <Trophy size={13} />
                            ) : reason ? (
                              <LockKeyhole size={12} />
                            ) : (
                              <CirclePlay size={14} />
                            )}
                          </span>
                        </span>
                        <span>{moves[move][0].replace('-', '‑')}</span>
                      </button>
                    ))}
                  </div>
                  <SkillGoals branch={branch} trial={trial} />
                  {!data.hold && !data.active && !branch.nodes[0].limit && (
                    <button
                      className="link assess-again"
                      onClick={() => open({ kind: 'assess', family: branch.key })}
                    >
                      {branch.working || branch.deferred ? 'Retake' : 'Start'}{' '}
                      {branch.name.toLowerCase()} assessment
                    </button>
                  )}
                  {branch.name === 'Pull-ups' && (
                    <label className="switch bar-choice">
                      <input
                        type="checkbox"
                        checked={!!data.bar}
                        onChange={(e) => update({ bar: e.target.checked })}
                      />
                      I have a fixed pull-up bar
                    </label>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </>
  )
}

export function SkillSheet({ move }: { move: Skill }) {
  const { data, update, open, today, toast } = useApp()
  const branch = skillTree(data, today).find((b) => b.nodes.some((n) => n.move === move))!
  const node = branch.nodes.find((n) => n.move === move)!
  const { done, entries, reason, sessions } = node
  const name = moves[move][0]
  const [amount, setAmount] = useState('')
  const [load, setLoad] = useState('')
  const advancing = !done && node.level > 1
  const check = useLevelCheck(move, amount, load, advancing && !reason)
  // A synced entry from another tab must never become the target of a pending undo.
  const [undoTarget, confirm] = useState<Practice>()
  const close = () => open(null)
  const hold = isHold(move)
  const unit = data.profile.unit
  const metric = hold ? 'Seconds held' : 'Reps'
  const latest = entries[0]
  const undo = !!latest && undoTarget === latest && node.canUndo
  function save(e: FormEvent) {
    e.preventDefault()
    if (reason || (done && !amount) || (advancing && !check.entry)) return
    const entry: Practice = check.entry ?? {
      day: today,
      move,
      unit,
      held: hold && amount ? +amount : undefined,
      reps: !hold && amount ? +amount : undefined,
      load: load ? +load : undefined,
    }
    const practice = [entry, ...(data.practice ?? [])]
    const record = improvements(records({ history: data.history, practice }, today), entry).length > 0
    update({ practice })
    feedback(!done || record ? 'award' : 'save')
    close()
    const next = branch.nodes[branch.nodes.indexOf(node) + 1]
    toast(
      record
        ? 'New personal record · ' + name
        : done
          ? 'Practice saved · ' + performanceText(entry)
          : !next
            ? branch.name + ' path complete'
            : name +
              ' complete' +
              (!next.limit && !next.needsBar && !next.done
                ? ' · ' + moves[next.move][0] + ' unlocked'
                : ''),
    )
  }
  function remove() {
    update({ practice: data.practice?.filter((p) => p !== latest) })
    close()
    toast(entries.length === 1 ? 'Milestone removed' : 'Last practice removed')
  }
  const allowed = !reason && !undo
  return (
    <Guide
      move={move}
      back={close}
      before={
        <div className="skill-status">
          {done && (
            <b>
              <Check size={15} /> Comfortable since {pretty(entries.at(-1)!.day)}
            </b>
          )}
          {sessions > 0 && (
            <span>
              {sessions} completed {sessions === 1 ? 'session' : 'sessions'}
            </span>
          )}
          {reason && (
            <p className="notice">
              <LockKeyhole size={15} /> {reason}
            </p>
          )}
        </div>
      }
      footer={
        undo ? (
          <button className="primary" onClick={remove}>
            {entries.length === 1 ? 'Remove milestone' : 'Remove last practice'}
          </button>
        ) : allowed ? (
          <button
            type="submit"
            form="skill-log"
            className="primary"
            disabled={(done && !amount) || (advancing && !check.entry)}
          >
            {done ? <Check size={18} /> : <Sparkles size={18} />}
            {done ? 'Save practice' : 'Mark comfortable'}
          </button>
        ) : (
          <button className="primary" onClick={close}>
            Back to skill tree
          </button>
        )
      }
    >
      <div className="stack">
        {allowed && (
          <form id="skill-log" className="stack" onSubmit={save}>
            <p>
              {done
                ? 'Log one practice set.'
                : advancing
                  ? 'Log a controlled set of at least ' +
                    trialAmount(move) +
                    (hold ? ' seconds.' : trialAmount(move) === 1 ? ' rep.' : ' reps.')
                  : 'Mark comfortable to use this level in future workouts. Only confirm a move you can control.'}{' '}
              Stop if you feel pain.
            </p>
            {latest && performanceText(latest) && (
              <small>Last practice · {performanceText(latest)}</small>
            )}
            <div className={move === 'goblet' ? 'pair' : ''}>
              <label className="field">
                {metric} {!done && !advancing && <small>Optional</small>}
                <input
                  aria-label={metric}
                  type="number"
                  inputMode="numeric"
                  min={advancing ? trialAmount(move) : 1}
                  max="999"
                  required={advancing || done || !!load}
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value)
                    check.reset()
                  }}
                />
              </label>
              {move === 'goblet' && (
                <label className="field">
                  Weight ({unit})
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0.1"
                    step="0.1"
                    max="999"
                    required={!!amount}
                    value={load}
                    onChange={(e) => {
                      setLoad(e.target.value)
                      check.reset()
                    }}
                  />
                </label>
              )}
            </div>
            {check.fields}
          </form>
        )}
        {undo && (
          <p role="alert">
            Remove the {pretty(latest.day)} entry for {name}?{' '}
            {entries.length === 1 ? 'The milestone will also be removed.' : ''}
          </p>
        )}
        {done && node.canUndo && (
          <button className="link" onClick={() => confirm(undo ? undefined : latest)}>
            <Undo2 size={15} />
            {undo ? 'Cancel' : entries.length === 1 ? 'Undo milestone' : 'Undo last practice'}
          </button>
        )}
        {node.limit && !data.hold && (
          <button className="secondary" onClick={() => open({ kind: 'profile' })}>
            View training preferences
          </button>
        )}
      </div>
    </Guide>
  )
}
