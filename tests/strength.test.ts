import assert from 'node:assert/strict'
import test from 'node:test'
import { workoutKeys, type Workout } from '../src/catalog'
import { shift } from '../src/dates'
import {
  advance,
  begin,
  completedWork,
  finish,
  makePlan,
  minutes,
  sequence,
  timedPlan,
} from '../src/engine'
import { eligible, experience } from '../src/experience'
import {
  fresh,
  hasSetEvidence,
  isTimed,
  lengths,
  levels,
  schema,
  setCount,
  weighted,
  type Log,
  type Plan,
  type Profile,
  type Rating,
} from '../src/model'
import { improvements, records } from '../src/progression'
import { logSet, targetText } from '../src/strength'

const day = '2026-05-01'
const data = fresh(day)
const p: Profile = {
  ...data.profile,
  build: 'power',
  level: 'Intermediate',
  minutes: 25,
  dumbbells: true,
}
const planFor = (history: Log[] = [], date = day, profile = p, id: Workout = 'forge') =>
  makePlan(id, profile, 0, history, date)
const target = (logs: Log[], date = day, profile = p) => planFor(logs, date, profile).targets![0]

// Always walk the same state transitions as the player. No synthetic completion flag.
function perform(plan: Plan, first: number[] = [], weights: number[] = [5]) {
  const stages = sequence(plan)
  let state = begin(plan)
  for (const [index, stage] of stages.entries()) {
    assert.equal(state.index, index)
    if (stage.reps) {
      const n = stage.set! - 1
      const reps = stage.slot === 0 ? (first[n] ?? stage.reps) : stage.reps
      state = logSet(state, stages, reps, stage.slot === 0 ? (weights[n] ?? weights[0]) : 5)
    } else state = advance(state, stages, stage.seconds)
  }
  assert.equal(state.feedback, true)
  assert.equal(completedWork(state), true)
  return state
}
function log(
  first: number[] = [],
  weights = [5],
  date = day,
  rating: Rating = 'right',
  plan = planFor(),
) {
  return finish({ ...data, profile: p }, perform(plan, first, weights), date, rating, '').history![0]
}

test('strength plans assign straight sets within a time budget while preserving timed conditioning', () => {
  for (const id of workoutKeys)
    for (const level of levels)
      for (const duration of lengths) {
        const profile = { ...p, minutes: duration, level }
        const plan = planFor([], day, profile, id)
        const stages = sequence(plan)
        if (['rush', 'tempo', 'flow'].includes(id)) {
          const { layout, ...timing } = plan
          assert.equal(layout?.format, id === 'flow' ? 'mobility' : 'circuit')
          assert.deepEqual(timing, timedPlan(id, profile, 0))
          assert.equal(
            stages.reduce((n, s) => n + s.seconds, 0),
            minutes(plan) * 60,
          )
          continue
        }
        const circuit = id === 'core' || !plan.exercises.some(weighted)
        assert.equal(
          setCount(plan),
          (circuit ? { 15: 6, 20: 10, 25: 15, 30: 15 } : { 15: 5, 20: 8, 25: 10, 30: 12 })[duration],
        )
        assert.equal(stages.filter((s) => s.phase === 'main').length, setCount(plan) * 2 - 1)
        assert.equal(minutes(plan), duration)
        for (const [i, t] of plan.targets!.entries()) {
          assert.equal(!!t.seconds, isTimed(plan.exercises[i]))
          const slots = stages.filter((s) => s.slot === i)
          assert.equal(slots.length, t.sets)
          assert.deepEqual(
            slots.map((s) => s.set),
            [1, 2, 3].slice(0, t.sets),
          )
          assert.ok(t.sets >= 1 && t.sets <= 3)
        }
        const full = perform(plan)
        assert.equal(full.entries?.length, setCount(plan))
        assert.ok(schema.safeParse({ ...data, active: full }).success)
      }
})

