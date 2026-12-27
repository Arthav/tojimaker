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
  for (const name of ['Workouts', 'Nutrition', 'Progress']) {
    await page.getByRole('link', { name, exact: true }).click()
    await expect(page.locator('nav a[aria-current]')).toHaveText(name)
    await check(name)
  }
})
