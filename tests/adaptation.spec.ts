import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { assessmentPatch } from '../src/assessment'
import { localDay, pretty, shift } from '../src/dates'
import { advance, begin, planForDay, sequence } from '../src/engine'
import { fresh, setCount, storageKey, type Data } from '../src/model'
import { logSet } from '../src/strength'

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
const saved = (p: Page): Promise<Data> =>
  p.evaluate((k) => JSON.parse(localStorage.getItem(k)!), storageKey)
const day = localDay()

async function load(p: Page, data: Data) {
  await p.clock.install()
  await p.addInitScript(
    ([key, json]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, json)
    },
    [storageKey, JSON.stringify(data)],
  )
  await p.goto('/')
}

async function runSets(page: Page, second: number, beat = false) {
  const data = fresh(day)
  data.profile.configured = true
  Object.assign(
    data,
    assessmentPatch(data, day, { wall: 2, sit: 2, capacity: { knee: beat ? 14 : 20, squat: 20 } }),
  )
  if (beat) data.practice!.push({ day: shift(day, -8), move: 'knee', reps: 10, unit: 'kg' })
  await load(page, data)
  await click(page, 'Start workout')
  await click(page, 'Start session')
  await click(page, 'Start now')
  for (let i = 0; i < 3; i++) await click(page, 'Skip')
  for (let i = 0; i < 6; i++) {
    if (beat && (i === 1 || i === 4)) {
      await expect(page.getByLabel('Reps completed')).toHaveValue('8')
      await page.getByLabel('Reps completed').fill('12')
    }
    if (i === 4) {
      await expect(page.locator('.set-log')).toContainText('Set 1 today was 12 reps')
      await expect(page.locator('.set-log')).toContainText('Set 2 of 2')
      await page.getByLabel('Reps completed').fill(String(second))
      if (second < 12) await expect(page.locator('.set-log')).toContainText(second + ' of 12 reps')
    }
    await click(page, 'Log set')
    if (i < 5) await click(page, 'Skip rest')
  }
  await click(page, 'Finish')
}

