import { expect, test } from '@playwright/test'
import { fresh, storageKey } from '../src/model'

test.beforeEach(async ({ page }) => {
  const data = fresh()
  data.profile.configured = true
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [storageKey, JSON.stringify(data)],
  )
  await page.goto('/')
})

test('Home leads with the workout and keeps build choices and the full schedule out of the way', async ({
  page,
}) => {
  const main = page.getByRole('main')
  const workout = main.getByRole('region', { name: 'Daily workout' })
  const start = workout.getByRole('button', { name: 'Start workout' })
  await expect(start).toBeVisible()
  await expect(main.getByRole('button').first()).toHaveAccessibleName('Start workout')
  await expect(main.locator('.primary')).toHaveCount(1)
  await expect(main.getByRole('group', { name: 'Target build' })).toHaveCount(0)
  await expect(main.locator('.days')).toHaveCount(0)
  await expect(main.locator('.check-row')).toHaveCount(3)

  for (const [width, height, inset] of [
    [320, 568, 34],
    [360, 600, 48],
    [390, 844, 34],
    [1440, 900, 0],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    const hero = (await workout.boundingBox())!
    const action = (await start.boundingBox())!
    const bottom = width <= 820 ? (await page.locator('nav').boundingBox())!.y : height
    expect(action.y + action.height).toBeLessThanOrEqual(bottom - 12)
    for (const section of ['.checks', '.level-strip', '.phase']) {
      expect((await main.locator(section).boundingBox())!.y).toBeGreaterThanOrEqual(hero.y + hero.height)
    }
    if (width === 390) {
      const log = (await main.locator('.walk-link').boundingBox())!
      expect(log.y + log.height).toBeLessThanOrEqual(bottom - 12)
    }
    if (width === 1440) {
      const daily = (await main.locator('.checks').boundingBox())!
      expect((await main.locator('.phase').boundingBox())!.y).toBeCloseTo(daily.y, 0)
    }
  }

  const change = main.getByRole('button', { name: 'Change build' })
  await change.click()
  const picker = page.getByRole('dialog', { name: 'Target build' })
  const choices = picker.getByRole('group', { name: 'Target build' })
  await expect(choices.getByRole('button')).toHaveCount(3)
  await expect(picker.locator('[aria-pressed=true]')).toContainText('Athletic')
  await page.keyboard.press('Escape')
  await expect(picker).toHaveCount(0)
  await expect(change).toBeFocused()
  await main.getByRole('button', { name: /View program/ }).click()
  await expect(page.getByRole('dialog')).toHaveAccessibleName('4-week program')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await main.getByRole('button', { name: 'Weekly plan' }).click()
  await expect(page.locator('.days .day')).toHaveCount(7)
  await expect(page.locator('nav [aria-current]')).toHaveText('Workouts')
})

test('build choices clear short phone navigation and Back keeps the saved plan', async ({ page }) => {
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).tap()
  for (const [width, height, inset] of [
    [320, 568, 34],
    [360, 600, 48],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    await tap('Change build')
    const picker = page.getByRole('dialog', { name: 'Target build' })
    const group = picker.getByRole('group', { name: 'Target build' })
    await expect(group).toBeInViewport({ ratio: 1 })
    const options = (await group.boundingBox())!
    expect(options.y + options.height).toBeLessThanOrEqual(height - inset - 12)
    await tap('Power Muscle & strength')
    await expect(page.getByRole('dialog')).toHaveAccessibleName('Switch to Power?')
    await tap('Back')
    await expect(picker.getByRole('button', { pressed: true })).toHaveAccessibleName(
      'Athletic Strength & agility',
    )
    await tap('Close')
    await expect(page.getByRole('heading', { name: 'Athletic plan' })).toBeVisible()
  }
})
