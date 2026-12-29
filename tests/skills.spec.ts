import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { fresh, storageKey, type Data } from '../src/model'
import { localDay, shift } from '../src/dates'
import { advance, begin, finish, timedPlan, sequence, planForDay } from '../src/engine'
import { logSet } from '../src/strength'
import { readFileSync } from 'node:fs'
const cues: typeof import('../src/cues.json') = JSON.parse(
  readFileSync(new URL('../src/cues.json', import.meta.url), 'utf8'),
)

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
const nav = (p: Page, name: string) => p.getByRole('link', { name, exact: true }).click()
const read = (p: Page): Promise<Data> =>
  p.evaluate((k) => JSON.parse(localStorage.getItem(k)!), storageKey)

async function setup(p: Page, data = fresh()) {
  data.profile.configured = true
  await p.goto('/')
  await p.evaluate(([k, d]) => localStorage.setItem(k, d), [storageKey, JSON.stringify(data)])
  await p.reload()
}

test('unlock a skill only after confirmation, log practice, follow its trend and undo without changing XP', async ({
  page: p,
}) => {
  await setup(p)
  await nav(p, 'Skills')
  await expect(p.locator('.node')).toHaveCount(14)
  await click(p, 'Knee push-up, locked')
  await expect(p.getByRole('dialog')).toContainText('Mark Wall push-up comfortable first')
  await expect(p.getByText('Mark comfortable', { exact: true })).toHaveCount(0)
  await click(p, 'Back to skill tree')
  await click(p, 'Wall push-up, available')
  await p.getByLabel('Reps', { exact: true }).fill('8')
  await click(p, 'Mark comfortable')
  await expect(p.locator('.skill-count')).toContainText('1 / 14')
  await p.reload()
  await expect(p.getByRole('button', { name: 'Knee push-up, available' })).toBeVisible()
  await click(p, 'Wall push-up, comfortable')
  await p.getByLabel('Reps', { exact: true }).fill('11')
  await click(p, 'Save practice')
  await expect(p.getByRole('status')).toContainText('New personal record')
  await click(p, 'Personal records')
  await expect(p.locator('.record-row')).toContainText('11 reps')
  await p.locator('.record-row').first().click()
  await expect(p.locator('.record-chart svg[role=img]')).toHaveAccessibleName(
    /2 sets from 8 reps to 11 reps/,
  )
  await click(p, 'Close')
  await click(p, 'Wall push-up, comfortable')
  await click(p, 'Undo last practice')
  await click(p, 'Remove last practice')
  await click(p, 'Wall push-up, comfortable')
  await click(p, 'Undo milestone')
  await click(p, 'Remove milestone')
  await expect(p.locator('.skill-count')).toContainText('0 / 14')
  expect((await read(p)).history).toEqual([])
  await nav(p, 'Home')
  await expect(p.locator('.level-strip')).toContainText('0 / 100 XP')
})

test('workout levels stay separate from confirmed steps through reload and undo', async ({ page }) => {
  const data = fresh()
  const plan = timedPlan('ignition', { ...data.profile, level: 'Intermediate' }, 0)
  const full = advance(begin(plan), sequence(plan), 1500)
  Object.assign(
    data,
    finish(data, full, localDay(), 'right', '', undefined, [{ move: 'knee', reps: 8, unit: 'kg' }]),
  )
  await setup(page, data)
  await nav(page, 'Skills')
  const push = page.locator('.branch').first()
  await expect(push.locator('.branch-title')).toContainText('Training level 2 of 4')
  await expect(push.locator('.training-step')).toContainText('Knee push-up')
  await expect(push.locator('.training-step')).toContainText('8 reps')
  await expect(push.locator('[aria-current]')).toHaveCount(0)
  await expect(page.locator('.branch').nth(1)).toContainText('Not assessed')
  for (const level of [1, 2]) {
    await push.locator('.step-link').click()
    await expect(page.locator('.guide-level')).toContainText('Level ' + level + ' of 4')
    if (level === 2) {
      await expect(page.getByRole('button', { name: 'Mark comfortable' })).toBeDisabled()
      await page.getByLabel('Reps', { exact: true }).fill('8')
      await click(page, 'Comfortable')
      await expect(page.locator('.level-preview')).toContainText('2 × 4 reps')
    }
    await click(page, 'Mark comfortable')
  }
  await page.reload()
  await expect(push.locator('.branch-title')).toContainText('Level 2 of 4')
  await expect(push.locator('.confirmed-step')).toContainText('Knee push-up')
  await expect(push.locator('.step-link')).toContainText('Push-up')
  await push.locator('[aria-current=step]').click()
  await click(page, 'Undo milestone')
  await click(page, 'Remove milestone')
  await expect(push.locator('.branch-title')).toContainText('Level 1 of 4')
  await expect(push.locator('.training-step')).toContainText('Level 2')
  await expect(push.locator('.step-link')).toContainText('Knee push-up')
  expect((await read(page)).history).toEqual(data.history)
})

