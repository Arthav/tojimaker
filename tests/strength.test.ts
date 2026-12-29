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
  planForDay,
  lighterPlan,
  minutes,
  scheduledFor,
  sequence,
  timedPlan,
} from '../src/engine'
import { eligible, experience } from '../src/experience'
import {
  fresh,
  hasSetEvidence,
  isTimed,
  isHold,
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
import { improvements, records, skillTree, skillList, type Skill } from '../src/progression'
import { logSet, targetText, endHold, extendSet } from '../src/strength'
import { measured, scheduledDose, startOf, trainingVolume, weeklyChange } from '../src/volume'
import { challenges, challengeResult, wallEndurance } from '../src/readiness'
import { assessmentPatch } from '../src/assessment'
import { nextSets } from '../src/setReview'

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

function athlete(...steps: Skill[]) {
  const player = fresh(day)
  player.profile.minutes = 20
  player.practice = steps.map((move) => ({ move, day, unit: 'kg' }))
  return player
}

test('one daily plan uses four independent skill levels and respects equipment and movement limits', () => {
  const player = athlete('wall', 'knee', 'sit', 'squat', 'pulse', 'brace', 'kneel', 'hang', 'negative')
  player.bar = true
  const plan = () => planForDay(player, 'forge', day)
  assert.deepEqual(plan().exercises, ['pulse', 'negative', 'hinge', 'knee', 'kneel'])
  assert.equal(schema.safeParse({ ...player, active: begin(plan()) }).success, true)
  assert.ok(completedWork(perform(plan())))
  player.bar = false
  player.profile.standing = true
  player.profile.lower = 1
  assert.deepEqual(plan().exercises, ['squat', 'squeeze', 'hinge', 'wall', 'brace'])
  player.profile.gentle = true
  player.profile.easier = ['wall']
  assert.ok(
    !plan().exercises.some((m) => ['wall', 'sit', 'squat', 'pulse', 'goblet', 'negative'].includes(m)),
  )
})

test('each skill can be scheduled, resumed and completed without affecting recovery or cardio', () => {
  const player = athlete(...skillList)
  player.bar = true
  player.profile.dumbbells = true
  for (const branch of skillTree(player, day)) {
    for (const node of branch.nodes) {
      const focused = {
        ...player,
        practice: player.practice!.filter((entry) => entry.move === node.move),
      }
      const plan = planForDay(focused, 'forge', day)
      assert.ok(plan.exercises.includes(node.move), node.move)
      assert.equal(new Set(plan.exercises).size, plan.exercises.length)
      assert.ok(completedWork(perform(schema.parse({ ...focused, active: begin(plan) }).active!.plan)))
    }
  }
  for (const id of ['flow', 'tempo', 'rush'] as const)
    assert.deepEqual(planForDay(player, id, day), makePlan(id, player.profile, 0, [], day))
})

test('old arm accessories and lighter days never replace the measured main variation', () => {
  const player = athlete()
  const upper = makePlan('upper', { ...player.profile, level: 'Intermediate' }, 0, [], day)
  assert.deepEqual(
    upper.exercises.filter((m) => m === 'knee' || m === 'wall'),
    ['knee', 'wall'],
  )
  const regular = log([], [5], day, 'right', upper)
  const light = log([], [5], shift(day, 1), 'right', makePlan('ignition', player.profile, 0, [], day))
  player.history = [{ ...light, lighter: true }, regular]
  const plan = planForDay(player, 'upper', shift(day, 2))
  assert.ok(plan.exercises.includes('knee'))
  assert.ok(!plan.exercises.includes('wall'))
})

test('assessment sets independent variations and starting doses without inventing workout credit', () => {
  const player = athlete()
  const result = assessmentPatch(player, day, { wall: 2, sit: 3, brace: 2, hang: 1 })
  const first = schema.parse({ ...player, ...result })
  const plan = planForDay(first, 'ignition', day)
  assert.deepEqual(plan.exercises, ['pulse', 'knee', 'march', 'hang', 'kneel'])
  assert.equal(plan.targets![1].reps, 3)
  assert.equal(plan.targets![4].seconds, 10)
  assert.equal(experience(first, day).xp, 0)
  assert.equal(challenges(first, day).length, 0)
  assert.equal(first.history.length, 0)
  assert.deepEqual(assessmentPatch(first, day, {}), {})
})

test('capacity sets the first workout independently and only actual work earns progression', () => {
  const player = athlete()
  const first = schema.parse({
    ...player,
    ...assessmentPatch(player, day, {
      wall: 2,
      sit: 2,
      brace: 2,
      hang: 1,
      capacity: { knee: 20, squat: 5, kneel: 50, hang: 15 },
    }),
  })
  const plan = planForDay(first, 'ignition', day)
  const dose = (p: Plan) => p.targets!.map((t) => [t.sets, t.reps ?? t.seconds])
  assert.deepEqual(dose(plan), [
    [1, 3],
    [2, 12],
    [2, 25],
    [1, 10],
    [2, 30],
  ])
  assert.equal(first.practice!.find((e) => e.move === 'knee')!.reps, 3)
  assert.equal(experience(first, day).xp, 0)
  assert.equal(challenges(first, day).length, 0)
  const done = perform(schema.parse({ ...first, active: begin(plan) }).active!.plan)
  const next = (rating: Rating) => {
    const { history } = finish(first, done, day, rating, '')
    return planForDay({ ...first, history: history! }, 'ignition', shift(day, 1))
  }
  assert.deepEqual(dose(next('easy')), [
    [2, 3],
    [2, 13],
    [2, 25],
    [2, 10],
    [2, 35],
  ])
  assert.deepEqual(dose(next('hard'))[1], [1, 11])
})

test('all 14 variations use capacity for the right movement, units and timer', () => {
  const player = athlete()
  for (const branch of skillTree(player, day)) {
    for (const { move, level } of branch.nodes) {
      player.profile.dumbbells = move === 'goblet'
      const measured = schema.parse({
        ...player,
        ...assessmentPatch(player, day, {
          [branch.key]: level,
          capacity: { [move]: isHold(move) ? 50 : 20 },
          load: 5,
          unit: 'kg',
        }),
      })
      const plan = planForDay(measured, 'ignition', day)
      const target = plan.targets![plan.exercises.indexOf(move)]
      assert.ok(target, move)
      assert.equal(target.sets, 2, move)
      assert.equal(isHold(move) ? target.seconds : target.reps, isHold(move) ? 30 : 12, move)
      if (move === 'goblet') assert.equal(target.load, 5)
      assert.equal(measured.practice!.filter((e) => e.assessment?.capacity).length, 1)
      assert.ok(completedWork(perform(plan)))
    }
  }
})

test('a short second set previews the next scheduled dose for every level and rotation', () => {
  for (const branch of skillTree(fresh(day), day)) {
    for (const { move, level } of branch.nodes) {
      for (const build of ['lean', 'athletic', 'power'] as const) {
        // These lengths include all four paths in the starting full-body session.
        for (const minutes of [20, 25, 30] as const) {
          const player = athlete()
          Object.assign(player.profile, { build, minutes, dumbbells: move === 'goblet' })
          Object.assign(
            player,
            assessmentPatch(player, day, {
              [branch.key]: level,
              capacity: { [move]: isHold(move) ? 50 : 20 },
              load: 5,
              unit: 'kg',
            }),
          )
          const plan = planForDay(player, 'ignition', day)
          const stages = sequence(plan)
          let state = begin(plan)
          for (const stage of stages) {
            const short = stage.move === move && stage.set === 2
            if (stage.reps) state = logSet(state, stages, short ? 8 : stage.reps, 5)
            else if (short) state = endHold(advance(state, stages, 17), stages)
            else state = advance(state, stages, stage.seconds)
          }
          const saved = schema.parse({ ...player, ...finish(player, state, day, 'right', '') })
          const forecast = nextSets(saved, saved.history[0], day).get(move)
          const label = [build, minutes, move].join(' ')
          assert.ok(forecast?.date, label)
          assert.equal(forecast.target.reps ?? forecast.target.seconds, isHold(move) ? 17 : 8, label)
          assert.equal(challenges(saved, day).length, 0, label)
          // Walk the calendar independently, checking that no earlier session uses this move.
          const calendar = Array.from({ length: 28 }, (_, i) => shift(day, i + 1))
          const first = calendar.find((date) => {
            const next = planForDay(saved, scheduledFor(saved, date), date)
            return next.targets && next.exercises.includes(move)
          })
          assert.equal(forecast.date, first, label)
          const date = forecast.date
          const next = planForDay(saved, scheduledFor(saved, date), date)
          assert.deepEqual(forecast.target, next.targets?.[next.exercises.indexOf(move)], label)
        }
      }
    }
  }
})

test('short, light and retaken workouts respect capacity caps, progress and journal boundaries', () => {
  const player = athlete()
  player.profile.minutes = 15
  Object.assign(
    player,
    assessmentPatch(player, day, {
      wall: 2,
      sit: 1,
      hang: 3,
      capacity: { knee: 3, sit: 4, pullup: 1 },
    }),
  )
  const first = planForDay(player, 'ignition', day)
  assert.equal(first.rounds, 1)
  assert.deepEqual(
    first.targets!.map((t) => t.reps),
    [2, 1, 1],
  )
  assert.ok(completedWork(perform(schema.parse({ ...player, active: begin(first) }).active!.plan)))
  const lighter = lighterPlan(first, player.profile, 0, [], day, player)
  assert.ok(setCount(lighter) <= setCount(first))
  player.profile.minutes = 25
  Object.assign(
    player,
    assessmentPatch(player, day, {
      wall: 2,
      brace: 2,
      capacity: { knee: 60, kneel: 120 },
    }),
  )
  const next = planForDay(player, 'ignition', day)
  assert.deepEqual(
    next.targets!.map((t) => t.sets),
    [1, 3, 3, 1, 3],
  )
  assert.equal(next.targets![1].reps, 20)
  assert.equal(next.targets![4].seconds, 45)
  Object.assign(player, finish(player, perform(next), day, 'easy', ''))
  Object.assign(player, assessmentPatch(player, day, { wall: 2, capacity: { knee: 8 } }))
  const changed = planForDay(player, 'ignition', day)
  assert.equal(changed.targets![1].sets, 2)
  assert.equal(changed.targets![1].reps, 4)
  assert.equal(changed.targets![4].seconds, 45)
})

test('capacity progression needs full sets and recent evidence to add a set', () => {
  const player = athlete()
  Object.assign(player, assessmentPatch(player, day, { sit: 2, capacity: { squat: 5 } }))
  const plan = planForDay(player, 'ignition', day)
  const complete = log([3], [], day, 'right', plan)
  const tomorrow = shift(day, 1)
  const next = (...history: Log[]) =>
    planForDay({ ...player, history }, 'ignition', tomorrow).targets![0]
  assert.equal(next(complete).sets, 1)
  assert.equal(next(complete).reps, 4)
  assert.equal(next(complete, { ...complete, day: shift(day, -1) }).sets, 2)
  assert.equal(next(complete, { ...complete, day: shift(day, -30) }).sets, 1)
  for (const bad of [{ lighter: true }, { swapped: true }, { complete: false }]) {
    const result = next({ ...complete, rating: 'easy', ...bad })
    assert.equal(result.sets, 1)
    assert.ok(result.reps! <= 3)
  }
  const missed = next(log([1], [], day, 'easy', plan))
  assert.equal(missed.reps, 1)
  assert.equal(missed.sets, 1)
})

test('a lower reassessment supersedes old levels and targets, retaining records and other branches', () => {
  const player = trained('wall', 'knee', 'push', 'sit', 'squat')
  const date = player.history[0].day
  const old = player.practice
  const lower = schema.parse({ ...player, ...assessmentPatch(player, date, { wall: 1 }) })
  assert.equal(skillTree(lower, date)[0].current?.move, 'wall')
  assert.equal(skillTree(lower, date)[1].current?.move, 'squat')
  assert.deepEqual(lower.practice?.slice(-old!.length), old)
  const plan = planForDay(lower, 'forge', date)
  assert.equal(plan.exercises[3], 'wall')
  assert.equal(plan.targets![3].reps, 3)
  const pause = schema.parse({
    ...lower,
    ...assessmentPatch(lower, date, { wall: 0, sit: 0, brace: 0, hang: 0 }),
  })
  assert.ok(skillTree(pause, date).every((b) => !b.working))
  for (const id of ['forge', 'upper', 'ignition', 'legs', 'core'] as const) {
    const session = planForDay(pause, id, date)
    assert.ok(!session.exercises.some((m) => skillList.some((s) => s === m)), id)
    assert.equal(new Set(session.exercises).size, session.exercises.length)
  }
})

function trained(...moves: Skill[]) {
  const player = athlete(...moves)
  player.bar = true
  player.profile.dumbbells = true
  const plan = planForDay(player, 'forge', day)
  const session = log([], [5], day, 'right', plan)
  for (const set of session.sets!) if (set.reps) set.reps = 10
  player.history = [{ ...session, day: shift(day, 1) }, session]
  return player
}

test('assessment preserves the trial load across unit changes and respects updated limits', () => {
  const player = athlete()
  player.profile.dumbbells = true
  player.profile.unit = 'lb'
  const assess = () =>
    schema.parse({
      ...player,
      ...assessmentPatch(player, day, { sit: 4, load: 2.5, unit: 'kg' }),
    })
  const plan = planForDay(assess(), 'forge', day)
  assert.equal(plan.exercises[0], 'goblet')
  assert.equal(plan.targets![0].load, 5.5)
  assert.equal(plan.targets![0].reps, 3)
  player.profile.lower = 1
  assert.equal(planForDay(assess(), 'forge', day).exercises[0], 'squat')
  assert.equal(assess().practice?.length, 2)
})

test('retesting the same level requires fresh workout evidence before a challenge', () => {
  const player = trained('wall')
  const date = player.history[0].day
  const ready = (data: typeof player) => challenges(data, date).some((t) => t.next.move === 'knee')
  assert.equal(ready(player), true)
  const retested = schema.parse({ ...player, ...assessmentPatch(player, date, { wall: 1 }) })
  assert.equal(ready(retested), false)
  assert.equal(planForDay(retested, 'forge', date).targets![3].reps, 3)
})

test('a new push-up level starts from capacity while only the real trial counts for records and volume', () => {
  const date = shift(day, 1)
  const player = trained('wall', 'knee')
  player.profile.dumbbells = false
  const before = trainingVolume(player, date)
  const priorRecords = records(player, date).filter((r) => r.move === 'knee')
  assert.ok(priorRecords.length)
  for (const [capacity, sets, reps] of [
    [3, 1, 2],
    [5, 1, 3],
    [8, 2, 4],
    [12, 2, 7],
    [20, 2, 12],
    [99, 2, 20],
  ]) {
    const patch = challengeResult(player, date, 'push', {
      result: 'pass',
      controlled: true,
      amount: 3,
      effort: capacity === 3 ? 'comfortable' : 'more',
      capacity,
    })
    const promoted = schema.parse({ ...player, ...patch })
    const first = planForDay(promoted, 'ignition', date)
    const target = first.targets![first.exercises.indexOf('push')]
    assert.deepEqual([target.sets, target.reps], [sets, reps], String(capacity))
    assert.equal(promoted.practice![0].promotion?.capacity, capacity)
    assert.deepEqual(promoted.history, schema.parse(player).history)
    assert.deepEqual(promoted.practice!.slice(1), player.practice)
    assert.equal(trainingVolume(promoted, date).totals.reps, before.totals.reps + 3)
    assert.equal(records(promoted, date).find((r) => r.move === 'push')!.best.value, 3)
    assert.deepEqual(
      records(promoted, date).filter((r) => r.move === 'knee'),
      priorRecords,
    )
    assert.equal(experience(promoted, date).xp, experience(player, date).xp)
  }
})

test('all ten promotions require a real trial and change the next plan independently', () => {
  const date = shift(day, 1)
  for (const path of skillTree(data, day)) {
    for (const node of path.nodes.slice(1)) {
      const player = trained(...path.nodes.slice(0, node.level - 1).map((n) => n.move))
      const trial = challenges(player, date).find((t) => t.next.move === node.move)!
      assert.ok(trial, node.move)
      const before = planForDay(player, 'forge', date)
      const pass = { result: 'pass', amount: trial.amount, controlled: true } as const
      const result = (patch: Partial<typeof pass> = {}) =>
        challengeResult(player, date, node.move, { ...pass, ...patch })
      assert.equal(challengeResult(player, date, node.move, { ...pass, controlled: false }), undefined)
      assert.equal(result({ amount: trial.amount - 1 }), undefined)
      if (weighted(node.move)) assert.equal(result(), undefined)
      const earned = challengeResult(player, date, node.move, { ...pass, load: 3 })!
      const promoted = schema.parse({ ...player, ...earned })
      assert.deepEqual(promoted.history, schema.parse(player).history)
      assert.equal(experience(promoted, date).xp, experience(player, date).xp)
      const after = planForDay(promoted, 'forge', date)
      const slot = before.exercises.indexOf(trial.current.move)
      assert.equal(after.exercises[slot], node.move)
      assert.deepEqual(
        after.exercises.filter((m) => m !== node.move),
        before.exercises.filter((m) => m !== trial.current.move),
      )
      // The milestone stores the full trial but the plan starts below it
      // where a smaller dose is possible.
      assert.equal(promoted.practice![0].reps ?? promoted.practice![0].held, trial.amount)
      assert.equal(
        after.targets![slot].reps ?? after.targets![slot].seconds,
        trial.amount === 3 ? 2 : trial.amount,
      )
      assert.equal(after.targets![slot].sets, 1)
      if (weighted(node.move)) assert.equal(after.targets![slot].load, 3)
      const capacity = isHold(node.move) ? 40 : 12
      const stronger = schema.parse({
        ...player,
        ...challengeResult(player, date, node.move, { ...pass, effort: 'more', capacity, load: 3 }),
      })
      const high = planForDay(stronger, 'forge', date).targets![slot]
      assert.equal(high.reps ?? high.seconds, isHold(node.move) ? 24 : 7, node.move)
      assert.equal(high.sets, Math.min(2, before.targets![slot].sets), node.move)
      assert.equal(stronger.practice![0].reps ?? stronger.practice![0].held, trial.amount)
      assert.equal(stronger.practice![0].promotion?.capacity, capacity)
      if (weighted(node.move)) {
        stronger.profile.unit = 'lb'
        assert.equal(planForDay(stronger, 'forge', date).targets![slot].load, 6.6)
      }
      assert.equal(challengeResult(promoted, date, node.move, pass), undefined)
      assert.ok(completedWork(perform(after)))
    }
  }
})

test('re-earning a level ignores same-day old attempts without losing history or best sets', () => {
  const date = shift(day, 1)
  const player = trained('wall', 'knee')
  player.profile.dumbbells = false
  const old = trained('wall', 'knee', 'push')
  const previous = old.history.map((l) => ({ ...l, day: date }))
  const history = [...player.history, ...previous]
  const lower = { ...player, history }
  const result = challengeResult(lower, date, 'push', {
    result: 'pass',
    controlled: true,
    amount: 8,
    effort: 'limit',
  })
  assert.ok(result)
  const next = schema.parse({ ...lower, ...result })
  const first = planForDay(next, 'ignition', date)
  assert.deepEqual([first.targets![1].sets, first.targets![1].reps], [1, 4])
  assert.equal(
    challenges(next, date).some((c) => c.current.move === 'push'),
    false,
  )
  assert.equal(
    records(next, date).find((r) => r.move === 'push' && r.context === 'Strength sets')?.best.value,
    10,
  )
  assert.deepEqual(next.history, schema.parse(lower).history)
  const saved = schema.parse({ ...next, ...finish(next, perform(first), date, 'right', '') })
  assert.equal(planForDay(saved, 'ignition', shift(date, 2)).targets![1].reps, 5)
  const retaken = schema.parse({
    ...lower,
    ...assessmentPatch(lower, date, { wall: 3, capacity: { push: 8 } }),
  })
  assert.equal(planForDay(retaken, 'ignition', date).targets![1].reps, 4)
  assert.deepEqual(retaken.history, next.history)
})

test('invalid estimates cannot grant a level and earlier challenge backups keep their logged amounts', () => {
  const player = trained('wall', 'knee')
  const date = shift(day, 1)
  for (const capacity of [3, 2, 3.5, 1000, NaN])
    assert.equal(
      challengeResult(player, date, 'push', {
        result: 'pass',
        amount: 3,
        controlled: true,
        effort: 'more',
        capacity,
      }),
      undefined,
    )
  const legacy = schema.parse({
    ...player,
    practice: [{ move: 'push', challenge: true, reps: 5, day: date, unit: 'kg' }, ...player.practice!],
  })
  assert.equal(planForDay(legacy, 'forge', date).targets![3].reps, 5)
  assert.equal(records(legacy, date).find((r) => r.move === 'push')?.best.value, 5)
})

test('challenge eligibility needs two recent distinct successful days, no automatic XP or unlock from volume', () => {
  const player = trained('wall')
  const [last, first] = player.history
  const date = last.day
  const ready = () => challenges(player, date).some((t) => t.next.move === 'knee')
  assert.ok(ready())
  player.history = [last, last]
  assert.equal(ready(), false)
  player.history = [last, first]
  assert.equal(challenges(player, shift(day, 28)).length, 0)
  for (const invalid of [
    { complete: false },
    { rating: 'hard' as const },
    { rating: 'pain' as const },
    { swapped: true },
    { lighter: true },
    { difficult: 'wall' as const },
    { sets: [] },
    { sets: last.sets!.map((s) => (s.move === 'wall' ? { ...s, reps: 1 } : s)) },
  ]) {
    player.history = [{ ...last, ...invalid }, last, first]
    assert.equal(ready(), false)
  }
  player.history = [last, first]
  player.hold = true
  assert.equal(ready(), false)
  player.hold = false
  player.profile.upper = 0
  assert.equal(ready(), false)
  player.profile.upper = 2
  player.active = begin(last.plan)
  assert.equal(ready(), false)
  player.active = null
  player.history = [
    { ...last, sets: last.sets!.map((s) => (s.move === 'wall' ? { ...s, reps: 50 } : s)) },
  ]
  assert.equal(wallEndurance(player, date), 50)
  assert.equal(ready(), false)
  assert.ok(planForDay(player, 'forge', date).exercises.includes('wall'))
})

test('failed trials survive backup, require a later success and respect pain and bar changes', () => {
  const player = trained('hang', 'wall')
  const date = player.history[0].day
  const failed = schema.parse({
    ...player,
    ...challengeResult(player, date, 'knee', { result: 'miss' }),
  })
  assert.deepEqual(failed.practice, player.practice)
  assert.deepEqual(
    challenges(failed, date)
      .map((t) => t.next.move)
      .filter((m) => m === 'knee'),
    [],
  )
  const retry = shift(date, 1)
  failed.history.unshift({ ...player.history[0], day: retry })
  assert.ok(challenges(failed, retry).some((t) => t.next.move === 'knee'))
  assert.equal(challengeResult(failed, retry, 'negative', { result: 'pain' })?.hold, true)
  failed.bar = false
  assert.equal(
    challengeResult(failed, retry, 'negative', { result: 'pass', controlled: true, amount: 2 }),
    undefined,
  )
})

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
test('12 and 8 of 12 carry forward as two sets of 8 across routines and rebuild from logged sets', () => {
  const player = athlete()
  Object.assign(
    player,
    assessmentPatch(player, day, { wall: 2, sit: 2, capacity: { knee: 20, squat: 20 } }),
  )
  const plan = planForDay(player, 'ignition', day)
  const done = perform(plan)
  const second = done.entries!.find((e) => e.move === 'knee' && e.set === 2)!
  second.reps = 8
  const saved = schema.parse({ ...player, ...finish(player, done, day, 'right', '') })
  assert.deepEqual(
    saved.history[0].sets!.filter((e) => e.move === 'knee').map((e) => e.reps),
    [12, 8],
  )
  assert.ok(saved.history[0].complete)
  assert.equal(challenges(saved, day).length, 0)
  for (const workout of ['upper', 'forge', 'ignition'] as const) {
    const next = planForDay(saved, workout, shift(day, 2))
    const t = next.targets![next.exercises.indexOf('knee')]
    assert.deepEqual([t.sets, t.reps], [2, 8])
    assert.equal(sequence(next).filter((s) => s.move === 'knee' && s.reps === 8).length, 2)
  }
  const rebuild = planForDay(saved, 'ignition', shift(day, 2))
  assert.equal(rebuild.targets![0].reps, 13)
  const recovered = { ...saved, ...finish(saved, perform(rebuild), shift(day, 2), 'right', '') }
  assert.equal(planForDay(recovered, 'ignition', shift(day, 4)).targets![1].reps, 9)
  // Both squat days qualify independently. The push-up path is still rebuilding.
  assert.deepEqual(
    challenges(recovered, shift(day, 4)).map((t) => t.current.move),
    ['squat'],
  )
  const targeted = schema.parse({
    ...player,
    ...finish(player, done, day, 'hard', '', undefined, undefined, ['knee']),
  })
  const adjusted = planForDay(targeted, 'ignition', day)
  assert.deepEqual(
    adjusted.targets!.slice(0, 2).map((t) => [t.sets, t.reps]),
    [
      [2, 12],
      [2, 8],
    ],
  )
  assert.deepEqual(targeted.history[0].hardMoves, ['knee'])
  assert.deepEqual(targeted.profile, player.profile)
})

test('the next target uses repeatable reps, not the strongest set or a fixed increment', () => {
  const player = athlete()
  Object.assign(player, assessmentPatch(player, day, { wall: 2, capacity: { knee: 14 } }))
  const plan = planForDay(player, 'ignition', day)
  assert.equal(plan.targets![1].reps, 8)
  for (const [a, b, expected] of [
    [8, 8, 9],
    [12, 8, 9],
    [12, 10, 10],
    [12, 12, 12],
    [15, 15, 15],
    [25, 25, 20],
  ]) {
    const done = perform(plan)
    for (const entry of done.entries!) if (entry.move === 'knee') entry.reps = entry.set === 1 ? a : b
    for (const rating of ['right', 'easy'] as const) {
      const saved = schema.parse({ ...player, ...finish(player, done, day, rating, '') })
      const next = nextSets(saved, saved.history[0], day).get('knee')!.target
      assert.deepEqual([next.sets, next.reps], [2, expected], [a, b, rating].join(' '))
    }
    const hard = {
      ...player,
      ...finish(player, done, day, 'right', '', undefined, undefined, ['knee'] as const),
    }
    assert.ok(planForDay(hard, 'ignition', day).targets![1].reps! <= 8)
  }
  assert.equal(target([log([11, 10])]).reps, 10)
  assert.equal(target([log([12, 12], [5, 6])]).reps, 8)
})

test('all 14 levels learn from sustained extra reps or timed extensions across reloads', () => {
  for (const path of skillTree(fresh(day), day))
    for (const { move, level } of path.nodes) {
      const player = athlete()
      player.profile.dumbbells = move === 'goblet'
      Object.assign(
        player,
        assessmentPatch(player, day, {
          [path.key]: level,
          capacity: { [move]: isHold(move) ? 50 : 14 },
          load: 5,
          unit: 'kg',
        }),
      )
      const plan = planForDay(player, 'ignition', day)
      const stages = sequence(plan)
      let state = begin(plan)
      for (const stage of stages) {
        if (stage.move === move && isHold(move)) {
          state = extendSet(state, stages)
          state = schema.parse({ ...player, active: state }).active!
          assert.equal(state.left, 35)
        }
        state = stage.reps
          ? logSet(state, stages, stage.move === move ? 12 : stage.reps, 5)
          : advance(state, stages, state.left)
      }
      assert.equal(completedWork(state), true, move)
      const saved = schema.parse({ ...player, ...finish(player, state, day, 'right', '') })
      const forecast = nextSets(saved, saved.history[0], day).get(move)!.target
      assert.equal(forecast.reps ?? forecast.seconds, isHold(move) ? 35 : 12, move)
      assert.equal(scheduledDose(saved, day, move)?.text, targetText(move, forecast))
      const totals = trainingVolume(saved, day).byMove.get(move)![0].totals
      assert.equal(totals.sets, 2)
      assert.equal(isHold(move) ? totals.held : totals.reps, isHold(move) ? 70 : 24)
      if (move === 'goblet') assert.equal(totals.kg, 120)
    }
})

test('training volume respects units, per-side counts, dates, partial sessions and practice', () => {
  const sum = measured([
    { move: 'row', reps: 10, load: 5, unit: 'kg' },
    { move: 'bug', reps: 7, unit: 'kg' },
    { move: 'goblet', reps: 5, load: 22.046226218, unit: 'lb' },
  ])
  assert.equal(sum.reps, 29)
  assert.equal(sum.kg, 150)
  const player = athlete()
  player.history = [
    { ...log([8, 9]), complete: false, sets: [{ move: 'knee', slot: 1, set: 1, reps: 12, unit: 'kg' }] },
  ]
  player.practice = [
    { day, move: 'knee', reps: 8, unit: 'kg' },
    { day, move: 'brace', held: 24, unit: 'kg', challenge: true },
    {
      day,
      move: 'knee',
      reps: 3,
      unit: 'kg',
      assessment: { workouts: 0, comfortable: true, capacity: 20 },
    },
    { day: shift(day, -7), move: 'knee', reps: 10, unit: 'kg' },
    { day: shift(day, 1), move: 'knee', reps: 100, unit: 'kg' },
  ]
  player.walks = { [day]: 15 }
  assert.equal(startOf('This week', day), '2026-04-27')
  assert.equal(startOf('This month', day), '2026-05-01')
  const today = trainingVolume(player, day, day)
  assert.equal(today.totals.reps, 20)
  assert.equal(today.totals.workouts, 0)
  assert.equal(today.totals.held, 24)
  assert.equal(today.totals.walk, 900)
  assert.equal(today.totals.sets, 3)
  assert.equal(trainingVolume(player, day).totals.reps, 30)
  const delta = weeklyChange(player, day, 'knee')
  assert.equal(delta.now.reps, 20)
  assert.equal(delta.last.reps, 10)
})

test('interval volume uses the work clock, counts a sample only once and preserves interrupted intervals', () => {
  const player = athlete()
  const plan = planForDay(player, 'rush', day)
  const stages = sequence(plan)
  const move = plan.exercises[0]
  const partial = advance(begin(plan), stages, 367)
  const resumed = schema.parse({ ...player, active: partial }).active!
  const part = finish(player, { ...resumed, feedback: true, endedEarly: true }, day, 'right', '')
  assert.equal(trainingVolume({ ...player, ...part }, day).byMove.get(move)![0].totals.timed, 7)
  const done = advance(resumed, stages, 2000)
  const saved = schema.parse({
    ...player,
    ...finish(player, done, day, 'right', '', undefined, [{ move, reps: 11, unit: 'kg' }]),
  })
  for (const intervals of [done.intervals, undefined]) {
    saved.history[0].intervals = intervals
    const report = trainingVolume(saved, day)
    assert.equal(report.totals.timed, plan.work * plan.exercises.length * plan.rounds)
    assert.equal(report.totals.reps, 11)
    assert.equal(report.byMove.get(move)![0].totals.timed, plan.work * plan.rounds)
  }
})

test('cardio only carries repeated extensions into matching stations and never trades them for skipped work', () => {
  const player = athlete()
  const plan = planForDay(player, 'rush', day)
  const stages = sequence(plan)
  function session(skip: boolean) {
    let state = begin(plan)
    for (const stage of stages) {
      if (stage.slot === 0 || (stage.slot === 1 && state.index === 5)) {
        state = extendSet(state, stages)
        state = schema.parse({ ...player, active: state }).active!
        assert.equal(state.left, 30)
      }
      if (skip && stage.slot === 2) {
        state = advance(state, stages, 20)
        state = advance(state, stages, 0, true)
      } else state = advance(state, stages, state.left)
    }
    return state
  }
  const partial = session(true)
  assert.ok(partial.workSeconds! > 250)
  assert.equal(completedWork(partial), false)
  const done = session(false)
  assert.equal(completedWork(done), true)
  const saved = schema.parse({ ...player, ...finish(player, done, day, 'right', '') })
  const next = planForDay(saved, 'rush', shift(day, 2))
  assert.deepEqual(next.durations, [30, 25, 25, 25, 25])
  assert.equal(
    sequence(next).reduce((n, s) => n + s.seconds, 0),
    1200,
  )
  assert.equal(sequence(next)[4].seconds, 30)
  const tempo = planForDay(saved, 'tempo', day)
  assert.equal(tempo.durations![tempo.exercises.indexOf(plan.exercises[0])], 30)
  assert.equal(planForDay(saved, 'rush', shift(day, 30)).durations, undefined)
  const hard = { ...player, ...finish(player, done, day, 'hard', '') }
  assert.equal(planForDay(hard, 'rush', day).durations, undefined)
})

test('one near miss keeps the target, two on different days lower it without an extra set', () => {
  const first = log([8, 7])
  const next = shift(day, 1)
  assert.equal(target([first]).reps, 8)
  assert.equal(target([first, first]).reps, 8)
  assert.equal(target([log([8, 7], [5], next), first], next).reps, 7)
})

test('an early hold records actual seconds, survives resume and lowers only that timer', () => {
  const player = athlete()
  Object.assign(
    player,
    assessmentPatch(player, day, { brace: 2, wall: 2, capacity: { kneel: 50, knee: 20 } }),
  )
  const plan = planForDay(player, 'ignition', day)
  const stages = sequence(plan)
  let state = begin(plan)
  for (const s of stages) {
    if (s.move === 'kneel' && s.set === 2) {
      assert.equal(endHold(state, stages), state)
      state = endHold(advance(state, stages, 17), stages)
      state = schema.parse({ ...player, active: state }).active!
    } else state = s.reps ? logSet(state, stages, s.reps) : advance(state, stages, s.seconds)
  }
  assert.equal(state.entries!.at(-1)?.held, 17)
  assert.equal(state.entries!.at(-1)?.plannedSeconds, 30)
  assert.equal(completedWork(state), false)
  const saved = schema.parse({ ...player, ...finish(player, state, day, 'right', '') })
  assert.equal(experience(saved, day).xp, 0)
  const next = planForDay(saved, 'ignition', day)
  assert.equal(next.targets![4].seconds, 17)
  assert.deepEqual([next.targets![1].sets, next.targets![1].reps], [2, 12])
})

test('an unfinished workout does not erase an unattempted knee push-up assessment', () => {
  const player = athlete()
  Object.assign(player, assessmentPatch(player, day, { wall: 2, capacity: { knee: 20 } }))
  const plan = planForDay(player, 'ignition', day)
  const stopped = { ...begin(plan), feedback: true, endedEarly: true }
  const saved = { ...player, ...finish(player, stopped, day, 'right', '') }
  const next = planForDay(saved, 'ignition', shift(day, 2))
  assert.deepEqual([next.targets![1].sets, next.targets![1].reps], [2, 12])
  assert.equal(experience(saved, day).xp, 0)
})

test('a locally hard exercise cannot earn a challenge when the overall workout felt fine', () => {
  const player = trained('wall', 'sit')
  const today = player.history[0].day
  const readyMoves = () => challenges(player, today).map((t) => t.current.move)
  assert.deepEqual(readyMoves(), ['wall', 'sit', 'brace', 'hang'])
  player.history[0].hardMoves = ['wall']
  assert.deepEqual(readyMoves(), ['sit', 'brace', 'hang'])
  const next = planForDay(player, 'forge', today)
  assert.equal(next.targets![3].reason, 'ease')
  assert.equal(next.targets![0].reason, 'add')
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
  const [, squats, core] = skillTree({ ...data, history: [easy] }, day)
  assert.equal(squats.training?.level, 4)
  assert.equal(squats.training?.set.load, 5)
  assert.equal(core.training?.level, 3)
  assert.equal(core.training?.set.held, 25)
  assert.equal(core.current, undefined)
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
