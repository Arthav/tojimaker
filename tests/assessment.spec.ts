import { test, expect, type Page } from '@playwright/test'
import { continueThrough, toSchedule, toSessionLength } from './setup'
import { fresh, storageKey, type Data } from '../src/model'
import { localDay } from '../src/dates'
import { assessmentPatch } from '../src/assessment'
import { skillTree } from '../src/progression'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => button(p, name).click()
const read = (p: Page): Promise<Data> =>
  p.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey)
const testMove = (p: Page, move: string) => expect(p.locator('.assess-heading h3')).toHaveText(move)

async function setup(p: Page) {
  await p.goto('/')
  await click(p, 'Athletic Strength & agility')
  await continueThrough(p, ...toSchedule)
  await click(p, '20 min')
  await click(p, 'Preview plan')
  await expect(p.getByRole('dialog')).toHaveAccessibleName('Fitness assessment')
}

test('first visit tests all paths, stages a retake, and launches the exact reviewed workout', async ({
  page: p,
}) => {
  await setup(p)
  await p.getByLabel('I have a fixed pull-up bar').check()
  await click(p, 'Start assessment')
  for (const name of ['Wall push-up', 'Knee push-up']) {
    await testMove(p, name)
    await click(p, 'Comfortable')
  }
  await testMove(p, 'Push-up')
  await click(p, 'Too hard')
  await testMove(p, 'Chair stand')
  await click(p, 'Skip squats')
  await testMove(p, 'Wall plank')
  await click(p, 'Comfortable')
  await click(p, 'Comfortable')
  await testMove(p, 'Forearm plank')
  await click(p, 'Keep level 2 without trying this step')
  await testMove(p, 'Assisted hang')
  await click(p, 'Comfortable')
  await testMove(p, 'Negative pull-up')
  await click(p, 'Too hard')
  await expect(p.locator('.assess-paths')).toContainText('Skipped')
  await click(p, 'Retake squats')
  for (let n = 0; n < 3; n++) await click(p, 'Comfortable')
  await expect(p.locator('.assess-paths')).toContainText('Tempo squat')
  await click(p, 'Use these levels')
  const moves = ['Tempo squat', 'Knee push-up', 'Easy march', 'Assisted hang', 'Knee plank']
  const names = p.locator('.first-quest .quest-moves > div > span')
  await expect(names).toHaveText(moves)
  expect((await read(p)).practice).toBeUndefined()
  await p.reload()
  await expect(names).toHaveText(moves)
  await click(p, 'Save my plan')
  await click(p, 'Start workout')
  await expect(p.locator('.practice-list > .drill > span')).toHaveText(moves)
  await click(p, 'Start session')
  await expect
    .poll(async () => (await read(p)).active?.plan.exercises)
    .toEqual(['pulse', 'knee', 'march', 'hang', 'kneel'])
  const saved = await read(p)
  expect(saved.active!.plan.targets![1].reps).toBe(3)
  expect(saved.active!.plan.targets![4].seconds).toBe(10)
  expect(saved.history).toHaveLength(0)
  expect(saved.bar).toBe(true)
})

test('comfortable capacity persists through review and drives the first mixed circuit', async ({
  page: p,
}) => {
  await setup(p)
  await click(p, 'Start assessment')
  await click(p, 'Comfortable')
  await click(p, 'Comfortable')
  await click(p, 'Too hard')
  await click(p, 'Comfortable')
  await click(p, 'Too hard')
  await click(p, 'Comfortable')
  await click(p, 'Too hard')
  const knee = p.getByLabel('Knee push-up comfortable reps', { exact: true })
  for (const value of ['0', '2', '3.5', '1000', '1e2']) {
    await knee.fill(value)
    await expect(button(p, 'Use these levels')).toBeDisabled()
  }
  await knee.fill('20')
  await p.getByLabel('Chair stand comfortable reps').fill('5')
  await p.getByLabel('Wall plank comfortable seconds').fill('50')
  await click(p, 'Use these levels')
  await p.reload()
  await expect(p.locator('.first-quest')).toContainText('2 × 12 reps')
  await expect(p.locator('.first-quest')).toContainText('1 × 3 reps')
  await expect(p.locator('.first-quest')).toContainText('2 × 30s')
  await click(p, 'Review fitness assessment')
  await expect(knee).toHaveValue('20')
  await click(p, 'Retake core')
  await click(p, 'Comfortable')
  await click(p, 'Too hard')
  await expect(knee).toHaveValue('20')
  await expect(p.getByLabel('Wall plank comfortable seconds')).toHaveValue('')
  await p.getByLabel('Wall plank comfortable seconds').fill('50')
  await click(p, 'Use these levels')
  await click(p, 'Save my plan')
  await click(p, 'Start workout')
  await expect(p.locator('.practice-list')).toContainText('2 × 12 reps')
  await click(p, 'Start session')
  await p.reload()
  const saved = await read(p)
  expect(saved.practice?.find((e) => e.move === 'knee')?.assessment?.capacity).toBe(20)
  expect(saved.active?.plan.targets?.[1]).toMatchObject({ sets: 2, reps: 12 })
  expect(saved.active?.plan.targets?.[0]).toMatchObject({ sets: 1, reps: 3 })
  expect(saved.active?.plan.targets?.[4]).toMatchObject({ sets: 2, seconds: 30 })
})