function readyForPushups() {
  const today = localDay()
  const data = fresh(today)
  data.practice = [
    { move: 'knee', unit: 'kg', day: shift(today, -6) },
    { move: 'wall', unit: 'kg', day: shift(today, -7) },
  ]
  for (const date of [shift(today, -4), shift(today, -2)]) {
    const plan = planForDay(data, 'ignition', date)
    let state = begin(plan)
    const stages = sequence(plan)
    for (const stage of stages) {
      state = stage.reps
        ? logSet(state, stages, stage.move === 'knee' ? 12 : stage.reps)
        : advance(state, stages, stage.seconds)
    }
    Object.assign(data, finish(data, state, date, 'right', ''))
  }
  return data
}

test('daily plan, accepted challenge and actual session follow the same independent level', async ({
  page,
}) => {
  const data = readyForPushups()
  await setup(page, data)
  await click(page, 'Start workout')
  await expect(page.locator('.practice-list')).toContainText('Knee push-up')
  await click(page, 'Close')
  await page.locator('.challenge-offer').filter({ hasText: 'Knee push-up' }).click()
  await expect(page.locator('.trial-intro')).toContainText('3 reps')
  await click(page, 'Accept challenge')
  await page.getByLabel('Reps completed').fill('3')
  await expect(page.getByRole('button', { name: 'Save result' })).toBeDisabled()
  await click(page, 'Comfortable')
  await expect(page.locator('.level-preview')).toContainText('1 × 2 reps')
  await expect(page.getByRole('button', { name: 'Save result' })).toBeDisabled()
  await page.getByLabel('I finished with control', { exact: false }).check()
  await click(page, 'Save result')
  await expect(page.locator('.challenge-offer').filter({ hasText: 'Knee push-up' })).toHaveCount(0)
  await page.reload()
  const stored = await read(page)
  expect(stored.practice?.[0]).toMatchObject({ move: 'push', reps: 3, challenge: true })
  expect(stored.history).toEqual(data.history)
  await click(page, 'Start workout')
  await expect(page.locator('.practice-list')).not.toContainText('Knee push-up')
  await expect(page.locator('.practice-list')).toContainText('Push-up')
  await click(page, 'Start session')
  await expect
    .poll(async () => (await read(page)).active?.plan.exercises)
    .toEqual(['sit', 'push', 'squeeze'])
  expect((await read(page)).active!.plan.targets![1]).toMatchObject({ sets: 1, reps: 2 })
})

