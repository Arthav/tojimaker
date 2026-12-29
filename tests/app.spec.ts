import { continueThrough, toSessionLength } from './setup'
import { expect, test, type Page } from '@playwright/test'
import { storageKey } from '../src/model'
import { shift } from '../src/dates'

const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const click = (page: Page, name: string) => btn(page, name).click()
const nav = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click()
const snapshot = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await click(page, 'Explore first')
  await expect(page.getByRole('heading', { name: 'Full Body Ignition' })).toBeVisible()
})
async function startSession(page: Page) {
  await click(page, 'Set up & start')
  await continueThrough(page, ...toSessionLength)
  await click(page, '15 min')
  await click(page, 'Review session')
  await click(page, 'Skip assessment')
  await click(page, 'Start session')
  await click(page, 'Start now')
  await expect(page.getByRole('timer')).toBeVisible()
}

test('choose a build and tailor movements and duration, then resume on refresh', async ({ page }) => {
  await click(page, 'Change build')
  await click(page, 'Lean Cardio & endurance')
  await expect(page.locator('h1')).toHaveText('Cardio Rush')
  await click(page, 'Change build')
  await click(page, 'Power Muscle & strength')
  await expect(page.locator('h1')).toHaveText('Strength Forge')
  await click(page, 'Set up & start')
  await click(page, 'All plan settings')
  await click(page, 'Switch artwork')
  await continueThrough(page, 'Target build')
  await page.getByRole('button', { name: /^Advanced/ }).click()
  await continueThrough(page, 'Current ability')
  await click(page, 'Dumbbells')
  await continueThrough(page, 'Equipment')
  await page.getByText('Standing exercises only').check()
  await click(page, 'Adjust individual movements')
  await click(page, 'Wall')
  await continueThrough(page, 'Push-up limit')
  await click(page, 'Chair stand')
  await continueThrough(page, 'Leg exercise limit')
  await click(page, '20 min')
  await continueThrough(page, 'Session length', 'Training days')
  await click(page, 'Track weight')
  await page.getByLabel('Today’s weight', { exact: true }).fill('80.5')
  await click(page, 'Continue')
  await page.getByLabel('Goal weight', { exact: true }).fill('76')
  await click(page, 'Review session')
  await click(page, 'Skip assessment')
  await click(page, 'Start session')
  await expect(page.getByRole('timer')).toHaveText('00:05')
  await click(page, 'Start now')
  await expect(page.getByRole('timer')).toHaveText('02:59', { timeout: 5000 })
  await click(page, 'Pause workout')
  const saved = await snapshot(page)
  expect(saved.active.plan.exercises).toEqual(['sit', 'row', 'deadlift', 'wall', 'brace'])
  expect(saved.profile.style).toBe(1)
  expect(saved.profile.goal).toBe(76)
  expect(saved.active.plan.rounds).toBe(2)
  await page.reload()
  await click(page, 'Resume workout')
  await expect(btn(page, 'Resume')).toBeVisible()
  await expect(page.getByRole('timer')).toHaveText('02:59')
  await click(page, 'Resume')
  await click(page, 'End workout')
  await click(page, 'Save & exit')
  await click(page, 'Resume workout')
  await click(page, 'End workout')
  await click(page, 'Discard session')
  expect((await snapshot(page)).active).toBeNull()
})

test('finish all stages, log feedback and verify new intervals after reload', async ({ page }) => {
  test.setTimeout(180_000)
  await page.clock.install()
  await click(page, 'Change build')
  await click(page, 'Lean Cardio & endurance')
  await startSession(page)
  await page.clock.runFor(900_200)
  await expect(page.getByText('15:00', { exact: true })).toBeVisible()
  await expect(btn(page, 'Save feedback')).toBeDisabled()
  await click(page, 'Too easy')
  await expect(page.getByText(/30s work.*30s rest/)).toBeVisible()
  await page.locator('textarea').fill('Felt good.')
  await click(page, 'Save feedback')
  await expect(page.getByText('First workout', { exact: true })).toBeVisible()
  await click(page, 'Done')
  await page.reload()
  await click(page, 'View details')
  await expect(page.getByText(/30s work.*30s rest/)).toBeVisible()
  await click(page, 'Close')
  await nav(page, 'Progress')
  await page.locator('details summary').last().click()
  await expect(page.getByText('Felt good.')).toBeVisible()
  expect((await snapshot(page)).history).toHaveLength(1)
})

test('pain holds the plan until the user intentionally resumes it', async ({ page }) => {
  await startSession(page)
  await click(page, 'End workout')
  await click(page, 'Finish & give feedback')
  await click(page, 'Pain or discomfort')
  await click(page, 'Save feedback')
  await click(page, 'Done')
  await click(page, 'Review plan')
  await click(page, 'Keep plan paused')
  await nav(page, 'Workouts')
  await page.locator('.cover').first().click()
  await click(page, 'Review plan')
  await click(page, 'I’m ready to review and resume')
  await click(page, 'Close')
  expect((await snapshot(page)).hold).toBe(true)
  await nav(page, 'Home')
  await click(page, 'Review plan')
  await click(page, 'I’m ready to review and resume')
  await click(page, 'Continue')
  await click(page, 'Resume plan')
  expect((await snapshot(page)).hold).toBe(false)
  expect((await snapshot(page)).history[0].complete).toBe(false)
})