test('manual lifts block the timer and require actual valid reps and any required load', () => {
  const plan = planFor()
  const stages = sequence(plan)
  const waiting = advance(begin(plan), stages, 3600)
  assert.equal(waiting.index, 3)
  assert.equal(waiting.elapsed, 3600)
  assert.deepEqual(waiting.entries, [])
  for (const [reps, weight] of [
    [0, 2],
    [1.5, 5],
    [1000, 1],
    [8, 0],
    [8, NaN],
    [8, 1000],
    [8, 2.13],
  ])
    assert.equal(logSet(waiting, stages, reps, weight), waiting)
  assert.equal(logSet(waiting, stages, 8), waiting)
  const rest = logSet(waiting, stages, 8, 5)
  assert.equal(rest.left, 90)
  assert.equal(logSet(rest, stages, 8, 5), rest)
  const resumed = schema.parse(JSON.parse(JSON.stringify({ ...data, active: rest }))).active!
  const again = advance(resumed, stages, 600)
  assert.equal(again.index, 5)
  assert.equal(again.entries?.length, 1)
  assert.equal(advance(logSet(again, stages, 9, 5), stages, 0).left, 30)
})
test('the weakest set controls progression independently for each lift across workouts', () => {
  const solid = log([8, 9])
  assert.equal(target([solid]).reps, 9)
  const miss = log([12, 7])
  assert.equal(target([miss]).reps, 8)
  assert.equal(target([miss]).load, 5)
  assert.equal(planFor([miss]).targets![1].reps, 9)
  const upper = planFor([miss], day, p, 'upper')
  assert.equal(upper.targets![upper.exercises.indexOf('row')].reps, 9)
  assert.equal(target([log([10, 5])]).reps, 5)
  assert.equal(target([log([10, 10], [5, 6])]).load, undefined)
  assert.equal(target([log([10, 10], [5, 6])]).reps, 8)
  assert.equal(target([solid], day, { ...p, minutes: 30 }).reps, 8)
  assert.equal(targetText('bug', planFor().targets![4]), '2 × 5 per side')
})
test('only two comparable comfortable days at the ceiling suggest a heavier load', () => {
  const secondDay = shift(day, 3)
  const previous = log([12, 12], [10])
  const latest = log([12, 12], [10], secondDay)
  const t = target([latest, previous], secondDay)
  assert.equal(t.load, 10.5)
  assert.equal(t.reason, 'load')
  assert.equal(t.reps, 8)
  assert.equal(target([latest, latest], secondDay).load, 10)
  assert.equal(target([latest, log([12, 11], [10])], secondDay).load, 10)
  assert.equal(target([latest, log([12, 12], [9])], secondDay).load, 10)
  assert.equal(target([latest, previous], day).load, 10)
  assert.equal(target([latest, previous], shift(day, 40)).load, undefined)
  assert.equal(target([log([9, 10])], day, { ...p, unit: 'lb' }).load, 11)
})
test('partial, painful, substituted and light attempts never unlock a higher recommendation', () => {
  const good = log([12, 12])
  for (const change of [
    { complete: false },
    { swapped: true },
    { lighter: true },
    { difficult: 'row' as const },
    { rating: 'hard' as const },
    { rating: 'pain' as const },
  ]) {
    const current = { ...good, ...change, day: shift(day, 2) }
    const t = target([current, good], current.day)
    assert.ok(t.reps! <= 8)
    assert.ok((t.load ?? 0) <= 5)
  }
  const pain = finish({ ...data, profile: p }, perform(planFor()), day, 'pain', '')
  assert.equal(pain.hold, true)
  assert.equal(pain.adjustment, -2)
  assert.equal(pain.history![0].complete, false)
  assert.equal(experience({ history: pain.history! }, day).xp, 0)
})
test('imported duplicates, missing loads and skipped strength sets cannot earn XP', () => {
  const ok = log()
  const entries = ok.sets!
  assert.equal(experience({ history: [ok, ok] }, day).xp, 100)
  for (const sets of [
    entries.slice(1),
    [entries[0], ...entries.slice(0, -1)],
    [{ ...entries[0], load: undefined }, ...entries.slice(1)],
  ]) {
    const bad = { ...ok, sets }
    assert.equal(eligible(bad, day), false)
    assert.equal(schema.parse({ ...data, history: [bad] }).history[0].complete, false)
  }
  const stages = sequence(ok.plan)
  let state = begin(ok.plan)
  for (const _stage of stages) state = advance(state, stages, 0, true)
  assert.equal(state.feedback, true)
  assert.equal(completedWork(state), false)
  assert.equal(finish(data, state, day, 'easy', '', undefined, entries).history![0].complete, false)
})
test('mixed workouts log only full timed sets, including holds, alongside actual reps', () => {
  const plan = planFor([], day, { ...p, level: 'Advanced' })
  assert.equal(plan.exercises[4], 'plank')
  const full = perform(plan)
  assert.equal(full.entries!.at(-1)?.held, 25)
  assert.equal(full.workSeconds, 50)
  const easy = finish({ ...data, profile: p }, full, day, 'easy', '').history![0]
  assert.equal(planFor([easy], day, { ...p, level: 'Advanced' }).targets![4].seconds, 30)
  const stages = sequence(plan)
  let state = begin(plan)
  for (const stage of stages) {
    state = stage.reps
      ? logSet(state, stages, 8, 5)
      : advance(state, stages, stage.slot === 4 ? 0 : stage.seconds, stage.slot === 4)
  }
  assert.equal(completedWork(state), false)
  assert.equal(state.entries!.length, 8)
  assert.ok(state.entries!.every((e) => weighted(e.move)))
  assert.equal(hasSetEvidence(plan, state.entries), false)
})
test('personal records take the best comparable set per session with no false first-day PR', () => {
  const first = log([8, 10])
  const second = log([9, 11], [5], shift(day, 2))
  const list = records({ history: [second, first] }, second.day)
  const goblet = list.find((s) => s.move === 'goblet' && s.metric === 'reps')!
  assert.deepEqual(
    goblet.points.map((point) => point.value),
    [10, 11],
  )
  assert.equal(improvements(list, first).length, 0)
  assert.equal(improvements(list, second)[0].point.previous, 10)
  const old = {
    ...first,
    plan: timedPlan('forge', p, 0),
    sets: [{ move: 'goblet' as const, reps: 20, unit: 'kg' as const, load: 10 }],
  }
  assert.equal(target([old]).load, undefined)
  assert.equal(target([old]).reason, 'start')
})

