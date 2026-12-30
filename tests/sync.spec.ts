import { continueThrough, toSessionLength } from './setup'
import { test, expect } from '@playwright/test'
import { clockKey, fresh, storageKey } from '../src/model'
import { advance, begin, finish, timedPlan, sequence } from '../src/engine'
import { localDay } from '../src/dates'
import { readFile } from 'node:fs/promises'

test('timer checkpoint syncs, exports and resumes without touching the journal', async ({
  page,
  context,
}) => {
  const data = fresh()
  data.profile.configured = true
  const plan = timedPlan('rush', data.profile, 0)
  data.active = advance(begin(plan), sequence(plan), 363)
  const initial = JSON.stringify(data)
  await page.addInitScript(
    ([key, raw]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, raw)
    },
    [storageKey, initial],
  )
  await page.clock.install()
  await page.goto('/')
  const other = await context.newPage()
  await other.goto('/')
  for (const tab of [page, other]) await tab.getByRole('button', { name: 'Resume workout' }).click()
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  await page.clock.runFor(3200)
  await page.getByRole('button', { name: 'Pause workout' }).click()
  const timer = await page.getByRole('timer').innerText()
  await expect(other.getByRole('timer')).toHaveText(timer)
  const clock = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), clockKey)
  expect(clock.elapsed).toBeGreaterThan(data.active.elapsed)
  expect(await page.evaluate((k) => localStorage.getItem(k), storageKey)).toBe(initial)
  await page.reload()
  await page.getByRole('button', { name: 'Profile and settings' }).click()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup' }).click()
  const backup = JSON.parse(await readFile(await (await file).path(), 'utf8'))
  expect(backup.active.elapsed).toBe(clock.elapsed)
  expect(backup.active.left).toBe(clock.left)
  await page.reload()
  await page.getByRole('button', { name: 'Resume workout' }).click()
  await expect(page.getByRole('timer')).toHaveText(timer)
})

test('changes made in another tab are visible before any later writes', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore first' }).click()
  const other = await context.newPage()
  await other.goto('/')
  await other.getByRole('button', { name: 'Close' }).click()
  await other.locator('.check-row.water').click()
  await other.getByRole('button', { name: 'Add water' }).click()
  await expect(page.locator('.check-row.water')).toContainText('250 ml')
  await page.locator('.check-row.weight').click()
  await page.getByLabel('Body weight').fill('72.5')
  await page.getByRole('button', { name: 'Save weight' }).click()
  await expect(other.locator('.check-row.weight')).toContainText('72.5')
  await other.reload()
  await expect(other.getByRole('dialog')).toHaveAccessibleName('Personalize your plan')
  await continueThrough(other, 'Target build', ...toSessionLength, 'Session length', 'Training days')
  await other.getByRole('button', { name: 'Track weight' }).click()
  await expect(other.getByLabel('Today’s weight', { exact: true })).toHaveValue('72.5')
  await other.getByRole('button', { name: 'Close' }).click()
  await expect(other.locator('.check-row.water')).toContainText('250 ml')
})

test('saving a profile dismisses the automatic prompt in another tab', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore first' }).click()
  const other = await context.newPage()
  await other.goto('/')
  await expect(other.getByRole('dialog', { name: 'Personalize your plan' })).toBeVisible()
  await page.getByRole('button', { name: /^Personalize myself/ }).click()
  await continueThrough(page, 'Target build')
  await page.getByRole('button', { name: /^Intermediate/ }).click()
  await continueThrough(page, ...toSessionLength, 'Session length', 'Training days')
  await page.getByRole('button', { name: 'Save plan' }).click()
  await page.getByRole('button', { name: 'Skip assessment' }).click()
  await expect(other.getByRole('dialog')).toHaveCount(0)
  await expect(other.getByRole('button', { name: /^Personalize myself/ })).toContainText('Intermediate')
})

test('move a full v1 backup to a new site without changing the original', async ({
  page,
  context,
  baseURL,
}) => {
  const today = localDay()
  const original = fresh(today)
  original.profile.configured = true
  original.profile.build = 'power'
  original.profile.goal = 76
  original.weights[today] = 80
  original.water[today] = 750
  original.meals.push({
    id: 'breakfast',
    name: 'Eggs',
    day: today,
    type: 'Breakfast',
    kcal: 145,
    protein: 12,
  })
  original.saved = ['ignition']
  const plan = timedPlan('ignition', original.profile, 0)
  const stages = sequence(plan)
  const completed = advance(begin(plan), stages, 3600)
  Object.assign(original, finish(original, completed, today, 'hard', 'Add rest'))
  original.active = advance(begin(plan), stages, 35)
  await page.goto('/')
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [storageKey, JSON.stringify(original)],
  )
  await page.reload()
  await page.getByRole('button', { name: 'Profile and settings' }).click()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup' }).click()
  const path = await (await file).path()

  const target = await context.newPage()
  const url = new URL(baseURL!)
  url.port = String(Number(url.port) + 1)
  await target.goto(url.toString())
  await target.getByRole('button', { name: 'Explore first' }).click()
  await expect(target.getByRole('button', { name: 'Set up & start' })).toBeVisible()
  await target.getByRole('button', { name: 'Profile and settings' }).click()
  await target.locator('input[type=file]').setInputFiles(path)
  await target.getByRole('button', { name: 'Restore backup' }).click()
  await expect(target.getByRole('button', { name: 'Resume workout' })).toBeVisible()
  await target.reload()
  for (const site of [page, target]) {
    await expect
      .poll(() => site.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey))
      .toEqual(original)
  }
})

test('failed backup writes keep the previous data and never report a successful restore', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore first' }).click()
  await page.locator('.check-row.water').click()
  await page.getByRole('button', { name: 'Add water' }).click()
  await expect(page.locator('.check-row.water')).toContainText('250 ml')
  await page.getByRole('button', { name: 'Profile and settings' }).click()
  await page.locator('input[type=file]').setInputFiles({
    name: 'valid.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fresh())),
  })
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await page.getByRole('button', { name: 'Restore backup' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('unchanged')
  await page.reload()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('.check-row.water')).toContainText('250 ml')
})
