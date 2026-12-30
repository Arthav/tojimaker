import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { instantiateAnalytics, type Analytics } from '../src/analytics'
import { advance, begin, finish, planForDay, sequence, timedPlan } from '../src/engine'
import { shift } from '../src/dates'
import { fresh, type Data } from '../src/model'
import { records } from '../src/progression'
import { trainingVolume } from '../src/volume'
import { day, sampleJournal } from './analyticsFixture'

const bytes = await readFile(new URL('../src/analytics.wasm', import.meta.url))
const wasm = await instantiateAnalytics(Uint8Array.from(bytes).buffer)

function compare(data: Data) {
  // Surface traps directly so an automatic fallback cannot pass a parity test.
  const checked: Analytics = (kind, input) => {
    try {
      return wasm(kind, input)
    } catch (cause) {
      throw new Error(kind, { cause })
    }
  }
  const expected = records(data, day, null)
  const actual = records(data, day, checked)
  assert.deepEqual(actual, expected)
  actual.forEach((s, i) => {
    assert.equal(s.best.source, expected[i].best.source)
    assert.ok(s.points.includes(s.best))
    s.points.forEach((p, j) => assert.equal(p.source, expected[i].points[j].source))
  })
  for (const from of ['', day, shift(day, -30)]) {
    assert.deepEqual(
      trainingVolume(data, day, from, day, checked),
      trainingVolume(data, day, from, day, null),
    )
  }
}

test('WASM preserves series, best sets, prior records, source identity and every visit across memory growth', () => {
  for (const size of [0, 1, 32, 1000, 3]) {
    const data = sampleJournal(size)
    assert.equal(trainingVolume(data, day, '', day, null).totals.workouts, size)
    compare(data)
  }
})

test('a runtime trap falls back to complete TypeScript results', () => {
  const data = sampleJournal(20)
  const trapped: Analytics = () => {
    throw new WebAssembly.RuntimeError('unavailable')
  }
  assert.deepEqual(records(data, day, trapped), records(data, day, null))
  assert.deepEqual(trainingVolume(data, day, '', day, trapped), trainingVolume(data, day, '', day, null))
})

test('WASM matches mixed units, same-day efforts, intervals, assessments, legacy and incomplete sessions', () => {
  const data = fresh(day)
  data.walks = { [day]: 15, [shift(day, 1)]: 40 }
  data.practice = [
    { day, move: 'row', load: 11, reps: 7, unit: 'lb' },
    { day, move: 'row', load: 5, reps: 6, unit: 'kg' },
    { day, move: 'row', load: 11.1, reps: 7, unit: 'lb' },
    { day, move: 'split', reps: 5, unit: 'kg' },
    { day, move: 'plank', held: 30, unit: 'kg', challenge: true },
    {
      day,
      move: 'goblet',
      reps: 3,
      unit: 'kg',
      load: 4,
      assessment: { workouts: 0, comfortable: true },
    },
    { day: shift(day, 1), move: 'wall', reps: 4, unit: 'kg' },
  ]
  for (const plan of [timedPlan('rush', data.profile, 0), planForDay(data, 'rush', day)]) {
    const complete = advance(begin(plan), sequence(plan), 3600)
    const log = finish(data, complete, day, 'right', '').history![0]
    log.sets = [
      { move: 'wall', reps: 4, unit: 'kg' },
      { move: 'wall', reps: 8, unit: 'kg' },
    ]
    data.history.push(log, { ...log, complete: false, swapped: true }, { ...log, rating: 'pain' })
  }
  compare(data)
})
