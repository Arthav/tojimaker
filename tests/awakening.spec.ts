import { expect, test, type Page } from '@playwright/test'
import { shift } from '../src/dates'
import { advance, begin, finish, timedPlan, sequence } from '../src/engine'
import { fresh, storageKey } from '../src/model'
import { continueThrough, toSchedule } from './setup'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('the selected athlete carries through setup, reload and the daily quest offline', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  const choice = button(page, 'Power Muscle & strength')
  await expect(button(page, 'Continue')).toBeDisabled()
  await expect(choice.locator('img')).toHaveAttribute('src', '/art/awakening-power0.webp')
  await button(page, 'Switch artwork').click()
  await choice.click()
  const portrait = '/art/awakening-power1.webp'
  await expect(choice.locator('img')).toHaveAttribute('src', portrait)
  await expect(page.locator('.intro')).toHaveAttribute('data-build', 'power')
  expect(await page.locator('.intro').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(
    0,
  )
  await continueThrough(page, 'Target build')
  await page.reload()
  await expect(page.locator('.setup-art img')).toHaveAttribute('src', portrait)
  await continueThrough(page, ...toSchedule.slice(1))
  await button(page, 'Preview plan').click()
  await button(page, 'Skip assessment').click()
  await button(page, 'Save my plan').click()
  await expect(page.locator('.hero-art')).toHaveAttribute('src', portrait)
  await expect(page.locator('.hero')).toContainText('Earn +100 XP')
  await expect
    .poll(() => page.locator('.hero-art').evaluate((e: HTMLImageElement) => e.naturalWidth))
    .toBeGreaterThan(0)
  await page.reload()
  await expect(page.locator('.hero-art')).toHaveAttribute('src', portrait)
  await expect(button(page, 'Start workout')).toBeInViewport()
})

test('a returning player sees their equipped look, current XP and no reward offer on hold', async ({
  page,
}) => {
  const data = fresh()
  data.profile.configured = true
  data.hold = true
  data.walks = { [data.profile.anchor]: 10 }
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [storageKey, JSON.stringify(data)],
  )
  await page.goto('/')
  await expect(page.locator('.hero-art')).toHaveAttribute('src', '/art/awakening-athletic0.webp')
  await expect(page.locator('.hero')).toContainText('Training on hold')
  await expect(page.locator('.quest-reward')).toHaveCount(0)
  await expect(page.locator('.level-strip')).toBeInViewport()
  await expect(page.locator('.level-strip')).toContainText('20 / 100 XP')
  await button(page, 'Review plan').click()
  await expect(button(page, 'Keep plan paused')).toBeVisible()
})

test('the third training day previews the bonus without awarding it early', async ({ page }) => {
  const data = fresh()
  data.profile.configured = true
  const plan = timedPlan('ignition', data.profile, 0)
  const full = advance(begin(plan), sequence(plan), 1500)
  for (const offset of [-4, -2]) {
    Object.assign(data, finish(data, full, shift(data.profile.anchor, offset), 'right', ''))
  }
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [storageKey, JSON.stringify(data)],
  )
  await page.goto('/')
  await expect(page.locator('.quest-reward')).toHaveText('Earn +150 XP')
  await expect(page.locator('.level-strip')).toContainText('100 / 125 XP')
  await button(page, 'Show Cardio Rush').click()
  await expect(page.locator('.quest-reward')).toHaveCount(0)
  await button(page, 'Show Full Body Ignition').click()
  await expect(page.locator('.quest-reward')).toHaveText('Earn +150 XP')
  await page.locator('.level-strip').click()
  await expect(page.locator('.xp-status')).toContainText('200 XP')
})

test('all six athletes keep their eyes inside the selection frame on short phones and desktop', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const controls = page.getByRole('group', { name: 'Target build' })
  for (const [width, height, inset] of [
    [320, 568, 34],
    [360, 600, 48],
    [620, 760, 34],
    [1440, 900, 0],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate((n) => document.documentElement.style.setProperty('--bottom', n + 'px'), inset)
    for (let style = 0; style < 2; style++) {
      await expect(controls.getByRole('button')).toHaveCount(3)
      const visible = await controls.locator('.player-art').evaluateAll(async (art) =>
        Promise.all(
          art.map(async (el) => {
            await el.querySelector('img')!.decode()
            const frame = el.getBoundingClientRect()
            const flare = el.querySelector('path')!.getBoundingClientRect()
            const x = flare.x + flare.width / 2
            const y = flare.y + flare.height / 2
            return x > frame.left && x < frame.right && y > frame.top + 12 && y < frame.bottom - 12
          }),
        ),
      )
      expect(visible, 'Eye line at ' + width).toEqual([true, true, true])
      await button(page, 'Switch artwork').tap()
    }
    await expect(controls).toBeInViewport({ ratio: 1 })
    const action = (await button(page, 'Continue').boundingBox())!
    expect(action.y + action.height).toBeLessThanOrEqual(height - inset - 6)
  }
  await button(page, 'Lean Cardio & endurance').tap()
  await button(page, 'Continue').tap()
  await expect(page.getByRole('group', { name: 'Current ability' })).toBeVisible()
})