test('an easier day never increases a difficult lift or retains an unmanageable dumbbell', () => {
  const hard = log([2, 2], [15], day, 'hard')
  assert.equal(target([hard]).load, undefined)
  assert.ok(target([hard]).reps! <= 2)
  assert.ok(makePlan('forge', p, 0, [hard], day, true).targets![0].reps! <= 2)
  const skipped = { ...hard, complete: false, sets: [] }
  assert.ok(target([skipped, hard]).reps! <= 2)
  const plan = planFor([], day, { ...p, level: 'Advanced' })
  plan.targets![4].seconds = 43
  const hold = log([], [5], day, 'easy', plan)
  const next = planFor([hold], day, { ...p, level: 'Advanced' })
  assert.equal(next.targets![4].seconds, 45)
  assert.ok(schema.safeParse({ ...data, active: begin(next) }).success)
})

test('incomplete or deliberately shortened sessions cannot carry a new high load into a recommendation', () => {
  const result = log([12, 12], [20])
  for (const nonstandard of [
    { ...result, lighter: true },
    { ...result, complete: false, sets: result.sets?.slice(0, 1) },
  ]) {
    const next = target([nonstandard])
    assert.equal(next.load, undefined)
    assert.equal(next.reps, 8)
  }
})

test('strength records and recommendations stay comparable across kg and lb after a backup round trip', () => {
  const previous = log([12, 12], [5])
  const secondDay = shift(day, 3)
  const profile = { ...p, unit: 'lb' as const }
  const second = log([12, 12], [11], secondDay, 'right', planFor([previous], secondDay, profile))
  const parsed = schema.parse(
    JSON.parse(JSON.stringify({ ...data, profile, history: [second, previous] })),
  )
  const t = target(parsed.history, secondDay, profile)
  assert.equal(t.load, 12)
  assert.equal(t.reps, 8)
  assert.equal(t.reason, 'load')
  assert.equal(
    records(parsed, secondDay).filter((s) => s.move === 'goblet' && s.metric === 'reps').length,
    1,
  )
})
test('a restored active session rejects entries ahead of the cursor or duplicated', () => {
  const plan = planFor()
  const stages = sequence(plan)
  const active = advance(begin(plan), stages, 360)
  const entries = perform(plan).entries!
  assert.equal(schema.safeParse({ ...data, active: { ...active, entries } }).success, false)
  assert.equal(
    schema.safeParse({ ...data, active: { ...active, index: 7, entries: [entries[0], entries[0]] } })
      .success,
    false,
  )
  assert.equal(
    schema.safeParse({ ...data, active: { ...active, index: 7, entries: [entries[1]] } }).success,
    true,
  )
})
