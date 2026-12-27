import type { Data, Log } from './model'

export const ranks = [
  { letter: 'E', at: 1, tint: '#ff765f' },
  { letter: 'D', at: 4, tint: '#67dfc5' },
  { letter: 'C', at: 8, tint: '#73bbff' },
  { letter: 'B', at: 12, tint: '#c9a0ff' },
  { letter: 'A', at: 18, tint: '#ff87ad' },
  { letter: 'S', at: 25, tint: '#ffca64' },
] as const
export type Rank = (typeof ranks)[number]

export const rewards = { session: 100, walk: 20, bonus: 50, cycle: 3 } as const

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

// Rebuild XP from the local journal. No separate balance to double-credit on import or reload.
export function experience(data: Pick<Data, 'history' | 'walks'>, today: string) {
  const first = new Map<string, Log>()
  // The session history is newest first. The earliest complete log owns the day's credit.
  for (const log of data.history) {
    const required = log.plan.work * log.plan.exercises.length * log.plan.rounds
    if (
      log.day <= today &&
      log.complete &&
      log.rating !== 'pain' &&
      log.seconds >= required &&
      (log.workSeconds ?? log.seconds) >= required
    )
      first.set(log.day, log)
  }
  const earned = new Map<Log, number>()
  let xp = 0
  for (const date of Array.from(first.keys()).sort()) {
    const bonus = (earned.size + 1) % rewards.cycle === 0 ? rewards.bonus : 0
    earned.set(first.get(date)!, rewards.session + bonus)
    xp += rewards.session + bonus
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
