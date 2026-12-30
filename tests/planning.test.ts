import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { instantiateAnalytics, type Analytics } from '../src/analytics'
import { workoutKeys, type Workout } from '../src/catalog'
import { advance, begin, finish, lighterPlan, planForDay, sequence } from '../src/engine'
import { fresh, lengths, levels, type Data, type Practice } from '../src/model'
import { extendSet, lastSet, targetFor } from '../src/strength'
import { skillList, trialAmount } from '../src/progression'
import { assessmentPatch } from '../src/assessment'
import { shift } from '../src/dates'
import { sampleJournal, day } from './analyticsFixture'

const bytes = await readFile(new URL('../src/analytics.wasm', import.meta.url))
const wasm = await instantiateAnalytics(Uint8Array.from(bytes).buffer)
// Convert traps to ordinary exceptions so the fallback cannot mask a broken port.
const checked: Analytics = (kind, input) => {
  try {
    return wasm(kind, input)
  } catch (cause) {
    throw new Error(kind, { cause })
  }
}

function compare(data: Data, id: Workout, date = day) {
  const calls: string[] = []
  const actual = planForDay(data, id, date, data.profile, (kind, input) => {
    calls.push(kind)
    return checked(kind, input)
  })
  const expected = planForDay(data, id, date, data.profile, null)
  assert.deepEqual(
    calls,
    expected.targets ? ['selection', 'layout', 'strength'] : ['selection', 'layout'],
  )
  assert.deepEqual(actual, expected)
  const args = [data.profile, data.adjustment, data.history, date, data] as const
  assert.deepEqual(lighterPlan(actual, ...args, checked), lighterPlan(expected, ...args, null))
  return actual
}

test('Rust reproduces full and lighter plans across every template, level, duration and adjustment', () => {
  for (const level of levels)
    for (const minutes of lengths)
      for (const adjustment of [-2, -1, 0, 1, 2]) {
        for (const flags of [0, 1, 2, 3, 4, 5, 6, 7]) {
          const data = fresh(day)
          Object.assign(data.profile, {
            level,
            minutes,
            dumbbells: !!(flags & 1),
            standing: !!(flags & 2),
            gentle: !!(flags & 4),
            upper: flags % 3,
            lower: (flags + 1) % 3,
            easier: flags === 5 ? ['sit', 'slide', 'wall'] : undefined,
          })
          data.adjustment = adjustment
          for (const id of workoutKeys) compare(data, id)
        }
      }
})

test('retakes, effort limits and starting capacities match for each skill and unit', () => {
  const data = sampleJournal(3)
  for (const move of skillList)
    for (const unit of ['lb', 'kg'] as const) {
      for (const effort of ['comfortable', 'limit', 'more'] as const)
        for (const multiple of [1, 2, 4, 10]) {
          const baseline: Practice = {
            move,
            unit: 'kg',
            day,
            promotion: { effort, capacity: trialAmount(move) * multiple, workouts: 3 },
            ...(move === 'goblet' && { load: 5 }),
          }
          for (const lighter of [false, true]) {
            const args = [
              move,
              3,
              { ...data.profile, unit },
              data.history,
              day,
              lighter,
              baseline,
            ] as const
            assert.deepEqual(targetFor(...args, checked), targetFor(...args, null))
          }
        }
    }
  Object.assign(
    data,
    assessmentPatch(data, day, {
      wall: 2,
      sit: 4,
      brace: 2,
      hang: 1,
      load: 5,
      capacity: { goblet: 18, knee: 12 },
    }),
  )
  for (const id of workoutKeys) compare(data, id)
})

test('two-day comparisons respect out-of-order logs, partial sets, scoped effort, pain and load ceilings', () => {
  const data = sampleJournal(3)
  const [last, before, older] = data.history
  const move = last.plan.exercises[0]
  const future = { ...older, day: shift(day, 1) }
  for (const log of [last, before]) {
    log.plan.targets![0].reps = 12
    for (const set of log.sets!.filter((s) => s.move === move))
      Object.assign(set, { load: 10, reps: 12 })
  }
  data.history = [future, older, last, { ...last, complete: false, sets: [] }, before]
  assert.equal(lastSet(move, 1, data.history, day), last.sets![0])
  assert.equal(compare(data, 'forge').targets![0].reason, 'load')
  for (const offset of [0, 27, 28, 29])
    for (const rating of ['pain', 'easy', 'hard', 'right'] as const) {
      for (const patch of [
        {},
        { swapped: true },
        { lighter: true },
        { difficult: move },
        { hardMoves: [move] },
        { complete: false, sets: [] },
        { complete: false, sets: last.sets!.slice(0, 1) },
      ]) {
        data.history = [older, { ...last, rating, ...patch }, before]
        compare(data, 'forge', shift(day, offset))
      }
    }
  data.history = [last, before]
  for (const log of data.history)
    for (const set of log.sets!.filter((s) => s.move === move)) set.reps = 11
  assert.equal(compare(data, 'forge').targets![0].reason, 'ease')
})

test('cardio transfers sustained extensions only and falls back on a WASM trap', () => {
  const data = fresh(day)
  data.profile.minutes = 20
  const plan = compare(data, 'rush')
  const stages = sequence(plan)
  let state = begin(plan)
  for (const stage of stages) {
    if (stage.slot === 0 || state.index === 5) state = extendSet(state, stages)
    state = advance(state, stages, state.left)
  }
  Object.assign(data, finish(data, state, day, 'right', ''))
  assert.deepEqual(compare(data, 'rush').durations, [30, 25, 25, 25, 25])
  assert.equal(compare(data, 'rush', shift(day, 29)).durations, undefined)
  const trap: Analytics = () => {
    throw new WebAssembly.RuntimeError('unavailable')
  }
  for (const id of workoutKeys)
    assert.deepEqual(
      planForDay(data, id, day, data.profile, trap),
      planForDay(data, id, day, data.profile, null),
    )
})
