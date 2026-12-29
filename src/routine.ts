import type { Move, Workout } from './catalog'
import type { Plan, Profile, Target } from './model'

export const preparations = [
  'march',
  'prep',
  'roll',
  'warm',
  'reach',
  'squeeze',
  'hinge',
  'calf',
] as const
export const stretches = [
  'chestStretch',
  'shoulderStretch',
  'backStretch',
  'sideStretch',
  'hipStretch',
  'hamStretch',
  'quadStretch',
  'calfStretch',
] as const
type Stretch = (typeof stretches)[number]
type Prep = (typeof preparations)[number]
type Focus = 'legs' | 'hips' | 'push' | 'pull' | 'trunk' | 'cardio' | 'ankles'
export type Format = 'circuit' | 'straight' | 'mobility'

// Movement selection happens first. A standing substitution should change the support
// work as well as the main workout, without asking another setup question.
const groups: Record<Focus, Move[]> = {
  legs: ['sit', 'squat', 'pulse', 'goblet', 'split'],
  hips: ['lift', 'kick', 'bridge', 'hinge', 'deadlift', 'dog'],
  push: ['wall', 'knee', 'push', 'press', 'box', 'slide', 'diamond'],
  pull: ['row', 'curl', 'squeeze', 'roll', 'hang', 'negative', 'pullup'],
  trunk: ['reach', 'crunch', 'plank', 'brace', 'bug', 'dog', 'kneel'],
  cardio: ['taps', 'skate', 'stride', 'march', 'warm', 'prep'],
  ankles: ['balance', 'calf'],
}
const preparation: Record<Focus, Prep[]> = {
  legs: ['prep', 'hinge'],
  hips: ['hinge', 'warm'],
  push: ['roll', 'warm'],
  pull: ['squeeze', 'roll'],
  trunk: ['reach', 'warm'],
  cardio: ['warm', 'prep'],
  ankles: ['prep', 'calf'],
}
const recovery: Record<Focus, Stretch[]> = {
  legs: ['quadStretch', 'hamStretch', 'hipStretch', 'calfStretch'],
  hips: ['hamStretch', 'hipStretch', 'sideStretch'],
  push: ['chestStretch', 'shoulderStretch', 'backStretch'],
  pull: ['backStretch', 'shoulderStretch', 'chestStretch'],
  trunk: ['sideStretch', 'hipStretch', 'backStretch'],
  cardio: ['calfStretch', 'quadStretch', 'hamStretch'],
  ankles: ['calfStretch', 'hamStretch'],
}

export function supportMoves(id: Workout, exercises: Move[], p: Profile) {
  const count = (focus: Focus) => exercises.filter((m) => groups[focus].includes(m)).length
  const active = (Object.keys(groups) as Focus[])
    .filter((f) => count(f) > 0)
    .sort((a, b) => count(b) - count(a))
  // Lead with the session focus, then cover the other movement patterns actually present.
  const focus: Partial<Record<Workout, Focus>> = {
    core: 'trunk',
    upper: 'push',
    legs: 'legs',
    rush: 'cardio',
    tempo: 'cardio',
  }
  const first = focus[id]
  if (first && active.includes(first)) active.unshift(...active.splice(active.indexOf(first), 1))
  function priorities<T>(list: Record<Focus, T[]>) {
    return [0, 1, 2, 3].flatMap((i) => active.flatMap((group) => list[group].slice(i, i + 1)))
  }
  const prep = Array.from(
    new Set<Prep>([...priorities(preparation), 'warm', 'prep', 'roll', 'hinge', 'squeeze', 'reach']),
  )
  const preferred = prep.filter(
    (m) => !p.easier?.includes(m) && (m !== 'calf' || exercises.includes('calf')),
  )
  // Keep the opening low intensity even when the player has flagged marching.
  const starters: Prep[] = ['march', 'warm', 'prep', 'roll']
  const firstMove = starters.find((m) => !p.easier?.includes(m)) ?? preferred[0] ?? 'march'
  const warmup = Array.from(new Set<Prep>([firstMove, ...preferred, ...prep])).slice(0, 3)
  const canUseFloor =
    !p.standing &&
    exercises.some((m) =>
      ['bridge', 'plank', 'kneel', 'dog', 'bug', 'push', 'diamond', 'knee', 'press'].includes(m),
    )
  const suitable = (m: Stretch) => {
    if (m === 'hipStretch') return canUseFloor
    if (m === 'quadStretch')
      return (
        !p.gentle &&
        p.lower !== 0 &&
        exercises.some((e) => groups.legs.includes(e) || groups.cardio.includes(e))
      )
    return true
  }
  const choices = Array.from(
    new Set<Stretch>([
      // Bird dogs work the trunk too, but an upper-body session prioritizes the shoulders.
      ...(id === 'upper' && active.includes('push') && active.includes('pull')
        ? (['chestStretch', 'backStretch', 'shoulderStretch'] as const)
        : []),
      ...priorities(recovery),
      'sideStretch',
      'backStretch',
      'hamStretch',
      'chestStretch',
      'shoulderStretch',
      'calfStretch',
    ]),
  ).filter(suitable)
  const cooldown = Array.from(
    new Set([...choices.filter((m) => !p.easier?.includes(m)), ...choices]),
  ).slice(0, 3)
  // Finish floor work last so there is a single transition to the mat.
  cooldown.sort((a, b) => Number(a === 'hipStretch') - Number(b === 'hipStretch'))
  return { warmup, cooldown }
}

export type Stage = {
  move: Move | 'rest'
  label: string
  seconds: number
  phase: 'warmup' | 'main' | 'cooldown'
  slot?: number
  set?: number
  reps?: number
  side?: 1 | 2
}
export type Guidance = Stage & { move: Move }
export function warmupStages(plan: Plan): Guidance[] {
  const start: Move[] = plan.layout?.warmup ?? ['march', 'prep', 'warm']
  return start.map((move, i) => ({
    phase: 'warmup',
    move,
    seconds: i === 0 ? 180 : 90,
    label: 'Warm-up',
  }))
}
export function cooldownStages(plan: Plan): Guidance[] {
  const list: Guidance[] = []
  for (const move of plan.layout?.cooldown ?? []) {
    if (move === 'chestStretch' || move === 'backStretch') {
      list.push({ phase: 'cooldown', move, seconds: 30, label: 'Cooldown' })
    } else {
      for (const side of [1, 2] as const)
        list.push({
          phase: 'cooldown',
          move,
          seconds: 20,
          side,
          label: side === 1 ? 'Cooldown · Side 1 of 2' : 'Cooldown · Switch sides',
        })
    }
  }
  const seconds = 240 - list.reduce((n, s) => n + s.seconds, 0)
  return [
    {
      phase: 'cooldown',
      move: 'cool',
      seconds,
      label: plan.layout ? 'Cooldown' : 'Cool down',
    },
    ...list,
  ]
}

// The runner, resume validator and reward checks use the very same order.
// Version-one strength sessions without a layout always used straight sets.
export function setOrder(targets: Target[], format?: Format) {
  const slots = targets.flatMap((t, slot) =>
    Array.from({ length: t.sets }, (_, i) => ({ slot, set: i + 1 })),
  )
  if (format === 'circuit') slots.sort((a, b) => a.set - b.set)
  return slots
}

export function workoutEquipment(plan: Plan): Move[] {
  return [...plan.exercises, ...(plan.layout?.warmup ?? []), ...(plan.layout?.cooldown ?? [])]
}
