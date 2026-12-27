import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { shift } from '../src/dates'
import { advance, begin, finish, timedPlan, sequence } from '../src/engine'
import { fresh, storageKey, type Data } from '../src/model'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const read = (page: Page): Promise<Data> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey)

function player(dates: number[] = []) {
  const data = fresh()
  data.profile.configured = true
  const plan = timedPlan('ignition', data.profile, 0)
  const full = advance(begin(plan), sequence(plan), 1800)
  for (const offset of dates) {
    Object.assign(data, finish(data, full, shift(data.profile.anchor, offset), 'right', ''))
  }
  data.active = full
  return data
}

async function loadPlayer(page: Page, data: Data) {
  await page.goto('/')
  await page.evaluate(([k, d]) => localStorage.setItem(k, d), [storageKey, JSON.stringify(data)])
  await page.reload()
}
async function rate(page: Page, data: Data, rating = 'Just right') {
  await loadPlayer(page, data)
  await button(page, 'Give feedback').click()
  await button(page, rating).click()
  await button(page, 'Save feedback').click()
}

test('level up reveals the real transition once and replay only restarts the visuals', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await rate(page, player())
  const reward = page.locator('.xp-reward')
  await expect(reward).toHaveAttribute('data-event', 'level')
  await expect(reward).toContainText('Level 1')
  await expect(reward).toContainText('Level 2')
  await expect(reward.locator('[role=progressbar]')).toHaveAttribute('aria-valuetext', '0 of 125 XP')
  await expect(reward.locator('.player-print img')).toHaveAttribute(
    'src',
    '/art/awakening-athletic0.webp',
  )
  const before = await read(page)
  expect(before.history).toHaveLength(1)
  await button(page, 'Replay celebration').tap()
  expect(
    await reward.evaluate((el) =>
      el.getAnimations({ subtree: true }).some((a) => (a as CSSAnimation).animationName === 'ascend'),
    ),
  ).toBe(true)
  expect(await read(page)).toEqual(before)
  await button(page, 'Done').click()
  await button(page, 'View summary').click()
  await expect(reward).toContainText('+100 XP')
  await expect(reward).not.toContainText('Level up')
  await expect(button(page, 'Replay celebration')).toHaveCount(0)
  await button(page, 'Done').click()
  expect(await read(page)).toEqual(before)
})

