import { continueThrough, toSessionLength } from './setup'
import { expect, test, type Page } from '@playwright/test'
import { moves } from '../src/catalog'
import { weekNames, weekday } from '../src/dates'
import { clockKey, resumeClock, storageKey, type Data } from '../src/model'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => button(p, name).click()
async function snapshot(p: Page): Promise<Data> {
  const [journal, clock] = await p.evaluate(
    (keys) => keys.map((k) => localStorage.getItem(k)),
    [storageKey, clockKey],
  )
  const data: Data = JSON.parse(journal!)
  if (data.active) data.active = resumeClock(data.active, clock)
  return data
}
async function configure(p: Page, firstVisit = true) {
  await p.goto('/')
  await click(p, firstVisit ? 'Explore first' : 'Close')
  await click(p, 'Set up & start')
  await click(p, 'All plan settings')
  await continueThrough(p, 'Target build', ...toSessionLength)
  await click(p, '15 min')
}

test('all 48 illustrated loops play without a connection and support seeking and slow practice', async ({
  page,
  context,
}) => {
  test.setTimeout(120000)
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await click(page, 'Explore first')
  await click(page, 'Exercise guide')
  await expect(page.locator('.drill-grid button')).toHaveCount(48)
  const search = page.getByRole('searchbox')
  await search.fill('Glute bridge')
  await expect(page.locator('.drill-grid button')).toHaveCount(1)
  await search.clear()
  for (const [key, [name]] of Object.entries(moves)) {
    await click(page, name)
    const video = page.locator('video')
    await expect(video).toHaveAttribute('src', '/demos/' + key + '.mp4')
    await expect(video).toHaveAttribute('poster', '/demos/' + key + '.webp')
    await expect(button(page, 'Play demo')).toBeVisible()
    await click(page, 'Play demo')
    await page.waitForFunction(
      () => {
        const v = document.querySelector('video')
        return (
          v &&
          v.muted &&
          v.loop &&
          v.videoWidth === 840 &&
          v.videoHeight === 504 &&
          v.currentTime > 0 &&
          !v.paused
        )
      },
      null,
      { timeout: 5000 },
    )
    await expect(page.getByText('Form check', { exact: true })).toBeVisible()
    if (key === 'sit') {
      await click(page, '0.5× speed')
      await expect(video).toHaveJSProperty('playbackRate', 0.5)
      await click(page, 'Pause demo')
      await page.getByRole('slider').fill('600')
      await expect
        .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime / v.duration))
        .toBeCloseTo(0.6, 1)
      await click(page, 'Restart demo')
      await expect(button(page, 'Pause demo')).toBeVisible()
      const range = await page.evaluate(async () => {
        const res = await fetch('/demos/sit.mp4', { headers: { Range: 'bytes=100-299' } })
        return [res.status, (await res.arrayBuffer()).byteLength, res.headers.get('Content-Range')]
      })
      expect(range).toEqual([206, 200, expect.stringMatching(/^bytes 100-299\//)])
    }
    await click(page, 'Done practicing')
  }
  expect((await snapshot(page)).active).toBeNull()
})

test('a changed schedule requires consent to replace 30 minutes with optional recovery', async ({
  page,
}) => {
  await configure(page)
  const day = (await snapshot(page)).profile.anchor
  await click(page, '30 min')
  await continueThrough(page, 'Session length')
  await click(page, weekNames[weekday(day)])
  await continueThrough(page, 'Training days')
  await click(page, 'Review session')
  await click(page, 'Skip assessment')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Today is a rest day')
  await expect(button(page, 'Start 15 min recovery')).toBeVisible()
  expect((await snapshot(page)).active).toBeNull()
  await click(page, 'Keep rest day')
  await page.reload()
  const data = await snapshot(page)
  expect(data.profile.minutes).toBe(30)
  expect(data.active).toBeNull()
  expect(data.history).toHaveLength(0)
  expect(data.restDays?.[day]).toBe(true)
  await click(page, 'Optional recovery')
  await click(page, 'Start 15 min recovery')
  expect((await snapshot(page)).active?.plan.id).toBe('flow')
})

test('tapping through every stage earns no streak, interval boost or completion award', async ({
  page,
}) => {
  await configure(page)
  await continueThrough(page, 'Session length', 'Training days')
  await click(page, 'Review session')
  await click(page, 'Skip assessment')
  await click(page, 'Start session')
  await click(page, 'Pause workout')
  await click(page, 'Start now')
  for (let i = 0; i < 3; i++) await click(page, 'Skip')
  for (let i = 0; i < 6; i++) {
    await click(page, 'Skip set')
    if (i < 5) await click(page, 'Skip rest')
  }
  await click(page, 'Finish')
  await expect(page.getByText(/Partial session\./)).toBeVisible()
  await click(page, 'Too easy')
  await click(page, 'Save feedback')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Partial workout')
  await click(page, 'Done')
  await expect(button(page, 'Start workout')).toBeVisible()
  const data = await snapshot(page)
  expect(data.history[0]).toMatchObject({ complete: false, seconds: 0, workSeconds: 0 })
  expect(data.adjustment).toBe(0)
  await page.getByRole('link', { name: 'Progress', exact: true }).click()
  await expect(page.locator('.stats .meal strong')).toHaveText('0')
})

test('prep, pause to practice, rest preview, swaps and opt-in transition cues', async ({ page }) => {
  // Never send sound or vibration to physical devices during QA.
  await page.addInitScript(() => {
    const cues: string[] = []
    Object.defineProperty(window, 'testCues', { value: cues })
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        cancel: () => {},
        getVoices: () => [],
        speak: (u: SpeechSynthesisUtterance) => cues.push(u.text),
      },
    })
    Object.defineProperty(navigator, 'vibrate', {
      value: () => {
        cues.push('buzz')
        return true
      },
    })
  })
  await page.clock.install()
  await configure(page)
  await continueThrough(page, 'Session length', 'Training days')
  await click(page, 'Review session')
  await click(page, 'Skip assessment')
  await expect(page.locator('.practice-list button')).toHaveCount(10)
  await expect(page.locator('.practice-list > button')).toHaveCount(3)
  await page.locator('.practice-list > button').first().click()
  await click(page, 'Done practicing')
  expect((await snapshot(page)).active).toBeNull()
  await click(page, 'Voice off')
  await click(page, 'Vibration off')
  await click(page, 'Start session')
  await expect(page.getByRole('timer')).toHaveText('00:05')
  await page.clock.runFor(5200)
  await expect(page.locator('.over').last()).toContainText('Warm-up')
  await click(page, 'Pause workout')
  for (let i = 0; i < 3; i++) await click(page, 'Skip')
  await click(page, 'Resume')
  await page.clock.runFor(2700)
  await click(page, 'Form tips')
  const paused = await snapshot(page)
  await page.clock.runFor(9000)
  await click(page, 'Done practicing')
  await expect(button(page, 'Resume')).toBeVisible()
  expect((await snapshot(page)).active?.left).toBe(paused.active?.left)
  await click(page, 'Resume')
  await page.clock.runFor(26_000)
  expect((await snapshot(page)).active?.elapsed).toBeGreaterThan(paused.active!.elapsed)
  expect((await snapshot(page)).active?.index).toBe(paused.active!.index)
  await click(page, 'Log set')
  await expect(page.locator('.clock-row h3')).toHaveText('Rest')
  await expect(page.locator('.clock-row .over')).toHaveText('Up next · Wall push-up')
  await expect(page.locator('video')).toHaveAttribute('src', '/demos/wall.mp4')
  await click(page, 'Swap')
  await expect(page.locator('.drill').first()).toBeInViewport()
  await page.locator('.drill').first().click()
  await expect(button(page, 'Resume')).toBeVisible()
  expect((await snapshot(page)).active?.plan.exercises[1]).toBe('slide')
  await click(page, 'Skip rest')
  await expect(page.locator('video')).toHaveAttribute('src', '/demos/slide.mp4')
  const cues = await page.evaluate(() => Reflect.get(window, 'testCues'))
  expect(cues).toEqual(
    expect.arrayContaining(['buzz', 'Get ready for Easy march', 'Rest. Up next, Wall push-up']),
  )
  await page.reload()
  await click(page, 'Resume workout')
  await expect(button(page, 'Voice off')).toBeVisible()
  await expect(button(page, 'Vibration off')).toBeVisible()
  await expect(page.locator('video')).toHaveAttribute('src', '/demos/slide.mp4')
})

