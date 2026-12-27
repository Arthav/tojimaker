import { type CSSProperties } from 'react'
import { Check, ChevronRight, Dumbbell, Footprints, LockKeyhole, Sparkles, Trophy } from 'lucide-react'
import { workoutName } from './catalog'
import { scheduledFor } from './engine'
import { character, experience, levelAt, ranks, rewards, outfits, type Rank } from './experience'
import type { Log } from './model'
import { SheetFrame, useApp } from './ui'

function tint(rank: Rank) {
  return { '--rank-color': rank.tint } as CSSProperties
}

export function Crest({ rank }: { rank: Rank }) {
  return (
    <span className="crest" style={tint(rank)} aria-hidden="true">
      <svg viewBox="0 0 86 66" fill="currentColor">
        <path d="M1 9 20 16 26 40 13 32ZM10 34 26 43 31 52 20 47ZM85 9 66 16 60 40 73 32ZM76 34 60 43 55 52 66 47Z" />
        <path d="M43 2 67 13 60 45 43 63 26 45 19 13Z" />
        <path d="M43 6 63 15 57 43 43 58 29 43 23 15Z" fill="#15151a" />
        <path d="M43 10 59 17 54 41 43 53 32 41 27 17Z" opacity=".22" />
        <path d="M28 17 43 10 58 17 43 14Z" opacity=".75" />
      </svg>
      <b className="display">{rank.letter}</b>
    </span>
  )
}

type Status = ReturnType<typeof experience>
function Meter({ status }: { status: Status }) {
  return (
    <span
      className="xp-track"
      role="progressbar"
      aria-label={'Level ' + status.level + ' experience'}
      aria-valuenow={status.into}
      aria-valuemin={0}
      aria-valuemax={status.needed}
      aria-valuetext={status.into + ' of ' + status.needed + ' XP'}
    >
      <i style={{ width: (status.into / status.needed) * 100 + '%' }} />
    </span>
  )
}

export function LevelStrip() {
  const { open, xp: s } = useApp()
  return (
    <button className="level-strip" style={tint(s.rank)} onClick={() => open({ kind: 'level' })}>
      <Crest rank={s.rank} />
      <span className="level-main">
        <span className="level-head">
          <strong className="display">Level {s.level}</strong>
          <span>Rank {s.rank.letter}</span>
          <b>
            {s.into} <small>/ {s.needed} XP</small>
          </b>
        </span>
        <Meter status={s} />
      </span>
      <span className="quest-link">
        Quests
        <ChevronRight size={16} />
      </span>
    </button>
  )
}

