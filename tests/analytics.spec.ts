import { expect, test } from '@playwright/test'
import { fresh, storageKey } from '../src/model'
import { localDay } from '../src/dates'
import { readFile } from 'node:fs/promises'

test('offline WASM and the TypeScript fallback show the same records and volume', async ({
  page,
  context,
}) => {
  const data = fresh()
  data.profile.configured = true
  data.practice = [{ move: 'wall', reps: 17, unit: 'kg', day: localDay() }]
  const config = JSON.parse(await readFile('vercel.json', 'utf8'))
  const policy = config.headers[0].headers.find(
    (h: { key: string }) => h.key === 'Content-Security-Policy',
  ).value
  await page.route('**/', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': policy },
    })
  })
  await page.addInitScript(
    ([key, json]) => {
      localStorage.setItem(key, json)
      const instantiate = WebAssembly.instantiate
      // Observe actual module calls, including on the network-disconnected reload.
      const calls: number[] = []
      Reflect.set(window, 'analyticsCalls', calls)
      Object.defineProperty(WebAssembly, 'instantiate', {
        value: async (bytes: ArrayBuffer) => {
          const result = await instantiate(bytes)
          const exports = result.instance.exports
          const calculate = exports.calculate as CallableFunction
          Reflect.set(window, 'analyticsReady', true)
          return {
            instance: {
              exports: {
                ...exports,
                calculate(kind: number) {
                  calls.push(kind)
                  return calculate(kind)
                },
              },
            },
          }
        },
      })
    },
    [storageKey, JSON.stringify(data)],
  )
  await page.goto('/')
  await page.waitForFunction(() => Reflect.get(window, 'analyticsReady'))
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.unroute('**/')
  await context.setOffline(true)
  await page.reload()
  await page.waitForFunction(() => Reflect.get(window, 'analyticsReady'))
  await page.getByRole('link', { name: 'Workouts', exact: true }).click()
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, 'analyticsCalls')))
    .toEqual(expect.arrayContaining([2, 3, 4]))
  await page.getByRole('link', { name: 'Progress', exact: true }).click()
  await expect(page.locator('.record-list')).toContainText('17 reps')
  await expect(page.locator('.volume-grid').first()).toContainText('17')
  const calls = await page.evaluate(() => Reflect.get(window, 'analyticsCalls'))
  expect(calls).toEqual(expect.arrayContaining([0, 1]))
  await page.addInitScript(() => Object.defineProperty(window, 'WebAssembly', { value: undefined }))
  await page.reload()
  await expect(page.locator('.record-list')).toContainText('17 reps')
  await expect(page.locator('.volume-grid').first()).toContainText('17')
})