test('walks, lighter sets, program length and movement feedback survive reload', async ({ page }) => {
  await page.goto('/')
  await click(page, 'Explore first')
  await page.locator('.walk-link').click()
  await click(page, '60 min')
  await page.getByLabel('Total walking minutes for this date').fill('13')
  await click(page, 'Save walking')
  await configure(page, false)
  await continueThrough(page, 'Session length', 'Training days')
  await click(page, '8 weeks')
  await click(page, 'Review session')
  await click(page, 'Skip assessment')
  await click(page, 'Lighter')
  await page.getByRole('dialog').getByRole('button', { name: 'Training safety' }).click()
  await click(page, 'Back')
  await expect(page.locator('.ready')).toContainText('2 rounds')
  await expect(page.locator('.practice-list > button').first()).toContainText('6 reps')
  await click(page, 'Start session')
  await click(page, 'Start now')
  for (let i = 0; i < 3; i++) await click(page, 'Skip')
  await page.getByLabel('Reps completed').fill('8')
  await click(page, 'Log set')
  await click(page, 'End workout')
  await click(page, 'Finish & give feedback')
  await click(page, 'Too hard')
  await page.getByRole('combobox').selectOption('sit')
  await page.getByText('Review sets').click()
  await expect(page.getByText(/Chair stand, Set 1, 8 reps/)).toBeVisible()
  await click(page, 'Save feedback')
  await expect(page.getByText(/Set 1, 8 reps/)).toBeVisible()
  await click(page, 'Done')
  await page.reload()
  await expect(page.locator('.walk-link')).toContainText('13 / 60 min')
  await expect(page.locator('.phase')).toContainText('Week 1 of 8')
  const data = await snapshot(page)
  expect(data.history[0].sets).toEqual([{ move: 'sit', unit: 'kg', reps: 8, slot: 0, set: 1 }])
  expect(data.adjustment).toBe(0)
  await click(page, 'Start workout')
  await expect(page.locator('.practice-list')).not.toContainText('Chair stand')
  await click(page, 'Edit plan')
  await click(page, 'Restore Chair stand')
  await click(page, 'Continue')
  await click(page, 'Review session')
  await expect(page.locator('.practice-list')).toContainText('Chair stand')
  await click(page, 'Rest')
  await click(page, 'Take rest day')
  await expect(page.locator('.hero')).toContainText('Recovery day')
  await click(page, 'Weekly plan')
  await expect(page.locator('.days .today')).toContainText('Recovery')
  await page.getByRole('link', { name: 'Progress', exact: true }).click()
  await expect(page.locator('.program-card')).toContainText('1 rest day logged')
})

test('the full 25 minute beginner session keeps its summary after another partial attempt', async ({
  page,
}) => {
  test.setTimeout(180000)
  await page.clock.install()
  await page.goto('/')
  await click(page, 'Explore first')
  await click(page, 'Change build')
  await click(page, 'Lean Cardio & endurance')
  await click(page, 'Set up & start')
  await continueThrough(page, ...toSessionLength)
  await click(page, '25 min')
  await click(page, 'Review session')
  await click(page, 'Skip assessment')
  await click(page, 'Start session')
  await page.clock.runFor(1505300)
  await expect(page.locator('.feedback-summary')).toContainText('25:00')
  await click(page, 'Just right')
  await click(page, 'Save feedback')
  await expect(page.locator('.scoreboard')).toContainText('06:15 main work')
  await click(page, 'Done')
  await click(page, 'View details')
  await click(page, 'Start workout')
  await click(page, 'Start session')
  await click(page, 'End workout')
  await click(page, 'Finish & give feedback')
  await click(page, 'Too easy')
  await click(page, 'Save feedback')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Partial workout')
  await click(page, 'Done')
  await page.reload()
  await click(page, 'View summary')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Workout complete')
  await expect(page.locator('.scoreboard')).toContainText('25:00 logged')
})
