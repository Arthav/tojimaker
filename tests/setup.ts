import { expect, type Page } from '@playwright/test'

// Walk the actual questions, checking their order even in tests focused on later screens.
export const toSessionLength = ['Current ability', 'Equipment', 'Movement preferences']
export const toSchedule = ['Target build', 'Current ability', 'Training focus', 'Equipment']

export async function continueThrough(page: Page, ...questions: string[]) {
  for (const name of questions) {
    await expect(page.getByRole('group', { name, exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Continue', exact: true }).tap()
  }
}

// Short bodyweight Ignition repeats three movements in two rounds.
export async function finishIgnition(page: Page) {
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await page.clock.runFor(360_100)
  for (let i = 0; i < 6; i++) {
    await expect(page.locator('.clock-row')).toContainText('Round ' + (i < 3 ? 1 : 2) + ' of 2')
    await tap('Log set')
    if (i < 5) await tap('Skip rest')
  }
  await tap('Finish')
}
