import { advance, begin, finish, makePlan, sequence } from '../src/engine'
import { shift } from '../src/dates'
import { fresh, schema } from '../src/model'
import { logSet } from '../src/strength'

export const day = '2026-12-30'

// Generate complete logs through real workout transitions, then vary the loads
// and repetitions across days without changing the prescribed slots.
export function sampleJournal(count: number) {
  const data = fresh(day)
  Object.assign(data.profile, { build: 'power', level: 'Intermediate', minutes: 25, dumbbells: true })
  const plan = makePlan('forge', data.profile, 0, [], day)
  const stages = sequence(plan)
  let state = begin(plan)
  for (const stage of stages) {
    state = stage.reps ? logSet(state, stages, stage.reps, 5) : advance(state, stages, stage.seconds)
  }
  const log = finish(data, state, day, 'right', '').history![0]
  data.history = Array.from({ length: count }, (_, i) => ({
    ...log,
    day: shift(day, -2 * i),
    sets: log.sets!.map((entry) => ({
      ...entry,
      ...(entry.reps && { reps: entry.reps + ((i + entry.set!) % 4) }),
      ...(entry.load && { load: 5 + (i % 3) }),
    })),
  }))
  return schema.parse(data)
}
