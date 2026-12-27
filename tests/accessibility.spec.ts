import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('navigation, planner and diary meet automated accessibility checks', async ({ page }) => {
  await page.goto('/')
  const check = async (name: string) => {
    await page.evaluate(() => document.fonts.ready)
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect
      .soft(
        result.violations.map((v) => [
          v.id,
          v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary]),
        ]),
        name,
      )
      .toEqual([])
  }
  await check('Home')
  await page.getByRole('button', { name: 'Personalize' }).click()
  await check('Profile')
  await page.getByRole('button', { name: 'Close' }).click()
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await page.locator('.learn-link').click()
  await check('Exercise library')
  await click('Chair stand')
  await check('Movement practice')
  await click('Done practicing')
  await click('Close')
  await click('Start workout')
  await click('Continue')
  await click('Review session')
  await check('Session preview')
  await click('Start session')
  await click('Pause')
  await check('Session player')
  await click('End workout')
  await click('Finish & give feedback')
  await click('Too hard')
  await check('Feedback')
  await click('Save feedback')
  await check('Workout summary')
  await click('Done')
  for (const name of ['Workouts', 'Nutrition', 'Progress']) {
    await page.getByRole('link', { name, exact: true }).click()
    await expect(page.locator('nav a[aria-current]')).toHaveText(name)
    await check(name)
  }
})
