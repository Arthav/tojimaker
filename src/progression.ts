import { moves, type Move, type Pattern, type Workout } from './catalog'
import { daysBetween } from './dates'
import { eligible } from './experience'
import {
  isHold,
  intervalTime,
  weighted,
  formatWeight,
  type Data,
  type Log,
  type Practice,
  type PerformanceEntry,
} from './model'

export const branches = [
  { name: 'Push-ups', color: '#ff7969', steps: ['wall', 'knee', 'push', 'diamond'] },
  { name: 'Squats', color: '#ffcc78', steps: ['sit', 'squat', 'pulse', 'goblet'] },
  { name: 'Core', color: '#74c5ff', steps: ['brace', 'kneel', 'plank'] },
  { name: 'Pull-ups', color: '#c7a2ff', steps: ['hang', 'negative', 'pullup'] },
] as const satisfies { name: string; color: string; steps: Move[] }[]
export type Skill = (typeof branches)[number]['steps'][number]
export const skillList = branches.flatMap((b) => [...b.steps])
const skillSteps = new Map(
  branches.flatMap(({ name, steps }) =>
    steps.map((move, i) => [move as Move, { name, level: i + 1, total: steps.length }] as const),
  ),
)
export const skillStep = (move: Move) => skillSteps.get(move)
export const trialAmount = (move: Move) =>
  isHold(move) ? 10 : ['negative', 'pullup'].includes(move) ? 1 : 3

// Each milestone is a deliberate self-assessment. A workout alone cannot certify form.
export function skillTree(data: Data, today: string) {
  const p = data.profile
  const practiced = new Map<Move, Practice[]>()
  const assessed = new Set<string>()
  for (const entry of data.practice ?? []) {
    if (entry.day > today) continue
    // Each assessment ends with its first step in this newest-first array.
    // Older sets remain available to records, including after a lower retake.
    const step = skillStep(entry.move)
    if (!step || assessed.has(step.name)) continue
    if (entry.assessment && step.level === 1) assessed.add(step.name)
    if (entry.assessment?.comfortable === false) continue
    if (!practiced.has(entry.move)) practiced.set(entry.move, [])
    practiced.get(entry.move)!.push(entry)
  }
  const sessions = new Map<Move, number>()
  const training = new Map<string, { level: number; source: Log; set: PerformanceEntry }>()
  for (const log of data.history) {
    if (!eligible(log, today)) continue
    for (const move of new Set(log.plan.exercises)) sessions.set(move, (sessions.get(move) ?? 0) + 1)
    // A one-day reduction or swap must not redefine the next regular workout.
    if (log.lighter || log.swapped || log.difficult) continue
    for (const set of log.sets ?? []) {
      const step = skillStep(set.move)
      if (!step || (!log.plan.targets && !log.plan.exercises.includes(set.move))) continue
      if (isHold(set.move) ? !set.held || (!log.plan.targets && set.held > log.plan.work) : !set.reps)
        continue
      if (weighted(set.move) && !set.load) continue
      // The journal is newest first, including multiple workouts on the same day.
      // Older upper-body plans can contain a main knee push-up and a secondary
      // wall push-up. Track the last set of the primary (earlier) slot.
      const prior = training.get(step.name)
      const primary =
        prior?.source === log &&
        log.plan.exercises.indexOf(set.move) <= log.plan.exercises.indexOf(prior.set.move)
      if (!prior || prior.source.day < log.day || primary)
        training.set(step.name, { level: step.level, source: log, set })
    }
  }
  function restriction(move: Skill) {
    if (data.hold) return 'Training is on hold. Review your plan before practicing.'
    if (p.easier?.includes(move)) return 'You replaced this move in your plan.'
    if (p.gentle && move === 'knee') return 'Your plan avoids kneeling push-ups.'
    if (p.standing && !['wall', 'brace', 'sit', 'squat', 'pulse', 'goblet'].includes(move))
      return 'Standing exercises only is on.'
    if ((move === 'knee' && p.upper === 0) || (['push', 'diamond'].includes(move) && p.upper < 2))
      return 'Outside your push-up limit.'
    if (['sit', 'squat', 'pulse', 'goblet'].includes(move)) {
      if (p.gentle) return 'Your plan avoids squats and lunges.'
      if ((move !== 'sit' && p.lower === 0) || (['pulse', 'goblet'].includes(move) && p.lower < 2))
        return 'Outside your leg exercise limit.'
    }
    if (move === 'goblet' && !p.dumbbells) return 'Select dumbbells in your training plan to practice.'
  }
  return branches.map(({ name, color, steps }) => {
    const nodes = steps.map((move, i) => {
      const previous = steps[i - 1]
      const entries = practiced.get(move) ?? []
      const limit = restriction(move)
      const needsBar = name === 'Pull-ups' && !data.bar
      const prerequisite = !entries.length && previous && !practiced.has(previous) ? previous : undefined
      const reason =
        limit ||
        (needsBar
          ? 'Confirm you have a fixed pull-up bar in the skill tree.'
          : prerequisite
            ? 'Mark ' + moves[prerequisite][0] + ' comfortable first.'
            : undefined)
      return {
        move,
        level: i + 1,
        entries,
        done: !!entries.length,
        sessions: sessions.get(move) ?? 0,
        reason,
        limit,
        needsBar,
        canUndo:
          !entries[0]?.assessment &&
          (entries.length > 1 || !steps.slice(i + 1).some((later) => practiced.has(later))),
      }
    })
    // Repeating an easier step never lowers the highest confirmed level.
    const current = nodes.findLast((node) => node.done)
    const last = training.get(name)
    const deferred = assessed.has(name) && !current
    const working =
      current ??
      (!deferred && last && daysBetween(last.source.day, today) < 28 ? nodes[last.level - 1] : undefined)
    return {
      key: steps[0],
      deferred,
      name,
      color,
      nodes,
      done: nodes.filter((n) => n.done).length,
      current,
      working,
      next: nodes[current?.level ?? 0],
      training: training.get(name),
    }
  })
}

