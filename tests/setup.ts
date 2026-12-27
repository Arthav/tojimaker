import { expect, type Page } from '@playwright/test'

// Walk the actual questions, checking their order even in tests focused on later screens.
export const toSessionLength = ['Current ability', 'Equipment', 'Movement preferences']
export const toProgramLength = ['Target build', ...toSessionLength, 'Session length', 'Training days']

export async function continueThrough(page: Page, ...questions: string[]) {
  for (const name of questions) {
    await expect(page.getByRole('group', { name, exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Continue', exact: true }).tap()
  }
}