test('beating both sets updates the next workout and activity volume after reload', async ({ page }) => {
  await runSets(page, 12, true)
  await click(page, 'Just right')
  const preview = page.getByRole('region', { name: 'Next targets' })
  await expect(preview).toContainText('2 × 12 reps')
  await expect(preview).toContainText('Your goal was 8')
  await click(page, 'Save feedback')
  await click(page, 'Done')
  await page.reload()
  await page.getByRole('link', { name: 'Progress', exact: true }).click()
  const volume = page.getByRole('region', { name: 'Training volume' })
  await expect(volume.locator('.volume-grid')).toContainText('Reps74')
  await volume.getByRole('button', { name: 'Today' }).click()
  await expect(volume.locator('.volume-grid')).toContainText('Reps64')
  await click(page, 'Knee push-up 24 reps')
  const sheet = page.getByRole('dialog')
  await expect(sheet).toContainText('2 × 12 reps')
  await expect(sheet).toContainText('Total reps24')
  await expect(sheet).toContainText('Best workout24')
  await expect(sheet).toContainText('Best set12')
  await sheet.getByRole('button', { name: 'All time' }).click()
  await expect(sheet).toContainText('Total reps34')
  await expect(sheet.locator('.volume-trend > div')).toHaveCount(2)
  for (const [width, height, inset] of [
    [320, 568, 48],
    [360, 600, 34],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    await sheet.evaluate((d) => (d.scrollTop = d.scrollHeight))
    expect(await sheet.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
    const log = await sheet.locator('.volume-log').boundingBox()
    expect(log!.y + log!.height).toBeLessThanOrEqual(height - inset + 1)
  }
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(scan.violations.map((v) => v.id)).toEqual([])
  await click(page, 'Close')
  await page.clock.fastForward(4 * 86400000)
  await page.reload()
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await click(page, 'Start workout')
  await click(page, 'Start session')
  const plan = (await saved(page)).active!.plan
  expect(plan.targets![plan.exercises.indexOf('knee')]).toMatchObject({ sets: 2, reps: 12 })
})

test('knee push-ups logged at 12 then 8 adjust the next scheduled strength day after cardio', async ({
  page,
}) => {
  await runSets(page, 8)
  await click(page, 'Just right')
  const preview = page.getByRole('region', { name: 'Next targets' })
  await expect(preview).toContainText('2 × 8 reps')
  await expect(preview).toContainText('Set 2 reached 8 of 12 reps')
  await click(page, 'Save feedback')
  const entry = (await saved(page)).history[0]
  expect(entry.complete).toBe(true)
  expect(entry.sets?.filter((s) => s.move === 'knee').map((s) => s.reps)).toEqual([12, 8])
  const report = page.locator('.set-report > div').filter({ hasText: 'Knee push-up' })
  await expect(report).toContainText('2 × 8 reps')
  await expect(report).toContainText('Scheduled for ' + pretty(shift(day, 4)))
  await click(page, 'Done')
  await page.clock.fastForward(4 * 86400000)
  await page.reload()
  await click(page, 'Start workout')
  await page.getByText('Why these targets?').click()
  await expect(page.locator('.target-history')).toContainText('12 / 8 reps')
  await click(page, 'Start session')
  const plan = (await saved(page)).active!.plan
  expect(plan.id).toBe('forge')
  expect(plan.targets![plan.exercises.indexOf('knee')]).toMatchObject({ sets: 2, reps: 8 })
})

test('correcting a set updates the preview, and limiting hard feedback keeps other targets intact', async ({
  page,
}) => {
  await runSets(page, 12)
  await click(page, 'Too hard')
  await click(page, 'Knee push-up')
  const preview = page.getByRole('region', { name: 'Next targets' })
  await expect(preview).toContainText('1 × 11 reps')
  await page.getByText('Review sets').click()
  await click(page, 'Edit Knee push-up, Set 2, 12 reps')
  await page.getByLabel('Reps', { exact: true }).fill('8')
  await expect(preview).toContainText('2 × 8 reps')
  await page.getByText('Review sets').click()
  for (const [w, h, inset] of [
    [320, 568, 48],
    [360, 600, 34],
  ]) {
    await page.setViewportSize({ width: w, height: h })
    await page.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    const b = await page.getByRole('button', { name: 'Save feedback' }).boundingBox()
    expect(b!.y + b!.height).toBeLessThanOrEqual(h - inset + 1)
    expect(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
  }
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(scan.violations.map((v) => v.id)).toEqual([])
  await click(page, 'Save feedback')
  const log = (await saved(page)).history[0]
  expect(log.hardMoves).toEqual(['knee'])
  expect(log.difficult).toBeUndefined()
  await expect(page.locator('.set-report > div').filter({ hasText: 'Bodyweight squat' })).toContainText(
    '2 × 12 reps',
  )
})

test('extended cardio survives reload and updates only the repeated movement', async ({ page }) => {
  const data = fresh(day)
  Object.assign(data.profile, { configured: true, minutes: 20, build: 'lean' })
  const plan = planForDay(data, 'rush', day)
  data.active = advance(begin(plan), sequence(plan), 370)
  await load(page, data)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => document.documentElement.style.setProperty('--bottom', '48px'))
  await click(page, 'Resume workout')
  await click(page, 'Extend set by 5 seconds')
  expect((await saved(page)).active!.left).toBe(20)
  await page.reload()
  await click(page, 'Resume workout')
  await expect(page.getByRole('timer')).toHaveText('00:20')
  expect(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
  await click(page, 'Resume')
  await page.clock.runFor(305000)
  await click(page, 'Extend set by 5 seconds')
  await page.clock.runFor(540000)
  await expect(page.locator('.feedback-summary')).toContainText('20:10')
  await click(page, 'Just right')
  await expect(page.getByRole('region', { name: 'Next targets' })).toContainText('2 × 30s')
  await click(page, 'Save feedback')
  const latest = await saved(page)
  expect(latest.history[0].complete).toBe(true)
  expect(planForDay(latest, 'rush', shift(day, 1)).durations).toEqual([30, 25, 25, 25, 25])
})

test('a short timed hold can be logged and resumed without earning full credit', async ({ page }) => {
  const data = fresh(day)
  Object.assign(data.profile, { configured: true, minutes: 20 })
  Object.assign(data, assessmentPatch(data, day, { brace: 2, capacity: { kneel: 50 } }))
  const plan = planForDay(data, 'ignition', day)
  const stages = sequence(plan)
  let state = begin(plan)
  for (const stage of stages) {
    if (stage.move === 'kneel' && stage.set === 2) break
    state = stage.reps ? logSet(state, stages, stage.reps) : advance(state, stages, stage.seconds)
  }
  data.active = advance(state, stages, 17)
  await load(page, data)
  await click(page, 'Resume workout')
  await click(page, 'End hold and log elapsed time')
  expect((await saved(page)).active!.entries!.at(-1)).toMatchObject({
    move: 'kneel',
    held: 17,
    plannedSeconds: 30,
  })
  await page.reload()
  await click(page, 'Resume workout')
  await click(page, 'Finish')
  await click(page, 'Just right')
  const full = setCount(plan)
  const count = full - 1 + '/' + full + ' sets'
  await expect(page.locator('.feedback-summary')).toContainText(count)
  await expect(page.getByRole('region', { name: 'Next targets' })).toContainText('17s')
  await click(page, 'Save feedback')
  expect((await saved(page)).history[0].complete).toBe(false)
  await expect(page.locator('.scoreboard')).toContainText(count)
  await expect(page.locator('.xp-reward')).toHaveCount(0)
})
