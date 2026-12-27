import { portrait, type Build } from './catalog'
import { hasSetEvidence, type Data, type Log } from './model'

export const ranks = [
  { letter: 'E', at: 1, tint: '#ff765f' },
  { letter: 'D', at: 4, tint: '#67dfc5' },
  { letter: 'C', at: 8, tint: '#73bbff' },
  { letter: 'B', at: 12, tint: '#c9a0ff' },
  { letter: 'A', at: 18, tint: '#ff87ad' },
  { letter: 'S', at: 25, tint: '#ffca64' },
] as const
export type Rank = (typeof ranks)[number]
export const outfits = {
  E: 'Starter',
  D: 'Training kit',
  C: 'Night runner',
  B: 'Storm aura',
  A: 'Vanguard',
  S: 'Eclipse',
} as const

// A pinned outfit can become unavailable after a restore or a walking correction.
export function equipped(current: Rank, pinned: Data['outfit']) {
  return ranks.find((r) => r.letter === pinned && r.at <= current.at) ?? current
}
export function character(build: Build, style: number, tier: Rank['letter'], small = false) {
  return tier === 'E'
    ? portrait(build, style, small)
    : '/evolution/' + build + style + '-' + tier + '.webp'
}

// Only Starter has a separate arena illustration. Always honor equipped rank outfits.
export function arenaPortrait(build: Build, style: number, tier: Rank['letter']) {
  return tier === 'E' ? '/art/awakening-' + build + style + '.webp' : character(build, style, tier)
}

export const rewards = { session: 100, walk: 20, bonus: 50, cycle: 3 } as const

// Preview and award the same bonus on every third distinct qualifying day.
export function nextSessionXP(completedDays: number) {
  return rewards.session + ((completedDays + 1) % rewards.cycle === 0 ? rewards.bonus : 0)
}

// Progress is cosmetic. Training prescriptions use ability and feedback only.
export function levelAt(xp: number) {
  let level = 1
  let into = xp
  let needed = 100
  while (into >= needed) {
    into -= needed
    level++
    needed += 25
  }
  const index = ranks.filter((r) => r.at <= level).length - 1
  return { level, into, needed, rank: ranks[index], nextRank: ranks[index + 1] }
}

// A receipt exists only for the action that added XP. Never infer an unlock from a reopened log.
export function xpGain(from: number, to: number) {
  if (to <= from) return
  const before = levelAt(from)
  const after = levelAt(to)
  const event = before.rank !== after.rank ? 'rank' : before.level !== after.level ? 'level' : 'workout'
  return { before, after, amount: to - from, event } as const
}
export type Gain = NonNullable<ReturnType<typeof xpGain>>

// Use the same completion checks for XP, exercise history and personal records.
export function eligible(log: Log, today: string) {
  if (log.plan.targets)
    return (
      log.day <= today &&
      log.complete &&
      log.rating !== 'pain' &&
      hasSetEvidence(log.plan, log.sets, log.swapped)
    )
  const required = log.plan.work * log.plan.exercises.length * log.plan.rounds
  return (
    log.day <= today &&
    log.complete &&
    log.rating !== 'pain' &&
    log.seconds >= required &&
    (log.workSeconds ?? log.seconds) >= required
  )
}

// Rebuild XP from the local journal. No separate balance to double-credit on import or reload.
export function experience(data: Pick<Data, 'history' | 'walks'>, today: string) {
  const first = new Map<string, Log>()
  // The session history is newest first. The earliest complete log owns the day's credit.
  for (const log of data.history) {
    if (eligible(log, today)) first.set(log.day, log)
  }
  const earned = new Map<Log, number>()
  let xp = 0
  for (const date of Array.from(first.keys()).sort()) {
    const amount = nextSessionXP(earned.size)
    earned.set(first.get(date)!, amount)
    xp += amount
  }
  const walkDays = Object.entries(data.walks ?? {}).filter(
    ([day, minutes]) => day <= today && minutes > 0,
  ).length
  xp += walkDays * rewards.walk
  return {
    ...levelAt(xp),
    xp,
    earned,
    days: first.size,
    walkDays,
    completed: first.has(today),
    walked: !!data.walks?.[today],
  }
}
