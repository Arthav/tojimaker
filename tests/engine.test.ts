import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildKeys,
  moves,
  priorities,
  rotations,
  standing,
  workoutKeys,
  type Priority,
} from '../src/catalog'
import { daysBetween, shift, weekday } from '../src/dates'
import { coaching, movementGroups, substitutions } from '../src/coaching'
import { experience, levelAt, ranks, equipped, character } from '../src/experience'
import { skillTree, skillList, records, improvements, type Skill } from '../src/progression'
import {
  adaptation,
  advance,
  begin,
  finish,
  makePlan,
  timedPlan,
  mealTotals,
  minutes,
  nextAdjustment,
  program,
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
// Exercise all three rounds in the 25-minute timer and completion fixtures.
seed.profile.minutes = 25
const profile = seed.profile
// Simulate persisted pre-strength sessions for timer and representative-set compatibility.
const plan = timedPlan('ignition', profile, 0)
const state = begin(plan)

test('personal priorities lead every third scheduled session and keep rest days and other builds intact', () => {
  for (const build of buildKeys) {
    const base = { ...profile, build }
    const days = Array.from({ length: 28 }, (_, i) => shift(day, i))
    const active = days.filter((date) => base.days.includes(weekday(date)))
    assert.deepEqual(
      active.map((date) => scheduled(base, date)),
      [...rotations[build], ...rotations[build]],
    )
    for (const priority of Object.keys(priorities) as Priority[]) {
      const custom = { ...base, priority }
      const sequence = active.map((date) => scheduled(custom, date))
      const others = rotations[build].filter((id) => id !== priority)
      assert.deepEqual(
        sequence.filter((_, i) => i % 3 === 0),
        Array(4).fill(priority),
      )
      assert.deepEqual(
        sequence.filter((_, i) => i % 3 !== 0),
        [...others, ...others].slice(0, 8),
      )
      for (const date of days.filter((date) => !active.includes(date)))
        assert.equal(scheduled(custom, date), 'flow')
      for (const id of sequence) assert.equal(makePlan(id, custom, 0).exercises.length, 5)
    }
  }
})

test('legacy backups and optional personalization both validate, unrecognized choices do not', () => {
  const old = fresh(day)
  assert.deepEqual(schema.parse(old), old)
  const personalized = {
    ...old,
    profile: { ...old.profile, playerName: 'Ren', priority: 'core', returning: true },
  }
  assert.deepEqual(schema.parse(personalized), personalized)
  for (const invalid of [{ priority: 'flow' }, { playerName: 'a'.repeat(19) }, { returning: 'true' }]) {
    assert.equal(schema.safeParse({ ...old, profile: { ...old.profile, ...invalid } }).success, false)
  }
})

test('all four skill paths need confirmed practice and honor plan restrictions without changing XP', () => {
  const data = fresh(day)
  const node = (move: Skill) =>
    skillTree(data, day)
      .flatMap((b) => b.nodes)
      .find((n) => n.move === move)!
  assert.equal(skillList.length, 14)
  assert.equal(new Set(skillList).size, 14)
  assert.match(node('knee').reason!, /Wall push-up/)
  assert.match(node('hang').reason!, /fixed pull-up bar/)
  data.bar = true
  data.profile.dumbbells = true
  data.practice = []
  for (const move of skillList) {
    assert.equal(node(move).reason, undefined)
    assert.equal(node(move).done, false)
    data.practice.unshift({ move, day, unit: 'kg' })
    assert.equal(node(move).done, true)
  }
  assert.equal(node('wall').canUndo, false)
  assert.equal(node('diamond').canUndo, true)
  assert.equal(experience(data, day).xp, 0)
  assert.equal(program(data, day).done, 0)
  assert.deepEqual(schema.parse({ ...data, outfit: 'C' }), { ...data, outfit: 'C' })
  assert.equal(
    schema.safeParse({ ...data, practice: [{ move: 'wall', day, unit: 'kg', held: -2 }] }).success,
    false,
  )
  data.profile.upper = 0
  data.profile.lower = 1
  data.profile.easier = ['wall']
  assert.match(node('wall').reason!, /replaced/)
  assert.match(node('push').reason!, /push-up limit/)
  assert.match(node('pulse').reason!, /leg exercise limit/)
  data.profile.gentle = true
  data.profile.standing = true
  assert.match(node('sit').reason!, /avoids squats/)
  assert.match(node('plank').reason!, /Standing/)
  data.hold = true
  assert.ok(skillList.every((m) => node(m).reason?.includes('on hold')))
})

test('exercise levels distinguish confirmed skills from measured workouts and plan settings', () => {
  const data = fresh(day)
  data.profile.level = 'Advanced'
  const push = () => skillTree(data, day)[0]
  assert.equal(push().current, undefined)
  assert.equal(push().next?.level, 1)
  const knee = timedPlan('ignition', { ...profile, level: 'Intermediate' }, 0)
  const full = advance(begin(knee), sequence(knee), 1500)
  const log = finish(data, full, day, 'right', '', undefined, [{ move: 'knee', reps: 8, unit: 'kg' }])
    .history![0]
  data.history = [
    { ...log, complete: false },
    { ...log, rating: 'pain' },
    { ...log, day: shift(day, 1) },
    { ...log, sets: undefined },
    { ...log, sets: [{ move: 'push', reps: 12, unit: 'kg' }] },
  ]
  assert.equal(push().training, undefined)
  data.history.push(log)
  assert.equal(push().training?.level, 2)
  assert.equal(push().current, undefined)
  assert.equal(push().nodes[1].done, false)
  data.practice = [{ move: 'wall', unit: 'kg', day }]
  assert.equal(push().current?.level, 1)
  assert.equal(push().next?.move, 'knee')
  data.profile.upper = 0
  assert.match(push().next!.reason!, /limit/)
  data.practice = skillList.map((move) => ({ move, day, unit: 'kg' }))
  data.practice.unshift({ move: 'wall', unit: 'kg', day, reps: 6 })
  for (const branch of skillTree(data, day)) {
    assert.equal(branch.current?.level, branch.nodes.length)
    assert.equal(branch.next, undefined)
  }
})

test('records compare measured matching sets, preserve same-day order and ignore false completions', () => {
  const history = [8, 9, 9, 11].map(
    (reps) =>
      finish(seed, advance(state, sequence(plan), 1500), day, 'right', '', undefined, [
        { move: 'wall', unit: 'kg', reps },
        { move: 'curl', unit: 'lb', reps: 20, load: 5 },
      ]).history![0],
  )
  const [log] = history
  const fake = { ...log, sets: [{ move: 'wall' as const, unit: 'kg' as const, reps: 99 }] }
  const invalid = [
    { ...fake, complete: false },
    { ...fake, workSeconds: 0 },
    { ...fake, rating: 'pain' as const },
    { ...fake, day: shift(day, 1) },
  ]
  const longer = { ...fake, plan: { ...plan, work: 30 }, workSeconds: 450 }
  const list = records({ history: [...invalid, longer, ...history.slice().reverse()] }, day)
  assert.equal(list.length, 2)
  const same = list.find((s) => s.context === '25s interval')!
  assert.equal(same.best.value, 11)
  assert.equal(same.points.length, 4)
  assert.deepEqual(
    same.points.map((p) => p.previous),
    [undefined, 8, undefined, 9],
  )
  assert.equal(improvements(list, history[3])[0].point.previous, 9)
  assert.equal(improvements(list, longer).length, 0)
  assert.equal(improvements(list, history[2]).length, 0)
})

test('bodyweight, measured holds, dumbbell units, weight records and practice remain comparable', () => {
  const practice: NonNullable<Data['practice']> = [
    { day, move: 'brace', unit: 'kg', held: 30 },
    { day, move: 'brace', unit: 'kg', held: 16 },
    { day, move: 'brace', unit: 'kg', reps: 100 },
    { day, move: 'goblet', unit: 'kg', reps: 90 },
    { day, move: 'goblet', unit: 'kg', load: 9, reps: 12 },
    { day, move: 'goblet', unit: 'lb', load: 11, reps: 12 },
    { day, move: 'goblet', unit: 'kg', load: 5, reps: 8 },
    { day, move: 'goblet', unit: 'lb', load: 5, reps: 13 },
    { day, move: 'wall', unit: 'lb', reps: 8 },
  ]
  const log = finish(seed, advance(state, sequence(plan), 1500), day, 'right', '', undefined, [
    { move: 'wall', unit: 'kg', reps: 4 },
  ]).history![0]
  const list = records({ history: [log], practice }, day)
  assert.equal(list.filter((s) => s.move === 'wall').length, 2)
  assert.equal(improvements(list, log).length, 0)
  assert.equal(improvements(list, practice[0])[0].point.previous, 16)
  assert.equal(improvements(list, practice[4])[0].series.metric, 'load')
  assert.equal(improvements(list, practice[5])[0].point.previous, 8)
  assert.equal(improvements(list, practice[7]).length, 0)
  assert.ok(list.every((s) => s.best.value <= 30))
})

test('a rank fallback never equips locked portraits even with a pinned outfit in an older backup', () => {
  assert.equal(equipped(ranks[3], 'D'), ranks[1])
  assert.equal(equipped(ranks[1], 'S'), ranks[1])
  assert.equal(equipped(ranks[5], undefined), ranks[5])
  for (const build of buildKeys)
    for (const style of [0, 1]) {
      assert.equal(new Set(ranks.map((r) => character(build, style, r.letter))).size, 6)
    }
})

test('level thresholds carry excess XP forward and rank S continues leveling', () => {
  assert.deepEqual(
    [0, 99, 100, 224, 225, 375].map((n) => levelAt(n).level),
    [1, 1, 2, 2, 3, 4],
  )
  assert.equal(levelAt(120).into, 20)
  assert.equal(levelAt(120).needed, 125)
  for (const rank of ranks) {
    const previous = rank.at - 1
    const xp = previous * 100 + ((previous * (previous - 1)) / 2) * 25
    assert.equal(levelAt(xp).rank.letter, rank.letter)
    if (xp > 0) assert.notEqual(levelAt(xp - 1).rank.letter, rank.letter)
  }
  assert.equal(levelAt(30000).rank.letter, 'S')
  assert.ok(levelAt(30000).level > ranks.at(-1)!.at)
})

test('existing complete sessions earn once per date, with no XP for skipping, pain or future dates', () => {
  const full = advance(state, sequence(plan), 1500)
  const log = finish(seed, full, day, 'right', '').history![0]
  const older = { ...log, day: shift(day, -5), workSeconds: undefined }
  const history = [
    { ...log },
    log,
    older,
    { ...log, day: shift(day, -2), lighter: true },
    { ...log, day: shift(day, -3), complete: false },
    { ...log, day: shift(day, -4), rating: 'pain' as const },
    { ...log, day: shift(day, -6), workSeconds: 0 },
    { ...log, day: shift(day, -7), seconds: 0 },
    { ...log, day: shift(day, 1) },
  ]
  const data = { ...seed, history }
  const result = experience(data, day)
  assert.equal(result.days, 3)
  assert.equal(result.xp, 350)
  assert.equal(result.earned.get(history[0]) ?? 0, 0)
  assert.equal(result.earned.get(log), 150)
  assert.equal(result.earned.get(older), 100)
  assert.equal(experience(schema.parse(data), day).xp, 350)
})

test('walking earns a capped reward and editing a date cannot farm XP', () => {
  const walks = { [day]: 1, [shift(day, -1)]: 0, [shift(day, 1)]: 12 }
  assert.equal(experience({ ...seed, walks }, day).xp, 20)
  assert.equal(experience({ ...seed, walks: { ...walks, [day]: 60 } }, day).xp, 20)
  assert.equal(experience({ ...seed, walks: { ...walks, [day]: 0 } }, day).xp, 0)
  const diary: Data = {
    ...seed,
    weights: { [day]: 75 },
    water: { [day]: 2000 },
    restDays: { [day]: true },
  }
  assert.equal(experience(diary, day).xp, 0)
})

test('all 48 demos have cues, unique library entries and alternatives respecting limits', () => {
  const listed = Object.values(movementGroups).flat()
  assert.equal(listed.length, 48)
  assert.deepEqual(listed.slice().sort(), Object.keys(moves).sort())
  const restricted = { ...profile, standing: true, gentle: true, upper: 0 as const, lower: 0 as const }
  for (const m of listed) {
    assert.ok(coaching[m][0] && coaching[m][1])
    const options = substitutions(m, restricted, plan.exercises)
    assert.ok(options.length > 0)
    for (const option of options) {
      assert.ok(!standing[option] && !['goblet', 'pulse', 'squat', 'sit', 'split'].includes(option))
      assert.ok(option !== m && !plan.exercises.includes(option))
    }
  }
})

test('full work has a separate clock and lighter or swapped sessions never raise the pace', () => {
  const full = advance(state, sequence(plan), 1500)
  assert.equal(full.workSeconds, 375)
  assert.equal(nextAdjustment(0, 'easy', { ...full, swaps: ['sit'] }), 0)
  assert.equal(nextAdjustment(0, 'easy', { ...full, lighter: true }), 0)
  const data = {
    ...seed,
    ...finish(seed, full, day, 'hard', 'note', 'sit', [{ move: 'sit', reps: 8, unit: 'kg' }]),
  }
  const parsed = schema.parse(data)
  assert.deepEqual(parsed.profile.easier, ['sit'])
  assert.ok(!makePlan('ignition', parsed.profile, 0).exercises.includes('sit'))
  assert.equal(parsed.history[0].sets?.[0].reps, 8)
})

test('delayed feedback keeps the session date through backup and awards each date only once', () => {
  const ended = { ...advance(state, sequence(plan), 1500), finishedOn: day }
  const restored = schema.parse({ ...seed, active: ended })
  const tuesday = shift(day, 2)
  const saved = { ...restored, ...finish(restored, restored.active!, tuesday, 'right', '') }
  assert.equal(saved.history[0].day, day)
  assert.equal(weeklyStreak(saved.history, tuesday), 1)
  assert.equal(experience(saved, tuesday).completed, false)
  const second = { ...saved, ...finish(saved, ended, tuesday, 'right', '') }
  assert.equal(experience(second, tuesday).xp, 100)
  const partial = { ...ended, endedEarly: true }
  assert.equal(finish(seed, partial, tuesday, 'hard', '').history![0].day, day)
})

test('legacy sessions survive a reload and false zero-minute completions keep their notes only', () => {
  const old = advance(state, sequence(plan), 365)
  delete old.workSeconds
  const stored = schema.parse({
    ...seed,
    active: old,
    adjustment: 1,
    history: [{ day, plan, seconds: 0, rating: 'easy', note: 'preview', complete: true, adjustment: 1 }],
  })
  assert.equal(stored.adjustment, 0)
  assert.equal(stored.history[0].complete, false)
  assert.equal(stored.history[0].note, 'preview')
  assert.equal(advance(stored.active!, sequence(plan), 10).workSeconds, 15)
})

test('program weeks require distinct training days and comfortable blocks to progress', () => {
  const full = advance(state, sequence(plan), 1500)
  for (const weeks of [4, 8, 12] as const) {
    let data: Data = { ...seed, profile: { ...profile, weeks, started: day } }
    for (const d of [0, 0]) data = { ...data, ...finish(data, full, shift(day, d), 'right', '') }
    assert.equal(program(data, shift(day, 90)).done, 1)
    assert.equal(program(data, shift(day, 90)).week, 1)
    const flow = makePlan('flow', profile, 0)
    data = {
      ...data,
      ...finish(data, advance(begin(flow), sequence(flow), 900), shift(day, 1), 'easy', ''),
    }
    assert.equal(program(data, shift(day, 1)).done, 1)
    const total = weeks * profile.days.length
    for (let i = 1; i < total; i++) {
      const d = shift(day, i * 2)
      data = { ...data, ...finish(data, full, d, 'right', '') }
      assert.equal(data.adjustment, i + 1 < total / 4 ? 0 : i + 1 < total / 2 ? 1 : 2)
      assert.equal(program(data, d).finished, i + 1 === total)
    }
    assert.equal(program(data, shift(day, 90)).week, weeks)
  }
})

test('a lighter day at a phase boundary cannot increase the next interval', () => {
  const full = advance(state, sequence(plan), 1500)
  let data: Data = { ...seed, profile: { ...profile, started: day } }
  for (let i = 0; i < 3; i++)
    data = { ...data, ...finish(data, { ...full, lighter: i === 0 }, shift(day, i), 'right', '') }
  assert.equal(data.adjustment, 0)
})

test('tapping through a paused workout earns no credit, streak or harder intervals', () => {
  const stages = sequence(plan)
  let empty = begin(plan)
  for (const _stage of stages) empty = advance(empty, stages, 0, true)
  const result = finish(seed, empty, day, 'easy', '')
  assert.equal(empty.elapsed, 0)
  assert.equal(result.history![0].complete, false)
  assert.equal(weeklyStreak(result.history!, day), 0)
  assert.equal(result.adjustment, 0)
})

test('running only the warm-up and rests does not complete the workout', () => {
  const stages = sequence(plan)
  let partial = begin(plan)
  for (const [i, stage] of stages.entries()) {
    const skip = i >= 3 && stage.move !== 'rest' && stage.move !== 'cool'
    partial = advance(partial, stages, skip ? 0 : stage.seconds, skip)
  }
  assert.equal(finish(seed, partial, day, 'easy', '').history![0].complete, false)
  assert.equal(nextAdjustment(0, 'easy', partial), 0)
})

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
test('every timed circuit fits its time budget at every level and feedback setting', () => {
  for (const id of workoutKeys)
    for (const level of levels)
      for (const length of lengths)
        for (const adjustment of [-2, -1, 0, 1, 2]) {
          const next = timedPlan(id, { ...profile, level, minutes: length }, adjustment)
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
  const state = advance(begin(plan), sequence(plan), minutes(plan) * 60)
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
  const state = advance(begin(plan), sequence(plan), minutes(plan) * 60)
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
