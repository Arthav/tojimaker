import { moves, type Move } from './catalog'
import { isHold, perSide, weighted } from './model'

type Exports = {
  memory: WebAssembly.Memory
  reserve(size: number): number
  calculate(kind: number): number
  output_len(): number
}

// Each call owns its result view until the next batch. Rust can grow memory
// during either call, so construct both views after getting their pointers.
type Batch = number[] | { length: number; write: (view: Float64Array) => void }
const operation = { records: 0, volume: 1, selection: 2, layout: 3, strength: 4 } as const
export type Analytics = (kind: keyof typeof operation, input: Batch) => Float64Array
export async function instantiateAnalytics(bytes: ArrayBuffer): Promise<Analytics> {
  const { instance } = await WebAssembly.instantiate(bytes)
  const wasm = instance.exports as unknown as Exports
  return (kind, input) => {
    const start = wasm.reserve(input.length)
    const view = new Float64Array(wasm.memory.buffer, start, input.length)
    if (Array.isArray(input)) view.set(input)
    else input.write(view)
    const output = wasm.calculate(operation[kind])
    return new Float64Array(wasm.memory.buffer, output, wasm.output_len())
  }
}

// Movement IDs only live for this call. Never persist them in the journal.
export const movement = Object.fromEntries(
  (Object.keys(moves) as Move[]).map((move, id) => [
    move,
    {
      id,
      recordFlags: Number(isHold(move)) | (weighted(move) ? 2 : 0),
      volumeFlags: Number(perSide(move)) | (weighted(move) && move !== 'goblet' ? 8 : 0),
    },
  ]),
)

export let analytics: Analytics | null = null

// Fall back to the original planner on an allocation failure or WASM trap.
export function tryBatch(engine: Analytics, kind: keyof typeof operation, input: number[]) {
  try {
    return engine(kind, input)
  } catch (error) {
    if (!(error instanceof WebAssembly.RuntimeError || error instanceof RangeError)) throw error
  }
}
export async function loadAnalytics(bytes?: ArrayBuffer) {
  if (bytes) {
    analytics = await instantiateAnalytics(bytes)
    return
  }
  try {
    const response = await fetch(new URL('./analytics.wasm', import.meta.url))
    if (response.ok) analytics = await instantiateAnalytics(await response.arrayBuffer())
  } catch {
    // Offline upgrades and browsers without WebAssembly can use TypeScript.
  }
}
