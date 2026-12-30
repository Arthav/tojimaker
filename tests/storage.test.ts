import assert from 'node:assert/strict'
import test from 'node:test'
import { begin, advance, sequence, planForDay } from '../src/engine'
import { clockKey, fresh, readData, saveData, storageKey } from '../src/model'
import { localDay } from '../src/dates'

test('timer ticks save only the session and reload with current intervals', () => {
  const memory = new Map<string, string>()
  const writes: string[] = []
  let refuseClock = false
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem(key: string, value: string) {
        if (key === clockKey && refuseClock) throw new DOMException('Full', 'QuotaExceededError')
        memory.set(key, value)
        writes.push(key)
      },
      removeItem(key: string) {
        memory.delete(key)
      },
    },
  })
  const data = fresh()
  const plan = planForDay(data, 'rush', localDay())
  const stages = sequence(plan)
  const active = advance(begin(plan), stages, 363)
  const initial = { ...data, active }
  assert.ok(saveData(initial))
  const next = { ...data, active: advance(active, stages, 1) }
  assert.ok(saveData(next))
  assert.equal(writes.filter((k) => k === storageKey).length, 1)
  assert.ok(next.active.intervals?.length)
  assert.equal(writes[1], clockKey)
  assert.deepEqual(readData(true).data, next)
  assert.deepEqual(readData().data, JSON.parse(JSON.stringify(next)))
  // Another tab can deliver two storage events before React flushes the first
  // effect. Neither incoming snapshot may be echoed back to storage.
  const incoming = readData(true).data
  const newer = JSON.parse(memory.get(clockKey)!)
  newer.elapsed++
  newer.left--
  memory.set(clockKey, JSON.stringify(newer))
  const latest = readData(true).data
  const count = writes.length
  assert.ok(saveData(incoming))
  assert.ok(saveData(latest))
  assert.equal(writes.length, count)
  assert.equal(readData().data.active?.elapsed, newer.elapsed)
  const stale = JSON.stringify({ ...newer, elapsed: newer.elapsed + 7 })
  memory.set(clockKey, 'invalid')
  assert.equal(readData().data.active?.elapsed, active.elapsed)
  const changed = { ...next, active: advance(next.active, stages, 1), water: { [localDay()]: 250 } }
  assert.ok(saveData(changed))
  memory.set(clockKey, stale)
  const updated = readData().data
  assert.equal(updated.water[localDay()], 250)
  assert.equal(updated.active?.elapsed, changed.active.elapsed)
  refuseClock = true
  const later = advance(updated.active!, stages, 1)
  assert.ok(saveData({ ...updated, active: later }))
  assert.equal(memory.has(clockKey), false)
  assert.equal(readData().data.active?.elapsed, later.elapsed)
  assert.ok(saveData(data))
  assert.equal(memory.size, 1)
  assert.equal(readData().data.active, null)
})