test('a level-up estimate sets the first workout but never inflates records or volume', async ({
  page,
}) => {
  const data = readyForPushups()
  await setup(page, data)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => document.documentElement.style.setProperty('--bottom', '48px'))
  await page.locator('.challenge-offer').filter({ hasText: 'Knee push-up' }).click()
  await click(page, 'Accept challenge')
  await page.getByLabel('Reps completed').fill('3')
  await click(page, 'At my limit')
  await expect(page.locator('.level-preview')).toContainText('1 × 1 rep')
  await click(page, 'Could do more')
  const field = page.getByLabel('Comfortable reps in one set', { exact: false })
  await field.fill('2')
  await page.getByLabel('I finished with control', { exact: false }).check()
  await expect(page.getByRole('button', { name: 'Save result' })).toBeDisabled()
  await field.fill('12')
  await expect(page.locator('.level-preview')).toContainText('2 × 7 reps')
  const confirmation = await page.locator('#trial-result .switch').boundingBox()
  const footer = await page.locator('.sheet-foot').boundingBox()
  expect(confirmation!.y + confirmation!.height).toBeLessThanOrEqual(footer!.y)
  for (const [width, height, inset] of [
    [320, 568, 48],
    [360, 600, 34],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    const bottom = await page.getByRole('button', { name: 'Save result' }).boundingBox()
    expect(bottom!.y + bottom!.height).toBeLessThanOrEqual(height - inset + 1)
    expect(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
  }
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(scan.violations.map((v) => v.id)).toEqual([])
  await click(page, 'Save result')
  await page.reload()
  const saved = await read(page)
  expect(saved.practice![0]).toMatchObject({
    move: 'push',
    reps: 3,
    challenge: true,
    promotion: { capacity: 12, effort: 'more', workouts: 2 },
  })
  expect(saved.practice!.slice(1)).toEqual(data.practice)
  expect(saved.history).toEqual(data.history)
  await nav(page, 'Skills')
  await expect(page.locator('.branch').first()).toContainText('Assessed capacity 12 reps')
  await nav(page, 'Progress')
  const volume = page.locator('section.volume')
  await volume.getByRole('button', { name: 'Today' }).click()
  await expect(volume.locator('.volume-list')).toContainText('3 reps')
  await nav(page, 'Home')
  await click(page, 'Start workout')
  await click(page, 'Start session')
  expect((await read(page)).active!.plan.targets![1]).toMatchObject({ sets: 2, reps: 7 })
})

test('a short phone can defer or miss a challenge and keep its current level offline', async ({
  page,
  context,
}) => {
  await setup(page, readyForPushups())
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await nav(page, 'Skills')
  const push = page.locator('.branch').first()
  for (const [width, height, inset] of [
    [320, 568, 34],
    [360, 600, 48],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    await push.locator('.challenge-offer').click()
    const foot = await page.locator('.sheet-foot button').boundingBox()
    expect(foot!.y + foot!.height).toBeLessThanOrEqual(height - inset + 1)
    if (width === 320) {
      await click(page, 'Maybe later')
      await push.locator('.challenge-offer').click()
    }
    await click(page, 'Accept challenge')
    const title = await page.locator('.sheet-title').boundingBox()
    await expect
      .poll(async () => (await page.locator('#trial-result').boundingBox())?.y)
      .toBeGreaterThanOrEqual(title!.y + title!.height)
    if (width === 320) await click(page, 'Close')
    else {
      await page.getByLabel('Reps completed').fill('2')
      await click(page, 'Keep current level')
    }
  }
  await page.reload()
  await expect(push).toContainText('Level 2 of 4')
  await expect(push).toContainText('another day to retry')
  await expect(push.locator('.challenge-offer')).toHaveCount(0)
  expect((await read(page)).practice).toHaveLength(2)
})

test('a challenge pain report pauses training without advancing or losing the journal', async ({
  page,
}) => {
  const data = readyForPushups()
  await setup(page, data)
  await nav(page, 'Skills')
  await click(page, 'Push-up, challenge ready')
  await click(page, 'Accept challenge')
  await click(page, 'I felt pain')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Training paused')
  await click(page, 'Keep plan paused')
  await page.reload()
  await expect(page.locator('.challenge-offer')).toHaveCount(0)
  const saved = await read(page)
  expect(saved.hold).toBe(true)
  expect(saved.history).toEqual(data.history)
  expect(saved.practice).toEqual(data.practice)
})

test('bar, holds, movement restrictions, skill artwork and new demos are usable offline on short phones', async ({
  page: p,
  context,
}) => {
  const data = fresh()
  data.profile.gentle = true
  data.profile.upper = 0
  await setup(p, data)
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await p.reload()
  await nav(p, 'Skills')
  await click(p, 'Chair stand, locked')
  await expect(p.locator('.skill-status')).toContainText('avoids squats')
  await click(p, 'Close')
  await click(p, 'Assisted hang, locked')
  await expect(p.locator('.skill-status')).toContainText('fixed pull-up bar')
  await click(p, 'Close')
  await p.getByLabel('I have a fixed pull-up bar').check()
  await p.reload()
  for (const [width, height, inset] of [
    [320, 568, 34],
    [360, 600, 48],
  ]) {
    await p.setViewportSize({ width, height })
    await p.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    await p.locator('.evolution-hero').click()
    await p.locator('.wardrobe-list button').last().click()
    await expect(p.locator('.reveal img')).toHaveJSProperty('complete', true)
    expect(
      await p.locator('.reveal img').evaluate((img) => (img as HTMLImageElement).naturalWidth),
    ).toBeGreaterThan(400)
    await expect(p.locator('.reveal')).toContainText('Unlocks at level 25')
    await click(p, 'Close')
    await click(p, 'Assisted hang, available')
    await expect(p.locator('video')).toHaveAttribute('src', '/demos/hang.mp4')
    await p.getByLabel('Seconds held').fill('10')
    const foot = await p.locator('.sheet-foot button').boundingBox()
    expect(foot!.y + foot!.height).toBeLessThanOrEqual(height - inset + 1)
    expect(await p.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
    if (width === 320) await click(p, 'Close')
    else await click(p, 'Mark comfortable')
  }
  await expect(p.getByRole('button', { name: 'Negative pull-up, available' })).toBeVisible()
  await nav(p, 'Progress')
  await expect(p.locator('.record-row')).toContainText('10s')
})

test('new rank equips the correct portrait, older looks pin, locked looks preview and the profile survives backup', async ({
  page: p,
}) => {
  const day = localDay()
  const data = fresh(day)
  data.profile.build = 'lean'
  data.profile.style = 1
  data.practice = [{ move: 'wall', day, unit: 'kg', reps: 8 }]
  data.bar = true
  const plan = timedPlan('ignition', data.profile, 0)
  const full = advance(begin(plan), sequence(plan), 1500)
  for (const offset of [-4, -3, -2])
    Object.assign(data, finish(data, full, shift(day, offset), 'right', ''))
  data.active = full
  await setup(p, data)
  await click(p, 'Give feedback')
  await click(p, 'Just right')
  await click(p, 'Save feedback')
  await expect(p.locator('.xp-reward')).toContainText('Training kit unlocked')
  await click(p, 'Done')
  await expect(p.locator('.avatar img')).toHaveAttribute('src', '/evolution/lean1-D.webp')
  await expect(p.locator('.hero-art')).toHaveAttribute('src', '/evolution/lean1-D.webp')
  await nav(p, 'Skills')
  await p.locator('.evolution-hero').click()
  await click(p, 'Preview rank S · Eclipse')
  await expect(p.getByText('Equip Eclipse')).toHaveCount(0)
  await click(p, 'Preview rank E · Starter')
  await click(p, 'Equip Starter')
  await p.reload()
  await expect(p.locator('.avatar img')).toHaveAttribute('src', '/art/lean1-avatar.webp')
  await nav(p, 'Home')
  await expect(p.locator('.hero-art')).toHaveAttribute('src', '/art/awakening-lean1.webp')
  await nav(p, 'Skills')
  const snapshot = await read(p)
  expect(snapshot.outfit).toBe('E')
  await click(p, 'Profile and settings')
  const download = p.waitForEvent('download')
  await click(p, 'Export backup')
  const path = await (await download).path()
  await click(p, 'Delete data')
  await click(p, 'Delete all data')
  await click(p, 'Import backup')
  await p.locator('input[type=file]').setInputFiles(path)
  await click(p, 'Restore backup')
  await expect.poll(() => read(p)).toEqual(snapshot)
  await nav(p, 'Skills')
  await p.locator('.evolution-hero').click()
  await p.getByLabel('Auto-equip new ranks').check()
  await click(p, 'Done')
  await expect(p.locator('.avatar img')).toHaveAttribute('src', '/evolution/lean1-D.webp')
})

test('matching timed sets celebrate only a real record and the chart reopens after reload', async ({
  page: p,
}) => {
  const data = fresh()
  data.profile.dumbbells = true
  const plan = timedPlan('forge', data.profile, 0)
  const full = advance(begin(plan), sequence(plan), 1500)
  Object.assign(
    data,
    finish(data, full, shift(localDay(), -1), 'right', '', undefined, [
      { move: 'row', reps: 8, load: 5, unit: 'kg' },
    ]),
  )
  data.active = full
  await setup(p, data)
  await click(p, 'Give feedback')
  await click(p, 'Just right')
  await p.getByText('Record reps and weight').click()
  await p.getByLabel('Dumbbell row reps').fill('11')
  await p.getByLabel('Dumbbell row load').fill('5')
  await click(p, 'Save feedback')
  await expect(p.locator('.new-best')).toContainText('8 reps → 11 reps · 5 kg · 25s interval')
  await p.locator('.new-best').click()
  await expect(p.locator('.record-chart')).toHaveCount(1)
  await click(p, 'Close')
  await p.reload()
  await nav(p, 'Progress')
  await p.locator('.record-row').first().click()
  await expect(p.locator('.record-chart')).toContainText('11 reps')
  await click(p, 'Back')
  await expect(p.locator('.record-stats div').last()).toContainText('1New bests')
})

test('one real Web Audio cue per action, no autoplay and persistent mute even without a network', async ({
  page: p,
  context,
}) => {
  await p.addInitScript(() => {
    const events: number[][] = []
    Object.assign(window, { soundEvents: events })
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
      events.push([offset!, duration!])
      return start.call(this, when, offset, duration)
    }
  })
  const played = () => p.evaluate(() => (window as Window & { soundEvents?: number[][] }).soundEvents)
  const expected: number[][] = []
  const heard = async (name: keyof typeof cues) => {
    expected.push(cues[name])
    await expect.poll(played).toEqual(expected)
  }
  await p.goto('/')
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await p.reload()
  expect(await played()).toEqual([])
  await click(p, 'Athletic Strength & agility')
  await heard('select')
  await click(p, 'Switch artwork')
  await heard('tap')
  await click(p, 'Explore first')
  await heard('page')
  await nav(p, 'Skills')
  await heard('page')
  await click(p, 'Wall push-up, available')
  await heard('open')
  await p.keyboard.press('Escape')
  await heard('close')
  await click(p, 'Wall push-up, available')
  await heard('open')
  await p.getByLabel('Reps', { exact: true }).fill('0')
  await click(p, 'Mark comfortable')
  await heard('error')
  await p.getByLabel('Reps', { exact: true }).fill('5')
  await click(p, 'Mark comfortable')
  await heard('award')
  await click(p, 'Wall push-up, comfortable')
  await heard('open')
  await p.getByLabel('Reps', { exact: true }).fill('4')
  await click(p, 'Save practice')
  await heard('save')
  await click(p, 'Profile and settings')
  await heard('open')
  await p.getByLabel('Sound effects', { exact: true }).fill('25')
  await heard('select')
  await click(p, 'Close')
  await heard('close')
  await click(p, 'Mute sound effects')
  await nav(p, 'Progress')
  await p.locator('.level-strip').click()
  await click(p, 'Close')
  expect(await played()).toEqual(expected)
  await p.reload()
  await expect(p.getByRole('dialog')).toHaveAccessibleName('Personalize your plan')
  expect(await played()).toEqual([])
  await click(p, 'Close')
  await click(p, 'Profile and settings')
  await expect(p.getByText('Muted', { exact: true })).toBeVisible()
  expect(await played()).toEqual([])
  await p.getByRole('dialog').getByRole('button', { name: 'Enable sound effects' }).click()
  await expect(p.getByLabel('Sound effects', { exact: true })).toHaveValue('25')
  await expect.poll(played).toEqual([cues.select])
})

test('selecting a different resistance opens that exact chart and keeps weight units distinct', async ({
  page,
}) => {
  const data = fresh()
  data.profile.dumbbells = true
  const plan = timedPlan('forge', data.profile, 0)
  const full = advance(begin(plan), sequence(plan), 1500)
  for (const [load, unit] of [
    [5, 'kg'],
    [11, 'lb'],
    [11.1, 'lb'],
  ] as const) {
    Object.assign(
      data,
      finish(data, full, localDay(), 'right', '', undefined, [{ move: 'row', unit, load, reps: 8 }]),
    )
  }
  await setup(page, data)
  await nav(page, 'Skills')
  await click(page, 'Personal records')
  await expect(page.locator('.record-row')).toHaveCount(3)
  await page.locator('.record-row').filter({ hasText: '11.1 lb' }).click()
  await expect(page.locator('.record-chart').first()).toContainText('11.1 lb')
  await click(page, 'Back')
  await page.locator('.record-row').filter({ hasText: '8 reps ·' }).click()
  await expect(page.locator('.record-chart').first()).toContainText('Heaviest')
  await expect(page.locator('.record-chart').first()).toContainText('5.03 kg')
  await page.locator('.record-chart').first().locator('summary').click()
  await expect(page.locator('.record-chart').first().locator('details')).toContainText('5 kg')
})

test('sound preferences sync across tabs and controls remain usable without Web Audio', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => Object.defineProperty(window, 'AudioContext', { value: undefined }))
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await setup(page)
  const other = await context.newPage()
  await other.goto('/')
  await click(other, 'Mute sound effects')
  await expect(page.getByRole('button', { name: 'Enable sound effects' })).toBeVisible()
  await click(page, 'Enable sound effects')
  await expect(other.getByRole('button', { name: 'Mute sound effects' })).toBeVisible()
  await nav(page, 'Skills')
  await click(page, 'Wall push-up, available')
  await click(page, 'Mark comfortable')
  await nav(other, 'Skills')
  await expect(other.getByRole('button', { name: 'Knee push-up, available' })).toBeVisible()
  expect(errors).toEqual([])
})