test('a rank unlock previews the new outfit without overwriting a pinned one', async ({ page }) => {
  const data = player([-6, -4, -2])
  data.profile.build = 'lean'
  data.profile.style = 1
  data.outfit = 'E'
  await rate(page, data)
  const reward = page.locator('.xp-reward')
  await expect(reward).toHaveAttribute('data-event', 'rank')
  await expect(reward).toContainText('Rank D')
  await expect(reward).toContainText('Training kit unlocked')
  await expect(reward.locator('.player-print img')).toHaveAttribute('src', '/evolution/lean1-D.webp')
  await expect(reward.locator('.previous-outfit')).toBeHidden()
  await expect(reward.locator('[role=progressbar]')).toHaveAttribute('aria-valuetext', '75 of 175 XP')
  expect(await reward.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
  await expect(button(page, 'Replay celebration')).toBeHidden()
  await button(page, 'Training kit unlocked').tap()
  await expect(button(page, 'Preview rank D · Training kit')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Equip Training kit')).toBeVisible()
  await button(page, 'Close').tap()
  expect((await read(page)).outfit).toBe('E')
  await expect(page.locator('.hero-art')).toHaveAttribute('src', '/art/awakening-lean1.webp')
})

test('a promotion changes outfits at the impact and replay starts in the original outfit', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await rate(page, player([-6, -4, -2]))
  const scene = page.locator('.victory-scene')
  const previous = scene.locator('.previous-outfit')
  await expect(previous).toHaveAttribute('src', '/art/awakening-athletic0.webp')
  await expect(scene.locator('.player-print img')).toHaveAttribute('src', '/evolution/athletic0-D.webp')
  const frame = async (ms: number) => {
    await scene.evaluate((element, time) => {
      for (const animation of element.getAnimations({ subtree: true })) {
        animation.pause()
        animation.currentTime = time
      }
    }, ms)
  }
  await frame(400)
  await expect(previous).toHaveCSS('opacity', '1')
  await frame(750)
  await expect(previous).toHaveCSS('opacity', '0')
  await button(page, 'Replay celebration').click()
  await frame(250)
  await expect(previous).toHaveCSS('opacity', '1')
  await button(page, 'Done').click()
  await expect(page.locator('.hero-art')).toHaveAttribute('src', '/evolution/athletic0-D.webp')
})

test('the promotion cue works offline, restarts on replay and respects mute', async ({
  page,
  context,
}) => {
  const { ascend } = JSON.parse(readFileSync(new URL('../src/cues.json', import.meta.url), 'utf8'))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript((offset) => {
    const events: string[] = []
    const promotions = new WeakSet<AudioBufferSourceNode>()
    Object.assign(window, { promotionEvents: events })
    const start = AudioBufferSourceNode.prototype.start
    const stop = AudioBufferSourceNode.prototype.stop
    AudioBufferSourceNode.prototype.start = function (when, at, duration) {
      if (at === offset) {
        promotions.add(this)
        events.push('start')
      }
      return start.call(this, when, at, duration)
    }
    AudioBufferSourceNode.prototype.stop = function (when) {
      if (promotions.has(this)) events.push('stop')
      return stop.call(this, when)
    }
  }, ascend[0])
  const events = () => page.evaluate(() => Reflect.get(window, 'promotionEvents'))
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await rate(page, player())
  await expect.poll(events).toEqual(['start'])
  await button(page, 'Replay celebration').click()
  await expect.poll(events).toEqual(['start', 'stop', 'start'])
  await button(page, 'Done').click()
  await button(page, 'View summary').click()
  await button(page, 'Done').click()
  expect(await events()).toEqual(['start', 'stop', 'start'])
  await button(page, 'Mute sound effects').click()
  await rate(page, player())
  await button(page, 'Replay celebration').click()
  await button(page, 'Done').click()
  expect(await events()).toEqual([])
})

test('ordinary wins and third-day bonus show the correct earned and remaining XP', async ({ page }) => {
  await rate(page, player([-1]))
  await expect(page.locator('.xp-reward')).toHaveAttribute('data-event', 'workout')
  await expect(page.locator('.xp-reward')).toContainText('+100 XP')
  await expect(page.locator('.xp-reward')).toContainText('25 XP to level 3')
  await button(page, 'Done').tap()
  await rate(page, player([-4, -2]))
  await expect(page.locator('.xp-reward')).toHaveAttribute('data-event', 'level')
  await expect(page.locator('.xp-reward')).toContainText('+150 XP')
  await expect(page.locator('.xp-reward')).toContainText('50 XP consistency bonus')
  await expect(page.locator('.xp-reward [role=progressbar]')).toHaveAttribute(
    'aria-valuetext',
    '125 of 150 XP',
  )
})

test('a repeat workout, partial or pain report cannot start a reward reveal', async ({ page }) => {
  await rate(page, player([0]))
  await expect(page.locator('.xp-reward')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toContainText('once per day')
  await button(page, 'Done').tap()
  const partial = player()
  partial.active!.endedEarly = true
  await rate(page, partial)
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Partial workout')
  await expect(page.locator('.xp-reward')).toHaveCount(0)
  await button(page, 'Done').tap()
  await rate(page, player(), 'Pain or discomfort')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Training paused')
  await expect(page.locator('.xp-reward')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toContainText('on hold')
})

test('results and bottom actions clear short phone navigation and remain accessible', async ({
  page,
}) => {
  await rate(page, player())
  const dialog = page.getByRole('dialog')
  for (const [width, height, inset] of [
    [320, 568, 34],
    [360, 600, 48],
    [390, 844, 34],
    [768, 1024, 0],
    [1440, 900, 0],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    await dialog.evaluate((el) => (el.scrollTop = 0))
    await expect(dialog).toBeVisible()
    const box = (await button(page, 'Done').boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(height - inset - 6)
    const label = (await page.locator('.xp-reward .victory-title').boundingBox())!
    expect(label.y + label.height).toBeLessThan(box.y)
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    await dialog.evaluate((el) => (el.scrollTop = el.scrollHeight))
    await expect(button(page, 'See progress')).toBeInViewport({ ratio: 1 })
  }
  const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(report.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
})

test('a walk crossing the level threshold uses the reveal but a time correction does not', async ({
  page,
}) => {
  const data = player()
  data.active = null
  data.walks = Object.fromEntries([-4, -3, -2, -1].map((o) => [shift(data.profile.anchor, o), 5]))
  await loadPlayer(page, data)
  const walk = async (duration: string) => {
    await page.locator('.walk-link').tap()
    await page.getByLabel('Total walking minutes for this date').fill(duration)
    await button(page, 'Save walking').tap()
  }
  await walk('8')
  await expect(page.locator('.xp-reward')).toHaveAttribute('data-event', 'level')
  await expect(page.locator('.xp-reward')).toContainText('+20 XP')
  await button(page, 'Done').tap()
  await walk('18')
  await expect(page.locator('.xp-reward')).toHaveCount(0)
  await expect(page.locator('.level-strip')).toContainText('0 / 125 XP')
})