test('meal and water corrections and dated weight history persist offline', async ({
  page,
  context,
}) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Personalize your plan')
  await click(page, 'Close')
  await page.locator('.check-row.meal').click()
  await page.getByLabel('Meal or food').fill('Rice bowl')
  await page.getByLabel('Calories (kcal)').fill('420')
  await page.getByLabel('Protein (g)').fill('22.5')
  await click(page, 'Save meal')
  await page.locator('.check-row.water').click()
  await click(page, '350 ml')
  await click(page, 'Add water')
  await nav(page, 'Nutrition')
  await expect(page.getByText('Rice bowl')).toBeVisible()
  await page.getByText('Rice bowl').click()
  await page.getByLabel('Calories (kcal)').fill('450')
  await click(page, 'Save meal')
  await expect(page.locator('.stats .meal')).toContainText('450')
  await page.locator('.stats .water').click()
  await click(page, 'Edit total')
  await page.getByLabel('Daily total (ml)').fill('250')
  await click(page, 'Save total')
  await click(page, 'Previous day')
  await expect(page.locator('.stats .water')).toContainText('0 ml')
  await click(page, 'Next day')
  await expect(page.locator('.stats .water')).toContainText('250 ml')
  await nav(page, 'Progress')
  const today = (await snapshot(page)).profile.anchor
  for (const [day, value] of [
    [shift(today, -1), '82'],
    [today, '81.7'],
  ]) {
    await click(page, 'Log weight')
    await page.getByLabel('Date', { exact: true }).fill(day)
    await page.getByLabel('Body weight').fill(value)
    await click(page, 'Save weight')
  }
  await page.reload()
  await click(page, 'Close')
  await expect(page.locator('.delta')).toContainText('-0.3 kg')
  await expect(page.locator('.chart')).toBeVisible()
  await nav(page, 'Home')
  await expect(page.locator('.check-row.weight')).toContainText('81.7')
  await click(page, 'Change build')
  await click(page, 'Lean Cardio & endurance')
  await expect
    .poll(() => page.locator('.hero-art').evaluate((e: HTMLImageElement) => e.naturalWidth))
    .toBeGreaterThan(0)
})

test('workout discovery, bookmarks, backup validation, reset, and restore', async ({ page }) => {
  await nav(page, 'Workouts')
  await click(page, 'Strength')
  await expect(page.locator('.workout')).toHaveCount(3)
  await page.getByRole('searchbox').fill('upper')
  await click(page, 'Save Upper Body Force')
  await page.getByRole('searchbox').clear()
  await click(page, 'Saved')
  await expect(page.locator('.workout')).toHaveCount(1)
  await click(page, 'Profile and settings')
  const downloading = page.waitForEvent('download')
  await click(page, 'Export backup')
  const download = await downloading
  await click(page, 'Delete data')
  await click(page, 'Delete all data')
  await click(page, 'Explore first')
  await click(page, 'Saved')
  await expect(page.locator('.workout')).toHaveCount(0)
  await click(page, 'Profile and settings')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByRole('alert')).toContainText('valid TojiMaker')
  await page.locator('input[type=file]').setInputFiles(await download.path())
  await click(page, 'Restore backup')
  await expect(page.locator('.workout')).toHaveCount(1)
})

test('responsive layouts and simulated system insets keep navigation and workout controls clear', async ({
  page,
}) => {
  for (const [width, height, inset] of [
    [320, 568, 34],
    [360, 600, 48],
    [375, 620, 48],
    [390, 844, 34],
    [430, 932, 12],
    [620, 760, 12],
    [768, 1024, 24],
    [821, 740, 0],
    [1024, 768, 0],
    [1440, 900, 0],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    for (const screen of ['Home', 'Workouts', 'Skills', 'Progress', 'Nutrition']) {
      await nav(page, screen)
      await expect(page.locator('nav [aria-current]')).toHaveText(screen)
      if (screen === 'Home') {
        const personalize = page.getByRole('button', { name: /^Personalize myself/ })
        await expect(personalize).toBeInViewport({ ratio: 1 })
        const box = await personalize.boundingBox()
        const workout = await page.locator('.hero').boundingBox()
        expect(box!.y + box!.height).toBeLessThanOrEqual(workout!.y)
        if (width <= 820) {
          const start = await btn(page, 'Set up & start').boundingBox()
          const navBar = await page.locator('nav').boundingBox()
          expect(start!.y + start!.height).toBeLessThanOrEqual(navBar!.y - 12)
        }
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      )
      expect(overflow, screen + ' width ' + width).toBe(false)
    }
    if (width > 820) continue
    const bottom = await page.locator('nav a').first().boundingBox()
    expect(bottom!.y + bottom!.height).toBeLessThanOrEqual(height - inset + 1)
    await nav(page, 'Home')
    await click(page, 'Set up & start')
    for (const name of toSessionLength) {
      const next = await btn(page, 'Continue').boundingBox()
      expect(next!.y + next!.height).toBeLessThanOrEqual(height - inset)
      await continueThrough(page, name)
    }
    const button = await btn(page, 'Review session').boundingBox()
    expect(button!.y + button!.height).toBeLessThanOrEqual(height - inset)
    await click(page, 'Review session')
    await click(page, 'Skip assessment')
    await click(page, 'Start session')
    const done = await btn(page, 'End workout').boundingBox()
    expect(done!.y + done!.height).toBeLessThanOrEqual(height - inset)
    await click(page, 'End workout')
    await click(page, 'Discard session')
    await page.evaluate((key) => localStorage.removeItem(key), storageKey)
    await page.reload()
    await click(page, 'Explore first')
  }
})
