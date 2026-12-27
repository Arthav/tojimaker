import test from 'node:test'
import assert from 'node:assert/strict'
import { workoutKeys, type Workout } from '../src/catalog'
import {
  advance,
  begin,
  completedWork,
  finish,
  lighterPlan,
  makePlan,
  minutes,
  sequence,
  timedPlan,
} from '../src/engine'
import { experience } from '../src/experience'
import {
  fresh,
  schema,
  weighted,
  lengths,
  levels,
  setCount,
  type Plan,
  type Profile,
} from '../src/model'
import { logSet } from '../src/strength'

const today = '2026-12-27'
const data = fresh(today)
function routine(id: Workout, options: Partial<Profile> = {}) {
  return makePlan(id, { ...data.profile, minutes: 25, level: 'Intermediate', ...options }, 0, [], today)
}
test('bodyweight rounds repeat the same moves and alternate logged reps with timed work', () => {
  const plan = routine('ignition')
  const moves = sequence(plan)
    .filter((s) => s.slot !== undefined)
    .map((s) => s.move)
  assert.deepEqual(moves, [...plan.exercises, ...plan.exercises, ...plan.exercises])
  assert.equal(plan.layout?.format, 'circuit')
  assert.equal(plan.rounds, 3)
  assert.ok(plan.targets!.some((t) => t.seconds))
  assert.ok(plan.targets!.some((t) => t.reps))
})
test('lighter days respect both total set count and the original number of sets per movement', () => {
  for (const id of workoutKeys)
    for (const duration of lengths)
      for (const dumbbells of [true, false]) {
        const p: Profile = { ...data.profile, level: 'Intermediate', minutes: duration, dumbbells }
        const planned = makePlan(id, p, 0, [], today)
        const easy = lighterPlan(planned, p, 0, [], today)
        assert.ok(!easy.exercises.some(weighted))
        assert.ok(minutes(easy) <= minutes(planned))
        assert.ok(schema.safeParse({ ...data, active: begin(easy) }).success)
        assert.ok(setCount(easy) <= setCount(planned))
        for (const [i, move] of easy.exercises.entries()) {
          const previous = planned.targets?.[planned.exercises.indexOf(move)]
          if (previous) assert.ok(easy.targets![i].sets <= previous.sets)
        }
      }
})
test('upper, lower and core sessions get specific preparation and stretches', () => {
  const upper = sequence(routine('upper')),
    legs = sequence(routine('legs')),
    core = sequence(routine('core'))
  assert.notDeepEqual(upper.slice(0, 3), legs.slice(0, 3))
  assert.ok(upper.some((s) => s.move === 'chestStretch'))
  assert.ok(legs.some((s) => s.move === 'hamStretch'))
  assert.ok(core.some((s) => s.move === 'sideStretch'))
  assert.ok(!legs.some((s) => s.move === 'chestStretch'))
})

test('plan format follows the selected moves and guidance respects movement limits', () => {
  for (const id of workoutKeys)
    for (const level of levels)
      for (const duration of lengths)
        for (const dumbbells of [false, true])
          for (const standing of [false, true])
            for (const gentle of [false, true]) {
              const plan = routine(id, { level, minutes: duration, dumbbells, standing, gentle })
              const timed = ['flow', 'tempo', 'rush'].includes(id)
              const straight = !timed && id !== 'core' && plan.exercises.some(weighted)
              assert.equal(
                plan.layout?.format,
                id === 'flow' ? 'mobility' : straight ? 'straight' : 'circuit',
              )
              assert.equal(minutes(plan), id === 'flow' ? 15 : duration)
              const stages = sequence(plan)
              const warm = stages.filter((s) => s.phase === 'warmup'),
                cool = stages.filter((s) => s.phase === 'cooldown')
              assert.equal(
                warm.reduce((a, b) => a + b.seconds, 0),
                360,
              )
              assert.equal(
                cool.reduce((a, b) => a + b.seconds, 0),
                240,
              )
              assert.equal(warm[0].move, 'march')
              assert.equal(cool[0].move, 'cool')
              assert.equal(new Set(warm.map((s) => s.move)).size, 3)
              assert.equal(new Set(cool.map((s) => s.move)).size, 4)
              for (const stage of [...warm, ...cool]) {
                assert.ok(stage.move !== 'rest' && !weighted(stage.move))
                if (standing) assert.notEqual(stage.move, 'hipStretch')
                if (gentle) assert.notEqual(stage.move, 'quadStretch')
                assert.equal(stage.slot, undefined)
              }
              const order = stages.filter((s) => s.slot !== undefined).map((s) => s.move)
              assert.deepEqual(
                order,
                straight
                  ? plan.exercises.flatMap((m, i) => Array(plan.targets![i].sets).fill(m))
                  : Array(plan.rounds).fill(plan.exercises).flat(),
              )
              assert.ok(schema.safeParse({ ...data, active: begin(plan) }).success)
            }
})

