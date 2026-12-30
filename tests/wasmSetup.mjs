import { readFile } from 'node:fs/promises'
import { loadAnalytics } from '../src/analytics.ts'

// Re-run the original workout suites through the same default path as the browser.
const bytes = await readFile(new URL('../src/analytics.wasm', import.meta.url))
await loadAnalytics(Uint8Array.from(bytes).buffer)
