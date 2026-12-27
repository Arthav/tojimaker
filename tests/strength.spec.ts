import { test, expect, type Page } from '@playwright/test'
import { fresh, storageKey, type Data } from '../src/model'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const saved = (p: Page): Promise<Data> =>
  p.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey)

async function start(page: Page, minutes = 25) {
  const data = fresh()
  Object.assign(data.profile, {
    configured: true,
    build: 'power',
    level: 'Intermediate',
    dumbbells: true,
    minutes,
  })
  await page.addInitScript(
    ([key, json]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, json)
    },
    [storageKey, JSON.stringify(data)],
  )
  await page.clock.install()
  await page.goto('/')
  await button(page, 'Start workout').click()
  await button(page, 'Start session').click()
  await button(page, 'Start now').click()
  for (let i = 0; i < 3; i++) await button(page, 'Skip').click()
  await expect(button(page, 'Log set')).toBeVisible({ timeout: 3000 })
}

test('a strength set waits for real reps, starts rest and survives a reload', async ({ page }) => {
  await start(page)
  for (let i = 0; i < 12; i++) await page.clock.runFor(3000)
  await expect(page.getByText(/Set 1 of 2/)).toBeVisible()
  expect((await saved(page)).active?.entries).toEqual([])
  // Hold virtual time still between checking the two exact rest durations.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)))
  await page.getByLabel('Weight in kg').fill('7.5')
  await page.getByLabel('Reps completed').fill('11')
  await button(page, 'Log set').click()
  await expect(page.getByRole('timer')).toHaveText('01:30')
  await button(page, 'Add 30 seconds').click()
  await expect(page.getByRole('timer')).toHaveText('02:00')
  await page.reload()
  await button(page, 'Resume workout').click()
  await button(page, 'Skip rest').click()
  await button(page, 'Resume').click()
  await expect(page.getByLabel('Weight in kg')).toHaveValue('7.5')
  await expect(page.getByText(/Set 2 of 2/)).toBeVisible()
  expect((await saved(page)).active?.entries).toMatchObject([
    { move: 'goblet', slot: 0, set: 1, reps: 11, load: 7.5, unit: 'kg' },
  ])
})

test('a complete strength session earns one level and recommends the next targets per lift', async ({
  page,
}) => {
  await start(page)
  for (let slot = 0; slot < 5; slot++) {
    for (let set = 1; set <= 2; set++) {
      await expect(page.locator('.clock-row')).toContainText('Set ' + set + ' of 2')
      const reps = page.getByLabel('Reps completed')
      if (slot < 4) {
        if (set === 1) await page.getByLabel('Weight in kg').fill(slot === 0 ? '10' : '5')
        else await expect(page.getByLabel('Weight in kg')).toHaveValue(slot === 0 ? '10' : '5')
        if (slot === 1 && set === 2) await reps.fill('9')
      } else await expect(page.getByText('Reps per side')).toBeVisible()
      await button(page, 'Log set').click()
      if (slot !== 4 || set !== 2) await button(page, 'Skip rest').click()
    }
  }
  await button(page, 'Finish').click()
  await expect(page.locator('.feedback-summary')).toContainText('10/10 sets')
  await expect(page.getByText('Record reps and weight')).toHaveCount(0)
  await page.getByText('Review sets').click()
  await button(page, 'Edit Dumbbell row · Set 2 · 9 reps · 5 kg each').click()
  await page.getByLabel('Reps', { exact: true }).fill('7')
  await page.getByText('Review sets').click()
  await button(page, 'Just right').click()
  await button(page, 'Save feedback').click()
  await expect(page.locator('.xp-reward')).toContainText('Level 2')
  const report = page.locator('.set-report')
  await expect(report).toContainText('Next time · 2 × 9 reps · 10 kg')
  await expect(report).toContainText('Next time · 2 × 8 reps · 5 kg each')
  await expect(report).toContainText('Set 2 · 7 reps · 5 kg each')
  expect((await saved(page)).history[0].sets?.length).toBe(10)
  await button(page, 'Done').click()
  await page.reload()
  await button(page, 'View details').click()
  await expect(page.locator('.sheet .drill').filter({ hasText: 'Goblet squat' })).toContainText(
    '2 × 9 reps · 10 kg',
  )
  await button(page, 'Start workout').click()
  await button(page, 'Start session').click()
  await button(page, 'Start now').click()
  for (let i = 0; i < 3; i++) await button(page, 'Skip').click()
  await expect(page.getByLabel('Reps completed')).toHaveValue('9')
  await expect(page.getByLabel('Weight in kg')).toHaveValue('10')
  await expect(page.locator('.set-log')).toContainText('Last time 8 reps at 10 kg')
})
test('skipping warm-up or rest cannot submit a set or hide it under phone navigation', async ({
  page,
}) => {
  for (const [width, height, bottom] of [
    [320, 568, 48],
    [360, 600, 34],
  ]) {
    if (width === 320) await start(page)
    await page.setViewportSize({ width, height })
    await page.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), bottom)
    const log = button(page, 'Log set')
    await expect(log).toBeInViewport({ ratio: 1 })
    const box = (await log.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(height - bottom)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect((await saved(page)).active?.entries).toEqual([])
  }
  await page.getByLabel('Weight in kg').fill('5')
  await button(page, 'Log set').click()
  await button(page, 'Skip rest').click()
  await expect(page.getByText(/Set 2 of 2/)).toBeVisible()
  expect((await saved(page)).active?.entries?.length).toBe(1)
  await button(page, 'Skip set').click()
  await button(page, 'Skip rest').click()
  await expect(page.getByLabel('Weight in kg')).toHaveValue('')
  expect((await saved(page)).active?.entries?.length).toBe(1)
})
