import { MediaImage } from './MediaImage'
import type { CSSProperties } from 'react'
import type { Build } from './catalog'
import { arenaPortrait, type Rank } from './experience'
import { useApp } from './ui'

// The flecks drift independently of the interface. Nothing in the scene can intercept a tap.
export function Arena() {
  return (
    <div className="arena" aria-hidden="true">
      {Array.from({ length: 22 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 37 + 2) % 100) + '%',
            top: ((i * 23 + 8) % 100) + '%',
            animationDelay: -i * 0.51 + 's',
            animationDuration: 4 + (i % 5) + 's',
          }}
        />
      ))}
    </div>
  )
}

// Coordinates are relative to the exported 583 × 887 portraits, before the responsive crop.
const eyes = {
  lean: [
    [415, 243],
    [370, 273],
  ],
  athletic: [
    [334, 211],
    [352, 253],
  ],
  power: [
    [327, 143],
    [390, 172],
  ],
}

export function PlayerArt({
  build,
  style,
  hero = false,
  tier,
}: {
  build: Build
  style: number
  hero?: boolean
  tier?: Rank['letter']
}) {
  const { look } = useApp()
  const outfit = tier ?? look.letter
  const src = arenaPortrait(build, style, outfit)
  const [x, y] = eyes[build][style]
  return (
    <span className="player-art" data-tier={outfit} aria-hidden="true">
      <span className="player-print" key={src} style={{ '--eyes': y / 583 } as CSSProperties}>
        <MediaImage className={hero ? 'hero-art' : undefined} src={src} alt="" fetchPriority="high" />
        {outfit === 'E' && (
          <svg viewBox="0 0 583 887" className="eye-light">
            <path transform={`translate(${x} ${y})`} d="M-138 0 -6 -3 0 -15 5 -3 134 0 5 3 0 15 -5 3Z" />
          </svg>
        )}
      </span>
    </span>
  )
}

// Original wing, twin blade and shield insignia keep the three choices distinct without color.
export function Insignia({ build }: { build: Build }) {
  return (
    <svg className="insignia" viewBox="0 0 48 44" fill="currentColor" aria-hidden="true">
      {build === 'lean' ? (
        <path d="M1 5 41 16 21 40 17 33 26 23 10 17ZM10 21 21 25 16 30ZM21 5 47 9 42 14 30 11Z" />
      ) : build === 'athletic' ? (
        <path d="M4 2 13 6 34 28 38 24 41 27 36 32 43 38 39 42 32 35 27 40 24 37 29 32 7 11ZM44 2 41 11 30 22 26 18 35 7ZM18 23 22 27 19 31 23 36 20 39 16 35 9 42 5 38 12 32 7 27 10 24 15 28Z" />
      ) : (
        <path
          fillRule="evenodd"
          d="M24 1 43 8 39 29 24 43 9 29 5 8ZM24 6 10 11 14 27 24 36 34 27 38 11ZM24 10 34 14 31 25 24 31 17 25 14 14 22 17Z"
        />
      )}
    </svg>
  )
}