export type Branch = ReturnType<typeof skillTree>[number]

// Keep each family in its normal slot. On upper-body days the secondary arm
// exercise must not prescribe a harder push-up than the primary movement.
export function skillChoices(data: Data, id: Workout, today: string, lighter = false) {
  const choices: Partial<Record<Pattern, Move>> = {}
  if (data.hold || ['flow', 'tempo', 'rush'].includes(id)) return choices
  for (const branch of skillTree(data, today)) {
    const { name, nodes, working } = branch
    const top = working?.level ?? (name === 'Pull-ups' && data.bar ? 1 : 0)
    if (!branch.deferred && (!top || lighter)) continue
    const assessed = working?.entries.some(
      (e) => (e.promotion ?? e.assessment)?.workouts === data.history.length,
    )
    const ceiling = branch.deferred ? 0 : data.adjustment < 0 && !assessed ? Math.max(1, top - 1) : top
    const allowed = nodes.slice(0, ceiling).findLast((n) => !n.limit && !n.needsBar)
    if (!allowed) {
      // Keep both upper-body slots distinct so duplicate handling can't
      // introduce a wall plank after a failed core assessment.
      if (name === 'Push-ups') {
        choices.chest = 'slide'
        choices.arms = 'roll'
      }
      if (name === 'Squats') choices.legs = 'hinge'
      if (name === 'Core') choices.abs = 'reach'
      continue
    }
    const move = allowed.move
    if (name === 'Push-ups') {
      choices.chest = move
      if (!data.profile.dumbbells || data.profile.upper < 2 || data.adjustment < 0)
        choices.arms = 'slide'
    }
    if (name === 'Squats') choices.legs = move
    if (name === 'Core') {
      choices.abs = move
      if (id === 'ignition' || id === 'upper') choices.core = move
    }
    if (name === 'Pull-ups') choices.back = move
  }
  return choices
}

export type RecordPoint = { day: string; value: number; previous?: number; source: Log | Practice }
export type Series = {
  key: string
  move: Move
  metric: 'reps' | 'seconds' | 'load'
  context: string
  points: RecordPoint[]
  best: RecordPoint
}

export function records(data: Pick<Data, 'history' | 'practice'>, today: string) {
  const series = new Map<string, Series>()
  function add(set: PerformanceEntry, source: Log | Practice, interval?: number | 'sets') {
    const { move, reps, load, held, unit } = set
    const time =
      interval === 'sets' ? 'Strength sets' : interval ? interval + 's interval' : 'Skill practice'
    // Canonical tenths of a pound keep 5 kg and 11.0 lb together while separating 11.1 lb.
    const weight = load && (unit === 'kg' ? formatWeight(load, 'lb') : load)
    function track(
      metric: Series['metric'],
      value: number,
      condition: string | number,
      context: string,
    ) {
      const key = [move, interval ?? 'practice', metric, condition].join('/')
      const point: RecordPoint = { day: source.day, value, source }
      const current = series.get(key)
      if (!current) {
        series.set(key, { key, move, metric, context, points: [point], best: point })
      } else {
        // Compare the best matching set of each workout, never two sets within one workout.
        const prior = current.points.at(-1)
        if (interval === 'sets' && prior?.source === source) {
          if (value <= prior.value) return
          current.points.pop()
          if (current.best === prior) {
            point.previous = prior.previous
            current.best = point
          }
        }
        if (value > current.best.value) {
          point.previous = current.best.value
          current.best = point
        }
        current.points.push(point)
      }
    }
    if (isHold(move)) {
      if (held && (!interval || interval === 'sets' || held <= interval)) track('seconds', held, 0, time)
      return
    }
    if (!reps || (weighted(move) && !load)) return
    track('reps', reps, weight ?? 'body', load ? load + ' ' + unit + ' · ' + time : time)
    if (load && weight)
      track('load', weight, reps, reps + (reps === 1 ? ' rep' : ' reps') + ' · ' + time)
  }
  // Journal arrays are newest first. Preserve insertion order for multiple sets on one date.
  const chronological = <T extends { day: string }>(list: T[]) =>
    list
      .slice()
      .reverse()
      .sort((a, b) => a.day.localeCompare(b.day))
  for (const log of chronological(data.history)) {
    if (!eligible(log, today)) continue
    const remaining = new Set(log.plan.exercises)
    for (const set of log.sets ?? []) {
      if (log.plan.targets) add(set, log, 'sets')
      else if (remaining.delete(set.move))
        add(set, log, intervalTime(log.plan, log.plan.exercises.indexOf(set.move)))
    }
  }
  for (const practice of chronological(data.practice ?? [])) {
    if (practice.day <= today) add(practice, practice)
  }
  // Reps already show the weight. Show a second chart only for a comparable change in load.
  return Array.from(series.values())
    .filter((s) => s.metric !== 'load' || s.points.some((p) => p.value !== s.best.value))
    .sort((a, b) => b.points.at(-1)!.day.localeCompare(a.points.at(-1)!.day))
}

export function improvements(list: Series[], source: Log | Practice) {
  return list.flatMap((series) =>
    series.points
      .filter((p) => p.source === source && p.previous !== undefined)
      .map((point) => ({ series, point })),
  )
}
