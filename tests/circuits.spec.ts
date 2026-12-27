import { test, expect, type Page } from '@playwright/test'
import { fresh, storageKey, type Data, type Profile } from '../src/model'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const saved = (page: Page): Promise<Data> =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), storageKey)

async function open(page: Page, summary: string, profile: Partial<Profile> = {}) {
  const data = fresh()
  Object.assign(data.profile, { configured: true, minutes: 15 }, profile)
  await page.addInitScript(
    ([k, v]) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, v)
    },
    [storageKey, JSON.stringify(data)],
  )
  await page.clock.install()
  await page.goto('/')
  await expect(page.locator('.hero .meta')).toContainText(summary)
  await button(page, 'Start workout').click()
}

test('a guided circuit resumes its round and switches stretch sides without adding sets', async ({
  page,
}) => {
  await open(page, '2 rounds')
  const tap = (name: string) => button(page, name).click()
  const plan = page.locator('.practice-list')
  await expect(plan.locator('> button')).toHaveCount(3)
  await expect(plan.locator('button:visible')).toHaveCount(3)
  await plan.locator('summary').first().click()
  await expect(plan.locator('details').first().locator('button')).toHaveCount(3)
  await plan.locator('summary').first().click()
  await plan.locator('summary').last().click()
  await expect(plan.locator('details').last()).toContainText('20s each side')
  await tap('Start session')
  await tap('Start now')
  for (let i = 0; i < 3; i++) await tap('Skip')
  for (let i = 0; i < 6; i++) {
    if (i === 3) {
      await page.reload()
      await tap('Resume workout')
      await expect(page.locator('.clock-row')).toContainText('Round 2 of 2')
      await tap('Resume')
    }
    await expect(page.locator('.clock-row')).toContainText('Move ' + ((i % 3) + 1) + '/3')
    if (i === 0) await page.getByLabel('Reps completed').fill('10')
    await tap('Log set')
    if (i === 2) {
      await expect(page.locator('.clock-row')).toContainText('Round break')
      await expect(page.locator('.next-action')).toContainText('Round 2 of 2')
    }
    if (i < 5) await tap('Skip rest')
  }
  await expect(page.locator('.clock-row')).toContainText('Slow walk')
  await expect(button(page, 'Swap')).toHaveCount(0)
  await tap('Next stretch')
  await expect(page.locator('.clock-row')).toContainText('Side 1 of 2')
  await page.clock.runFor(20100)
  await expect(page.locator('.clock-row')).toContainText('Switch sides')
  await expect(page.locator('.studio')).toHaveAttribute('data-side', '2')
  await page.reload()
  await tap('Resume workout')
  await expect(page.locator('.clock-row')).toContainText('Switch sides')
  await expect(page.locator('.studio')).toHaveAttribute('data-side', '2')
  const active = (await saved(page)).active!
  expect(active.entries?.map((e) => e.reps)).toEqual([10, 8, 8, 8, 8, 8])
  expect(active.workSeconds).toBe(0)
  await tap('Resume')
  await page.clock.runFor(81000)
  await expect(page.locator('.feedback-summary')).toContainText('6/6 sets')
  await tap('Just right')
  await tap('Save feedback')
  await expect(page.locator('.xp-reward')).toContainText('Level 2')
  await tap('Done')
  await page.reload()
  const log = (await saved(page)).history[0]
  expect(log.complete).toBe(true)
  expect(log.sets).toHaveLength(6)
  expect(log.plan.layout?.format).toBe('circuit')
})

test('lighter dumbbell days become bodyweight circuits without increasing set volume', async ({
  page,
}) => {
  await open(page, '10 sets', { priority: 'legs', minutes: 25, dumbbells: true, level: 'Intermediate' })
  await expect(page.locator('.briefing')).toContainText('Straight sets')
  await button(page, 'Lighter').click()
  await expect(page.locator('.briefing')).toContainText('Circuit · 2 rounds')
  await button(page, 'Start session').click()
  const state = await saved(page)
  expect(state.active?.plan.targets?.every((t) => t.sets === 2)).toBe(true)
  expect(state.profile.minutes).toBe(25)
  expect(state.profile.dumbbells).toBe(true)
})
