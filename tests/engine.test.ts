import test from 'node:test'
import assert from 'node:assert/strict'
import { buildKeys, moves, rotations, standing, workoutKeys } from '../src/catalog'
import { daysBetween, shift, weekday } from '../src/dates'
import {
  adaptation,
  advance,
  begin,
  finish,
  makePlan,
  mealTotals,
  minutes,
  nextAdjustment,
  scheduled,
  sequence,
  weeklyStreak,
  weightWindows,
} from '../src/engine'
import {
  equipment,
  formatWeight,
  fresh,
  kg,
  latestWeight,
  lengths,
  levels,
  schema,
  type Data,
} from '../src/model'

const day = '2026-12-27'
const seed = fresh(day)
const profile = seed.profile
const plan = makePlan('ignition', profile, 0)
const state = begin(plan)

test('all three builds use different rotations, rest dates and rolling local weeks', () => {
  for (const build of buildKeys) {
    const p = { ...profile, build }
    const days = Array.from({ length: 14 }, (_, i) => scheduled(p, shift(day, i)))
    assert.deepEqual(
      days.filter((w) => w !== 'flow'),
      rotations[build],
    )
    assert.equal(days[1], 'flow')
    assert.equal(scheduled({ ...p, days: [weekday(shift(day, 1))] }, day), 'flow')
    assert.equal(scheduled({ ...p, days: [weekday(shift(day, 1))] }, shift(day, 1)), rotations[build][0])
  }
  assert.equal(daysBetween('2024-02-28', '2024-03-01'), 2)
  assert.equal(shift(day, 5), '2027-01-01')
  assert.equal(weekday('2026-12-28'), 0)
})
test('every workout fits its time budget at every level and feedback setting', () => {
  for (const id of workoutKeys)
    for (const level of levels)
      for (const length of lengths)
        for (const adjustment of [-2, -1, 0, 1, 2]) {
          const next = makePlan(id, { ...profile, level, minutes: length }, adjustment)
          const stages = sequence(next)
          assert.equal(minutes(next), id === 'flow' ? 15 : length)
          assert.equal(
            stages.reduce((total, s) => total + s.seconds, 0),
            minutes(next) * 60,
          )
          assert.equal(stages[0].move, 'march')
          assert.equal(stages.at(-1)?.move, 'cool')
          assert.ok(stages.every((s) => s.seconds > 0 && (s.move === 'rest' || moves[s.move])))
          assert.ok(next.work >= 15 && next.work <= 45)
        }
})
test('standing-only and no squats or lunges apply to all exercise variations', () => {
  for (const id of workoutKeys)
    for (const level of levels)
      for (const dumbbells of [false, true]) {
        const p = { ...profile, level, dumbbells, standing: true, gentle: true }
        const { exercises } = makePlan(id, p, 0)
        for (const move of exercises) {
          assert.equal(standing[move], undefined)
          assert.ok(!['squat', 'sit', 'pulse', 'split', 'goblet'].includes(move))
          if (!dumbbells) assert.ok(!['row', 'curl', 'press', 'deadlift'].includes(move))
        }
      }
  assert.ok(makePlan('ignition', { ...profile, dumbbells: true }, 0).exercises.includes('row'))
})
test('a circuit always contains five distinct main exercises', () => {
  const issues = []
  for (const id of workoutKeys)
    for (const level of levels)
      for (const dumbbells of [false, true])
        for (const gentle of [false, true])
          for (const standingOnly of [false, true]) {
            const { exercises } = makePlan(
              id,
              { ...profile, level, dumbbells, gentle, standing: standingOnly },
              0,
            )
            if (new Set(exercises).size !== 5) issues.push([id, level, exercises])
          }
  assert.deepEqual(issues.slice(0, 2), [])
})
test('setup includes supports required by substitute movements', () => {
  assert.match(equipment(['kick']), /stable support/)
  assert.match(equipment(['slide']), /wall/)
})
test('upper and lower body limits independently cap the exercise variant, even with weights', () => {
  const p = { ...profile, level: 'Advanced' as const, dumbbells: true }
  assert.deepEqual(makePlan('ignition', { ...p, upper: 0 }, 0).exercises.slice(0, 2), ['goblet', 'wall'])
  assert.deepEqual(makePlan('ignition', { ...p, lower: 0 }, 0).exercises.slice(0, 2), ['sit', 'press'])
  assert.deepEqual(makePlan('ignition', { ...p, lower: 1, upper: 1 }, 0).exercises.slice(0, 2), [
    'squat',
    'knee',
  ])
  assert.deepEqual(makePlan('ignition', { ...p, upper: 1, standing: true }, 0).exercises[1], 'wall')
})
test('timer carries elapsed seconds over boundaries and separates manual completion from time', () => {
  const stages = sequence(plan)
  const after = advance(state, stages, 361)
  assert.equal(after.index, 3)
  assert.equal(after.left, 24)
  assert.equal(after.elapsed, 361)
  const manual = advance(after, stages, 0, true)
  assert.equal(manual.elapsed, 361)
  assert.equal(manual.index, 4)
  assert.equal(manual.left, 35)
  const complete = advance(state, stages, 9999)
  assert.equal(complete.feedback, true)
  assert.equal(complete.elapsed, 25 * 60)
  assert.equal(advance(complete, stages, 10), complete)
  assert.equal(state.index, 0)
})
test('feedback scales intervals within bounds, partial sessions and recovery cannot increase intensity', () => {
  assert.equal(nextAdjustment(0, 'easy', state), 1)
  assert.equal(nextAdjustment(2, 'easy', state), 2)
  assert.equal(nextAdjustment(-2, 'hard', state), -2)
  assert.equal(nextAdjustment(0, 'hard', state), -1)
  assert.equal(nextAdjustment(0, 'right', state), 0)
  assert.equal(nextAdjustment(0, 'easy', { ...state, endedEarly: true }), 0)
  assert.equal(nextAdjustment(0, 'easy', begin(makePlan('flow', profile, 0))), 0)
  const patch = finish(seed, state, day, 'hard', 'note')
  assert.equal(patch.history?.[0].note, 'note')
  assert.equal(patch.active, null)
  assert.match(adaptation(profile, patch.adjustment!, 'hard'), /20s work/)
  assert.equal(makePlan('rush', profile, patch.adjustment!).work, 20)
})
test('pain pauses the next session, reduces load and gives no completion credit', () => {
  const patch = finish(seed, state, day, 'pain', '')
  assert.equal(patch.hold, true)
  assert.equal(patch.adjustment, -2)
  assert.equal(patch.history![0].complete, false)
  assert.equal(weeklyStreak(patch.history!, day), 0)
})
test('streak tolerates rest days and counts each active week once', () => {
  let data: Data = seed
  for (const d of [day, day, shift(day, -7), shift(day, -14)])
    data = { ...data, ...finish(data, state, d, 'right', '') }
  assert.equal(weeklyStreak(data.history, day), 3)
  assert.equal(weeklyStreak(data.history, shift(day, 1)), 3)
  assert.equal(weeklyStreak(data.history, shift(day, 8)), 0)
})
test('weight units and dated meal totals round trip across days', () => {
  assert.equal(formatWeight(kg(163.5, 'lb'), 'lb'), 163.5)
  const kgRecord = { [day]: 80, [shift(day, -1)]: 81 }
  assert.equal(latestWeight(kgRecord, day)?.value, 80)
  const m = { id: '1', day, name: 'Soup', type: 'Lunch' as const, kcal: 100, protein: 4.4 }
  assert.deepEqual(mealTotals([m, { ...m, id: '2', day: shift(day, -1) }], day), {
    kcal: 100,
    protein: 4.4,
  })
})
test('weekly averages ignore missing days, old records and future entries', () => {
  const weights = {
    [day]: 78,
    [shift(day, -6)]: 80,
    [shift(day, -7)]: 82,
    [shift(day, -14)]: 86,
    [shift(day, 1)]: 90,
  }
  assert.deepEqual(weightWindows(weights, day), [
    { average: 79, days: 2 },
    { average: 82, days: 1 },
  ])
  assert.equal(weightWindows({}, day)[0].average, null)
})
test('backups validate saved workouts, date keys, current settings and in-progress sessions', () => {
  const data = { ...seed, active: state, weights: { [day]: 82.5 } }
  assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(data))), data)
  for (const bad of [
    { version: 0 },
    { water: { bad: 10 } },
    { saved: ['missing'] },
    { active: { ...state, index: 120 } },
    { profile: { ...profile, days: [1, 1] } },
  ]) {
    assert.equal(schema.safeParse({ ...data, ...bad }).success, false)
  }
})