function run(plan: Plan, skipIndex?: number) {
  const stages = sequence(plan)
  let state = begin(plan)
  for (const [i, stage] of stages.entries()) {
    const restored = schema.parse(JSON.parse(JSON.stringify({ ...data, active: state }))).active!
    assert.equal(restored.index, i)
    assert.deepEqual(sequence(restored.plan)[i], stage)
    if (i === skipIndex) state = advance(restored, stages, 0, true)
    else
      state = stage.reps
        ? logSet(restored, stages, stage.reps, 5)
        : advance(restored, stages, stage.seconds)
  }
  assert.equal(state.feedback, true)
  return schema.parse({ ...data, active: state }).active!
}

test('circuit entries survive every transition, earn credit once and progress by movement', () => {
  const plan = routine('ignition', { minutes: 15 })
  const done = run(plan)
  assert.ok(completedWork(done))
  assert.deepEqual(
    done.entries?.map((e) => [e.slot, e.set]),
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [0, 2],
      [1, 2],
      [2, 2],
    ],
  )
  const history = finish(data, done, today, 'right', '').history!
  assert.equal(experience({ ...data, history }, today).days, 1)
  const next = makePlan(
    'ignition',
    { ...data.profile, level: 'Intermediate', minutes: 15 },
    0,
    history,
    today,
  )
  assert.equal(next.targets![0].reps, plan.targets![0].reps! + 1)
  const missing = run(plan, 3)
  assert.equal(completedWork(missing), false)
  assert.equal(
    experience({ ...data, history: finish(data, missing, today, 'right', '').history! }, today).xp,
    0,
  )
  const entries = [...done.entries!]
  entries[1] = entries[0]
  assert.equal(schema.safeParse({ ...data, active: { ...done, entries } }).success, false)
  assert.equal(completedWork({ ...done, entries }), false)
})

test('only the main workout earns credit even when all cooldown timers run', () => {
  for (const id of ['tempo', 'rush', 'flow', 'core', 'legs'] as const) {
    const plan = routine(id)
    assert.ok(completedWork(run(plan)))
    assert.ok(!completedWork(run(plan, 3)))
  }
})

test('existing timed and straight-set sessions keep their original order and final timer', () => {
  const { layout: _, ...straight } = routine('forge', { dumbbells: true })
  for (const plan of [timedPlan('ignition', data.profile, 0), straight]) {
    const stages = sequence(plan)
    assert.deepEqual(
      stages.slice(0, 3).map((s) => s.move),
      ['march', 'prep', 'warm'],
    )
    assert.deepEqual(
      stages.filter((s) => s.phase === 'cooldown').map((s) => s.seconds),
      [240],
    )
    assert.ok(completedWork(run(plan)))
  }
})

test('prep excludes flagged movements and upper body favors shoulders over leg stretches', () => {
  const plan = routine('rush', { easier: ['march', 'warm'] })
  const opening = sequence(plan)
    .slice(0, 3)
    .map((s) => s.move)
  assert.ok(!opening.includes('march') && !opening.includes('warm'))
  assert.equal(new Set(opening).size, 3)
  assert.deepEqual(routine('upper', { dumbbells: true }).layout?.cooldown, [
    'chestStretch',
    'backStretch',
    'shoulderStretch',
  ])
})

test('a shorter target after swapping back cannot invalidate an earlier completed interval', () => {
  const plan = routine('ignition', { minutes: 20, level: 'Beginner' })
  const stages = sequence(plan)
  let state = begin(plan)
  for (const stage of stages) {
    if (stage.slot === 2 && stage.set === 2) {
      assert.equal(stage.seconds, 25)
      plan.targets![2].seconds = 20
      state = { ...state, swaps: ['march', 'prep'], left: 20 }
    }
    const current = sequence(plan)
    state = stage.reps ? logSet(state, current, stage.reps) : advance(state, current, state.left)
  }
  assert.ok(completedWork(state))
  const logged = schema.parse({ ...data, ...finish(data, state, today, 'right', '') })
  assert.equal(experience(logged, today).days, 1)
  const first = state.entries!.find((e) => e.timed)!
  first.timed = 15
  assert.equal(completedWork(state), false)
})
