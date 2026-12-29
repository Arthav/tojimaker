import { expect, test, type Page } from '@playwright/test'
import { fresh, storageKey, type Data } from '../src/model'

const action = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const read = (p: Page): Promise<Data> =>
  p.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey)

test('five steps personalize the rotation, starting pace and player without requiring measurements', async ({
  page,
}) => {
  await page.goto('/')
  const tap = (s: string) => action(page, s).tap()
  const progress = page.getByRole('progressbar', { name: 'Plan setup' })
  await expect(progress).toHaveAttribute('aria-valuemax', '5')
  await tap('Athletic Strength & agility')
  await tap('Continue')
  await page.getByRole('button', { name: /^Returning/ }).click()
  await tap('Continue')
  await tap('Upper body')
  await page.getByLabel('Player name').fill('Ren')
  await tap('Continue')
  await page.getByLabel('Standing exercises only').check()
  await tap('Continue')
  await page.reload()
  await expect(progress).toHaveAttribute('aria-valuetext', 'Step 5 of 5')
  await tap('20 min')
  await expect(page.getByText('3 training days · 60 min per week')).toBeVisible()
  await tap('Preview plan')
  await tap('Skip assessment')
  const preview = page.locator('.first-quest')
  await expect(preview).toContainText('Upper Body Force')
  await expect(preview).toContainText('2 rounds')
  await expect(preview.locator('.quest-moves small').first()).toHaveText('6 reps')
  await expect(preview).toContainText('Wall push-up')
  await expect(preview).toContainText('Standing only')
  await expect(page.getByRole('heading', { name: /Ren/ })).toBeVisible()
  expect((await read(page)).profile.configured).toBe(false)
  await tap('Save my plan')
  await expect(page.locator('.hero')).toContainText('Ren')
  await expect(page.locator('h1')).toContainText('Upper Body Force')
  await page.reload()
  await expect(page.locator('.hero')).toContainText('Ren')
  await tap('Start workout')
  await expect(page.locator('.briefing')).toContainText('20 min · Circuit · 2 rounds · 5 moves')
  await expect(page.locator('.practice-list')).toContainText('Wall push-up')
})
test('one shorter bodyweight session preserves the saved plan and workout history', async ({ page }) => {
  const data = fresh()
  Object.assign(data.profile, { configured: true, dumbbells: true, minutes: 30, level: 'Intermediate' })
  await page.addInitScript(
    ([key, json]) => localStorage.setItem(key, json),
    [storageKey, JSON.stringify(data)],
  )
  await page.goto('/')
  await action(page, 'Start workout').click()
  await page.getByText('Adjust today only').click()
  await action(page, '15 min').click()
  await page.getByLabel('No dumbbells today').check()
  await expect(page.locator('.briefing')).toContainText('15 min')
  await expect(page.locator('.briefing')).toContainText('Bodyweight')
  await action(page, 'Start session').click()
  await action(page, 'Pause workout').click()
  const saved = await read(page)
  expect(saved.profile).toEqual(data.profile)
  expect(saved.active?.plan.rounds).toBe(2)
  expect(saved.active?.plan.layout?.minutes).toBe(15)
  expect(saved.active?.plan.exercises).not.toContain('row')
  expect(saved.active?.lighter).toBe(true)
  expect(saved.history).toEqual([])
})

test('removing a focus and name survives a draft reload without resetting progress', async ({
  page,
}) => {
  const data = fresh()
  Object.assign(data.profile, {
    configured: true,
    priority: 'legs',
    playerName: 'Ren',
    returning: true,
    started: '2025-01-01',
  })
  data.adjustment = 1
  await page.goto('/')
  await expect(page.locator('.setup-builds')).toBeVisible()
  await page.evaluate(
    ([key, json]) => localStorage.setItem(key, json),
    [storageKey, JSON.stringify(data)],
  )
  await page.reload()
  const tap = (s: string) => action(page, s).tap()
  await tap('Profile and settings')
  await tap('Guided setup')
  await tap('Continue')
  await expect(page.getByRole('button', { name: /^Returning/ })).toHaveAttribute('aria-pressed', 'true')
  await tap('Continue')
  await expect(action(page, 'Lower body')).toHaveAttribute('aria-pressed', 'true')
  await tap('Keep it varied')
  await page.getByLabel('Player name').clear()
  await page.reload()
  await expect(action(page, 'Keep it varied')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Player name')).toHaveValue('')
  await tap('Continue')
  await tap('Continue')
  await tap('Preview plan')
  await expect(page.locator('.first-quest')).toContainText('Full Body Ignition')
  await tap('Save my plan')
  await expect(page.locator('.hero')).toBeVisible()
  const saved = await read(page)
  expect(saved.profile.priority).toBeUndefined()
  expect(saved.profile.playerName).toBeUndefined()
  expect(saved.profile.started).toEqual(data.profile.started)
  expect(saved.adjustment).toBe(1)
})
