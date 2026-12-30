import { chromium } from '@playwright/test'
import { createServer } from 'vite'

// A fresh origin and a disposable browser context keep the real journal untouched.
const server = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 4197 } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: process.env.PW_BROWSER || 'chrome',
    headless: true,
    args: ['--mute-audio'],
  })
  const page = await browser.newPage()
  const origin = server.resolvedUrls.local[0]
  await page.route(origin, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  )
  await page.goto(origin)
  console.log('Chrome', browser.version(), 'median ms per call, 31 alternating rounds')
  const result = await page.evaluate(async (planning) => {
    const { sampleJournal, day } = await import('/tests/analyticsFixture.ts')
    const { instantiateAnalytics } = await import('/src/analytics.ts')
    const { records } = await import('/src/progression.ts')
    const { trainingVolume } = await import('/src/volume.ts')
    const { saveData, storageKey, clockKey } = await import('/src/model.ts')
    const { begin, planForDay } = await import('/src/engine.ts')
    const { targetsFor } = await import('/src/strength.ts')
    const bytes = await (await fetch('/src/analytics.wasm')).arrayBuffer()
    const start = performance.now()
    const run = await instantiateAnalytics(bytes)
    const initialization = performance.now() - start
    const wasm = (kind, input) => {
      try {
        return run(kind, input)
      } catch (e) {
        throw new Error(String(e))
      }
    }
    const rows = []
    for (const size of [100, 1000]) {
      const data = sampleJournal(size)
      function compare(task, a, b, iterations) {
        const samples = [[], []]
        for (let round = -8; round < 31; round++) {
          for (const index of round % 2 ? [1, 0] : [0, 1]) {
            const action = index ? b : a
            const start = performance.now()
            const runs = task === 'Timer save' && index === 1 ? 100 : iterations
            for (let i = 0; i < runs; i++) action()
            if (round >= 0) samples[index].push((performance.now() - start) / runs)
          }
        }
        const [baseline, candidate] = samples.map((list) => list.sort((x, y) => x - y)[15])
        rows.push({
          size,
          task,
          baseline: +baseline.toFixed(3),
          candidate: +candidate.toFixed(3),
          speedup: +(baseline / candidate).toFixed(2),
        })
      }
      const n = size === 100 ? 12 : 2
      if (planning) {
        const plan = data.history[0].plan
        const strength = (engine) =>
          targetsFor(plan, data.profile, data.history, day, false, data.practice, engine)
        const generate = (engine) => planForDay(data, 'forge', day, data.profile, engine)
        // These sub-millisecond operations need larger batches than full journal analytics.
        compare(
          'Adaptive plan',
          () => generate(null),
          () => generate(wasm),
          size === 100 ? 60 : 25,
        )
        compare(
          'Strength targets',
          () => strength(null),
          () => strength(wasm),
          size === 100 ? 150 : 50,
        )
        continue
      }
      compare(
        'Personal records',
        () => records(data, day, null),
        () => records(data, day, wasm),
        n,
      )
      compare(
        'All-time volume',
        () => trainingVolume(data, day, '', day, null),
        () => trainingVolume(data, day, '', day, wasm),
        n,
      )
      const active = begin(data.history[0].plan)
      if (!saveData({ ...data, active })) throw Error('Cannot initialize storage')
      let elapsed = 0
      const frame = () => ({ ...data, active: { ...active, elapsed: ++elapsed } })
      // Use a second key to exercise the old get/compare/set path independently.
      const legacy = () => {
        const json = JSON.stringify(frame())
        if (localStorage.getItem('old') !== json) localStorage.setItem('old', json)
      }
      compare(
        'Timer save',
        legacy,
        () => {
          if (!saveData(frame())) throw Error('Storage write failed')
        },
        n,
      )
      rows.at(-1).journalChars = localStorage.getItem(storageKey).length
      rows.at(-1).clockChars = localStorage.getItem(clockKey).length
    }
    return { rows, initialization, bytes: bytes.byteLength }
  }, process.argv.includes('--planning'))
  console.log(
    'WASM bytes',
    result.bytes,
    'initialization ms excluding fetch',
    result.initialization.toFixed(2),
  )
  console.table(result.rows)
} finally {
  await browser?.close()
  await server.close()
}