test('quick setup respects limits, skips individual activities and clears short phone insets offline', async ({
  page: p,
  context,
}) => {
  await p.goto('/')
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await click(p, 'Explore first')
  await click(p, 'Set up & start')
  await continueThrough(p, ...toSessionLength.slice(0, 2))
  await p.getByLabel('Standing exercises only').check()
  await p.getByLabel('Avoid squats and lunges').check()
  await click(p, 'Continue')
  await click(p, 'Review session')
  await expect(p.locator('.assess-paths')).toContainText('Outside your plan')
  await click(p, 'Start assessment')
  await testMove(p, 'Wall push-up')
  for (const [width, height, inset] of [
    [320, 568, 34],
    [360, 600, 48],
  ]) {
    await p.setViewportSize({ width, height })
    await p.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    await expect(p.locator('video')).toHaveJSProperty('muted', true)
    expect(await p.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
    const skip = await button(p, 'Skip push-ups').boundingBox()
    expect(skip!.y + skip!.height).toBeLessThanOrEqual(height - inset + 1)
  }
  await click(p, 'Comfortable')
  await testMove(p, 'Wall plank')
  await click(p, 'Skip core')
  await click(p, 'Use these levels')
  await expect(p.getByRole('dialog')).toHaveAccessibleName('Before you start')
  expect((await read(p)).practice?.map((s) => s.move)).toEqual(['wall'])
})

test('retaking a single assessment can lower its level without touching the others or earlier records', async ({
  page: p,
}) => {
  const data = fresh()
  data.profile.configured = true
  Object.assign(data, assessmentPatch(data, localDay(), { wall: 3, sit: 2, brace: 1 }))
  await p.goto('/')
  await p.evaluate(
    ([key, input]) => localStorage.setItem(key, input),
    [storageKey, JSON.stringify(data)],
  )
  await p.reload()
  await p.getByRole('link', { name: 'Skills' }).click()
  await click(p, 'Retake push-ups assessment')
  await click(p, 'Start assessment')
  await click(p, 'Skip push-ups')
  expect((await read(p)).practice).toEqual(data.practice)
  await click(p, 'Retake push-ups assessment')
  await click(p, 'Start assessment')
  await click(p, 'Comfortable')
  await click(p, 'Too hard')
  await click(p, 'Use these levels')
  await p.reload()
  const saved = await read(p)
  expect(saved.practice!.slice(1)).toEqual(data.practice)
  expect(skillTree(saved, localDay()).map((b) => b.current?.move)).toEqual([
    'wall',
    'squat',
    'brace',
    undefined,
  ])
  await p.getByRole('link', { name: 'Home', exact: true }).click()
  await click(p, 'Start workout')
  await expect(p.locator('.practice-list')).toContainText('Wall push-up')
})

test('upper body substitutes never bring back a failed first step', async ({ page: p }) => {
  await p.goto('/')
  await click(p, 'Athletic Strength & agility')
  await continueThrough(p, ...toSchedule.slice(0, 2))
  await click(p, 'Upper body')
  await continueThrough(p, ...toSchedule.slice(2))
  await click(p, '20 min')
  await click(p, 'Preview plan')
  await click(p, 'Start assessment')
  await click(p, 'Too hard')
  await click(p, 'Skip squats')
  await click(p, 'Too hard')
  await expect(p.getByText('Use an alternative', { exact: true })).toHaveCount(2)
  await click(p, 'Use these levels')
  await expect(p.locator('.first-quest')).toContainText('Shoulder rolls')
  await click(p, 'Save my plan')
  await click(p, 'Start workout')
  await click(p, 'Start session')
  await expect
    .poll(async () => (await read(p)).active?.plan.exercises)
    .toEqual(['slide', 'squeeze', 'box', 'roll', 'reach'])
})

test('a pain report during onboarding stops the trial and pauses training', async ({ page: p }) => {
  await setup(p)
  await click(p, 'Start assessment')
  await click(p, 'I felt pain')
  await expect(p.getByRole('dialog')).toHaveAccessibleName('Training paused')
  const data = await read(p)
  expect(data.hold).toBe(true)
  expect(data.practice).toBeUndefined()
  expect(data.active).toBeNull()
})
