import { finishIgnition, continueThrough, toSchedule, toSessionLength } from './setup'
import { expect, test, type Page } from '@playwright/test'
import { fresh, storageKey, type Data } from '../src/model'
import { localDay, shift, weekNames, weekday } from '../src/dates'
import { advance, begin, finish, timedPlan, sequence } from '../src/engine'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const click = (page: Page, name: string) => button(page, name).click()
const snapshot = (page: Page): Promise<Data> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey)

test('first open asks for a build and previews the actual personalized session before saving', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Choose your build' })).toBeVisible()
  await expect(button(page, 'Continue')).toBeDisabled()
  await click(page, 'Switch artwork')
  await click(page, 'Power Muscle & strength')
  await click(page, 'Continue')
  await page.getByRole('button', { name: /^Intermediate/ }).click()
  await continueThrough(page, 'Current ability', 'Training focus')
  await click(page, 'Dumbbells')
  await expect(page.getByRole('group', { name: 'Equipment' })).toBeVisible()
  await page.getByText('Standing exercises only', { exact: true }).check()
  await page.getByText('Avoid squats and lunges', { exact: true }).check()
  await click(page, 'Continue')
  await click(page, '20 min')
  await expect(page.getByRole('group', { name: 'Training days' })).toBeVisible()
  await click(page, '4-week program')
  await click(page, '8 weeks')
  await click(page, 'Track weight')
  await page.getByLabel('Today’s weight', { exact: true }).fill('76.5')
  await click(page, 'Continue')
  await page.getByLabel('Goal weight', { exact: true }).fill('71')
  await click(page, 'Preview plan')
  await click(page, 'Skip assessment')
  await expect(page.locator('.first-quest')).toContainText('Strength Forge')
  await expect(page.locator('.first-quest')).toContainText('Dumbbell row')
  await expect(page.locator('.first-quest')).not.toContainText('Goblet squat')
  await expect(page.locator('.first-quest')).toContainText('20 min')
  await expect(page.locator('.first-quest')).toContainText('100 XP')
  expect((await snapshot(page)).profile.configured).toBe(false)
  await click(page, 'Back')
  await expect(page.getByLabel('Goal weight')).toHaveValue('71')
  await click(page, 'Back')
  await expect(page.getByLabel('Today’s weight', { exact: true })).toHaveValue('76.5')
  await click(page, 'Continue')
  await click(page, 'Preview plan')
  await click(page, 'Save my plan')
  await expect(page.locator('h1')).toHaveText('Strength Forge')
  const data = await snapshot(page)
  expect(data.profile).toMatchObject({
    configured: true,
    style: 1,
    build: 'power',
    standing: true,
    gentle: true,
    dumbbells: true,
    level: 'Intermediate',
    minutes: 20,
    weeks: 8,
    goal: 71,
  })
  expect(data.weights[data.profile.anchor]).toBe(76.5)
  expect(data.active).toBeNull()
  await page.reload()
  await expect(page.locator('.level-strip')).toContainText('Level 1')
  await click(page, 'Start workout')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Before you start')
  await expect(page.locator('.practice-list')).toContainText('Dumbbell row')
  await expect(page.locator('.practice-list')).not.toContainText('Goblet squat')
})

