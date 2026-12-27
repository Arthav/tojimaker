import { MediaImage } from './MediaImage'
import { useState, type CSSProperties } from 'react'
import { ChevronsRight, ChevronRight, RotateCcw, Sparkles, TrendingUp } from 'lucide-react'
import { PlayerArt } from './Awakening'
import { arenaPortrait, equipped, outfits, rewards, type Gain } from './experience'
import { Meter } from './Level'
import { SheetFrame, useApp } from './ui'

// Each shard flies along a single ray. The initial positions stay deterministic across renders.
function Shockwave({ count }: { count: number }) {
  return (
    <span className="shockwave" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={
            {
              '--ray': i * 137.5 + 'deg',
              '--travel': 30 + ((i * 23) % 49) + 'cqw',
              '--delay': (i % 5) * 21 + 'ms',
            } as CSSProperties
          }
        />
      ))}
    </span>
  )
}

export function Victory({ gain, earned }: { gain?: Gain; earned: number }) {
  const {
    data: { profile, outfit },
    xp,
    open,
  } = useApp()
  const [replay, restart] = useState(0)
  const status = gain?.after ?? xp
  const event = gain?.event ?? 'recap'
  const rankUp = event === 'rank'
  const previous = rankUp && gain ? equipped(gain.before.rank, outfit) : undefined
  const up = event === 'level' || rankUp
  const amount = gain?.amount ?? earned
  const bonus = amount > rewards.session
  const subject = rankUp ? 'Rank' : 'Level'
  // Only a promotion previews an unequipped look. Keep the actual outfit selection intact.
  return (
    <div
      className="xp-reward"
      data-build={profile.build}
      data-event={event}
      style={
        {
          '--rank-color': status.rank.tint,
          '--from': gain ? gain.before.into / gain.before.needed : 0,
        } as CSSProperties
      }
    >
      <div className="victory-scene" key={replay}>
        <div className="victory-portrait">
          <PlayerArt
            build={profile.build}
            style={profile.style}
            tier={rankUp ? status.rank.letter : undefined}
          />
          {previous && (
            <MediaImage
              className="previous-outfit"
              src={arenaPortrait(profile.build, profile.style, previous.letter)}
              alt=""
            />
          )}
        </div>
        {up && <span className="victory-wings" aria-hidden="true" />}
        {gain && <Shockwave count={up ? 30 : 12} />}
        <div className="victory-caption">
          <h3 className="victory-title">
            <span>{rankUp ? 'Rank up' : up ? 'Level up' : '+' + amount + ' XP'}</span>
          </h3>
          <div className="level-change">
            {up && gain && (
              <>
                <span>
                  {subject} {rankUp ? gain.before.rank.letter : gain.before.level}
                </span>
                <ChevronsRight aria-hidden="true" />
              </>
            )}
            <strong>
              {subject} {rankUp ? status.rank.letter : status.level}
            </strong>
            {up && <b>+{amount} XP</b>}
          </div>
        </div>
      </div>
      {up && (
        <button
          type="button"
          aria-label="Replay celebration"
          title="Replay celebration"
          className="replay icon"
          data-cue="ascend"
          onClick={() => restart((n) => n + 1)}
        >
          <RotateCcw />
        </button>
      )}
      {rankUp && (
        <button
          key={replay + '-outfit'}
          className="new-outfit"
          onClick={() => open({ kind: 'evolution', showUnlock: true })}
        >
          <Sparkles size={16} />
          {outfits[status.rank.letter]} unlocked
          <ChevronRight size={16} />
        </button>
      )}
      <button className="victory-meter" onClick={() => open({ kind: 'level' })}>
        <span>{rankUp ? 'Level ' + status.level : 'Rank ' + status.rank.letter}</span>
        <span>
          {status.needed - status.into} XP to level {status.level + 1} <ChevronRight size={16} />
        </span>
        <Meter key={replay} status={status} />
      </button>
      {bonus && <small className="victory-bonus">Includes {rewards.bonus} XP consistency bonus</small>}
    </div>
  )
}

export function ResultActions() {
  const { go, open } = useApp()
  return (
    <div className="sheet-foot result-actions">
      <button className="secondary" onClick={() => open(null)}>
        Done
      </button>
      <button className="primary" onClick={() => go('Progress')}>
        <TrendingUp size={18} /> See progress
      </button>
    </div>
  )
}

export function WalkReward({ gain }: { gain: Gain }) {
  return (
    <SheetFrame title="Walk logged">
      <div className="results">
        <Victory gain={gain} earned={gain.amount} />
      </div>
      <ResultActions />
    </SheetFrame>
  )
}