export function LevelSheet() {
  const { data, today, start, open, xp: s, look } = useApp()
  const id = data.active?.plan.id ?? scheduledFor(data, today)
  const rest = id === 'flow'
  const cycle = s.days % rewards.cycle
  const trainingDone = s.completed && !data.active
  return (
    <SheetFrame title="Level & quests">
      <div className="form-body xp-sheet" style={tint(s.rank)}>
        <div className="xp-status">
          <Crest rank={s.rank} />
          <div>
            <span className="rank-kicker">Rank {s.rank.letter}</span>
            <h3 className="display">Level {s.level}</h3>
          </div>
          <strong>
            {s.xp.toLocaleString()} XP<small>All time</small>
          </strong>
          <Meter status={s} />
          <p>
            {s.needed - s.into} XP to level {s.level + 1}
          </p>
        </div>
        <div className="stack">
          <h3>Today’s quests</h3>
          {data.hold ? (
            <p className="notice">Training is on hold. Your XP is safe.</p>
          ) : (
            <>
              {rest && !trainingDone && <p>It’s a rest day. Both quests are optional.</p>}
              <button className="quest" disabled={trainingDone} onClick={() => start(id)}>
                <Dumbbell size={21} />
                <span className="grow">
                  {trainingDone
                    ? 'Workout complete'
                    : data.active?.feedback
                      ? 'Give feedback'
                      : data.active
                        ? 'Resume session'
                        : workoutName(id)}
                  <small>
                    {trainingDone
                      ? 'XP earned for today'
                      : !data.profile.configured && !data.active
                        ? 'Set up & start'
                        : rest
                          ? 'Optional recovery'
                          : 'Finish a guided session'}
                  </small>
                </span>
                <b>+{rewards.session} XP</b>
                {trainingDone ? <Check className="success" /> : <ChevronRight />}
              </button>
              <button className="quest" onClick={() => open({ kind: 'walk' })}>
                <Footprints size={21} />
                <span className="grow">
                  {s.walked ? 'Walk logged' : 'Log a walk'}
                  <small>{s.walked ? data.walks![today] + ' min today' : 'Any duration'}</small>
                </span>
                <b>+{rewards.walk} XP</b>
                {s.walked ? <Check className="success" /> : <ChevronRight />}
              </button>
            </>
          )}
        </div>
        <div className="stack">
          <div className="line">
            <h3>Consistency bonus</h3>
            <b className="bonus">+{rewards.bonus} XP</b>
          </div>
          <div className="quest-stamps">
            {Array.from({ length: rewards.cycle }, (_, i) => (
              <div className={i < cycle ? 'earned' : ''} key={i}>
                {i < cycle ? <Check size={17} /> : i === rewards.cycle - 1 ? <Trophy size={16} /> : null}{' '}
                Day {i + 1}
              </div>
            ))}
          </div>
          <p>Earn a bonus every three workout days. Recovery sessions count. There’s no deadline.</p>
        </div>
        <div className="stack">
          <button
            className="evolution-link"
            onClick={() => open({ kind: 'evolution', fromLevel: true })}
          >
            <img src={character(data.profile.build, data.profile.style, look.letter, true)} alt="" />
            <span className="grow">
              Character evolution<small>{outfits[look.letter]} · Equipped</small>
            </span>
            <ChevronRight size={18} />
          </button>
          <h3>Rank progression</h3>
          <div className="rank-ladder">
            {ranks.map((r) => (
              <div
                key={r.letter}
                aria-current={r === s.rank ? 'step' : undefined}
                className={r.at > s.level ? 'locked' : ''}
              >
                <Crest rank={r} />
                <span>Rank {r.letter}</span>
                <small>
                  {r.at > s.level && <LockKeyhole size={12} />}Level {r.at}
                </small>
              </div>
            ))}
          </div>
          <p>
            Each quest pays once per day. XP follows your saved workouts and walks. Only your plan
            settings and feedback affect difficulty.
          </p>
        </div>
      </div>
    </SheetFrame>
  )
}

export function EarnedXP({ log }: { log: Log }) {
  const { open, xp: s } = useApp()
  const earned = s.earned.get(log) ?? 0
  if (!earned) return log.complete ? <p className="notice">Workout XP is awarded once per day.</p> : null
  const before = levelAt(s.xp - earned)
  const promotion = before.rank !== s.rank
  const up = before.level < s.level
  return (
    <button
      className={'xp-reward' + (up ? ' promoted' : '')}
      style={tint(s.rank)}
      onClick={() => open({ kind: 'level' })}
    >
      <Crest rank={s.rank} />
      <span className="grow">
        <span className="rank-kicker">
          {up && <Sparkles size={15} />}
          {promotion ? 'Rank up · Rank ' + s.rank.letter : up ? 'Level up' : 'Workout complete'}
        </span>
        <span className="display">Level {s.level}</span>
        {promotion && <small>{outfits[s.rank.letter]} unlocked</small>}
        {earned > rewards.session && <small>Includes {rewards.bonus} XP consistency bonus</small>}
      </span>
      <strong>+{earned} XP</strong>
      <ChevronRight size={16} />
      <Meter status={s} />
    </button>
  )
}