test('first visit supports a rest day, beginner defaults and bottom navigation insets', async ({
  page,
}) => {
  for (const [width, height, inset] of [
    [320, 568, 34],
    [360, 600, 48],
    [390, 844, 34],
    [768, 1024, 34],
    [1440, 900, 0],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await page.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    const check = async (label: string) => {
      const box = await button(page, label).boundingBox()
      expect(box!.y + box!.height).toBeLessThanOrEqual(height - inset)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    await check('Continue')
    await click(page, 'Lean Cardio & endurance')
    for (const name of [...toSchedule, 'Movement preferences', 'Session length', 'Training days']) {
      const schedule = ['Session length', 'Training days'].includes(name)
      await check(schedule ? 'Preview plan' : 'Continue')
      const options = page.getByRole('group', { name, exact: true })
      const box = await options.boundingBox()
      const footer = await page.locator('.setup-actions').boundingBox()
      expect(box!.y + box!.height, name + ' at ' + width).toBeLessThanOrEqual(footer!.y)
      if (name === 'Session length')
        await expect(button(page, '15 min')).toHaveAttribute('aria-pressed', 'true')
      if (!schedule && name !== 'Equipment') await continueThrough(page, name)
    }
    const day = (await snapshot(page)).profile.anchor
    for (const d of [0, 2, 4]) await click(page, weekNames[weekday(shift(day, d))])
    await expect(button(page, 'Preview plan')).toBeDisabled()
    await click(page, weekNames[weekday(shift(day, 2))])
    await expect(button(page, 'Preview plan')).toBeEnabled()
    await check('Preview plan')
    await click(page, 'Preview plan')
    await click(page, 'Skip assessment')
    await expect(page.locator('.first-quest')).toContainText('Cardio Rush')
    await expect(page.locator('.quest-title')).not.toContainText('Today')
    await check('Save my plan')
    await click(page, 'Save my plan')
    await expect(button(page, 'Optional recovery')).toBeVisible()
    await expect(page.locator('.level-strip')).toContainText('Rank E')
    await page.evaluate((k) => localStorage.removeItem(k), storageKey)
  }
})

test('level up, re-open a summary, record a walk and edit it without duplicating XP', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto('/')
  await click(page, 'Athletic Strength & agility')
  await continueThrough(page, ...toSchedule)
  await click(page, 'Preview plan')
  await click(page, 'Skip assessment')
  await click(page, 'Save my plan')
  await page.locator('.level-strip').click()
  await expect(page.locator('.xp-status')).toContainText('100 XP to level 2')
  await page.locator('.quest').filter({ hasText: 'Full Body Ignition' }).click()
  await click(page, 'Start session')
  await click(page, 'Start now')
  await finishIgnition(page)
  await click(page, 'Just right')
  await click(page, 'Save feedback')
  await expect(page.locator('.xp-reward')).toContainText('Level up')
  await expect(page.locator('.xp-reward')).toContainText('Level 2')
  await expect(page.locator('.xp-reward')).toContainText('+100 XP')
  await click(page, 'Done')
  await click(page, 'View summary')
  await click(page, 'Done')
  await page.reload()
  await expect(page.locator('.level-strip')).toContainText('Level 2')
  expect((await snapshot(page)).adjustment).toBe(0)
  for (const minutes of [5, 20]) {
    await page.locator('.level-strip').click()
    await page.locator('.quest').filter({ hasText: /walk/i }).click()
    await page.getByLabel('Total walking minutes for this date').fill(String(minutes))
    await click(page, 'Save walking')
    await expect(page.locator('.level-strip')).toContainText('20 / 125 XP')
  }
  await page.getByRole('link', { name: 'Progress', exact: true }).click()
  await page.locator('.level-strip').click()
  await expect(page.locator('.xp-status')).toContainText('120 XP')
  await expect(page.locator('.quest-stamps .earned')).toHaveCount(1)
})

test('an existing profile or restored backup skips setup and automatically gets its rank', async ({
  page,
}) => {
  const day = localDay()
  let legacy = fresh(day)
  legacy.profile.configured = true
  legacy.profile.anchor = shift(day, -5)
  const plan = timedPlan('forge', legacy.profile, 0)
  const complete = advance(begin(plan), sequence(plan), 1500)
  for (const offset of [-4, -3, -2, -1]) {
    legacy = { ...legacy, ...finish(legacy, complete, shift(day, offset), 'right', '') }
  }
  legacy.active = advance(begin(plan), sequence(plan), 10)
  const backup = JSON.stringify(legacy)
  await page.goto('/')
  await click(page, 'Import backup')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'existing.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await click(page, 'Restore backup')
  await expect(button(page, 'Resume workout')).toBeVisible()
  await page.reload()
  await expect(button(page, 'Resume workout')).toBeVisible()
  await expect(page.locator('.level-strip')).toContainText('Rank D')
  await expect(page.locator('.level-strip')).toContainText('Level 4')
  await expect(page.locator('.level-strip')).toContainText('75 / 175 XP')
  await page.locator('.level-strip').click()
  await expect(page.locator('.xp-status')).toContainText('450 XP')
  expect(await snapshot(page)).toEqual(JSON.parse(backup))
})

test('an unfinished profile opens automatically on launch until saved', async ({ page }) => {
  await page.goto('/')
  await click(page, 'Explore first')
  await page.reload()
  const dialog = page.getByRole('dialog', { name: 'Personalize your plan' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('link', { name: 'Progress', exact: true }).click()
  await expect(page.locator('nav a[aria-current]')).toHaveText('Progress')
  await expect(dialog).toHaveCount(0)
  expect((await snapshot(page)).profile.configured).toBe(false)

  await page.reload()
  await expect(dialog).toBeVisible()
  await continueThrough(page, 'Target build')
  await page.getByRole('button', { name: /^Intermediate/ }).click()
  await continueThrough(page, ...toSessionLength, 'Session length', 'Training days')
  await click(page, 'Save plan')
  await click(page, 'Skip assessment')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const saved = await snapshot(page)
  expect(saved.profile).toMatchObject({ configured: true, level: 'Intermediate' })
  expect(saved.active).toBeNull()
  await page.reload()
  await expect(page.locator('nav a[aria-current]')).toHaveText('Progress')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('Home prompts for an unfinished profile and keeps personalization available after saving', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, 'Explore first')
  const personalize = page.getByRole('button', { name: /^Personalize myself/ })
  const prompt = 'Set up your profile before training.'
  await expect(personalize).toHaveAccessibleName('Personalize myself ' + prompt)
  await click(page, 'Change build')
  await click(page, 'Lean Cardio & endurance')
  await personalize.click()
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Personalize your plan')
  await click(page, 'Close')
  await page.reload()
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Personalize your plan')
  await expect(button(page, 'Lean')).toHaveAttribute('aria-pressed', 'true')
  await click(page, 'Close')
  await expect(personalize).toHaveAccessibleName('Personalize myself ' + prompt)
  await click(page, 'Set up & start')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Personalize your plan')
  expect((await snapshot(page)).active).toBeNull()
  await click(page, 'Close')

  await personalize.click()
  await continueThrough(page, 'Target build')
  await page.getByRole('button', { name: /^Intermediate/ }).click()
  await continueThrough(page, ...toSessionLength, 'Session length', 'Training days')
  await click(page, 'Save plan')
  await click(page, 'Skip assessment')
  await expect(personalize).toHaveAccessibleName('Personalize myself Intermediate · 3 days a week')
  await page.reload()
  await expect(page.getByText(prompt)).toHaveCount(0)
  await personalize.click()
  await expect(button(page, 'Intermediate')).toHaveAttribute('aria-pressed', 'true')
  await click(page, 'Close')
  await click(page, 'Start workout')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Before you start')
})

test('dismissing the launch prompt keeps guided setup and local entries available', async ({ page }) => {
  await page.goto('/')
  await click(page, 'Explore first')
  await page.locator('.check-row.water').click()
  await click(page, 'Add water')
  await page.reload()
  await click(page, 'Close')
  await click(page, 'Change build')
  await click(page, 'Set up my plan')
  await click(page, 'Power Muscle & strength')
  await continueThrough(page, ...toSchedule)
  await click(page, 'Preview plan')
  await click(page, 'Skip assessment')
  await click(page, 'Save my plan')
  await expect(page.locator('.check-row.water')).toContainText('250 ml')
  await expect(page.locator('h1')).toContainText('Strength Forge')
})

test('guided setup can be reopened and cancelled or saved without losing the existing rank', async ({
  page,
}) => {
  const date = localDay()
  const data = fresh(date)
  data.profile.configured = true
  data.profile.minutes = 30
  data.profile.started = shift(date, -25)
  data.profile.anchor = shift(date, -25)
  data.profile.weeks = 12
  const p = timedPlan('ignition', data.profile, 0)
  Object.assign(data, finish(data, advance(begin(p), sequence(p), 1800), date, 'hard', 'Prior notes'))
  await page.goto('/')
  await page.evaluate(
    ([key, input]) => localStorage.setItem(key, input),
    [storageKey, JSON.stringify(data)],
  )
  await page.reload()
  await click(page, 'Profile and settings')
  await click(page, 'Guided setup')
  await click(page, 'Lean Cardio & endurance')
  await click(page, 'Cancel')
  expect(await snapshot(page)).toEqual(JSON.parse(JSON.stringify(data)))
  await click(page, 'Profile and settings')
  await click(page, 'Guided setup')
  await expect(button(page, 'Athletic Strength & agility')).toHaveAttribute('aria-pressed', 'true')
  await continueThrough(page, ...toSchedule)
  await expect(button(page, '30 min')).toHaveAttribute('aria-pressed', 'true')
  await click(page, '20 min')
  await click(page, '12-week program')
  await expect(button(page, '12 weeks')).toHaveAttribute('aria-pressed', 'true')
  await click(page, 'Preview plan')
  await expect(page.locator('.first-quest')).toContainText('2 rounds')
  await expect(page.locator('.first-quest .round-header')).toHaveText('Each round')
  await expect(
    page
      .locator('.quest-moves small')
      .filter({ hasText: /^6 reps$/ })
      .first(),
  ).toBeVisible()
  await expect(page.locator('.quest-moves small').filter({ hasText: /^20s$/ }).first()).toBeVisible()
  await click(page, 'Save my plan')
  const saved = await snapshot(page)
  expect(saved.profile.started).toEqual(data.profile.started)
  expect(saved.adjustment).toBe(-1)
  expect(saved.history[0].note).toBe('Prior notes')
  expect(saved.profile.minutes).toBe(20)
  await expect(page.locator('.level-strip')).toContainText('Level 2')
})
