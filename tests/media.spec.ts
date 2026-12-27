import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

test('a cold load shows the launch screen before the app bundle arrives', async ({ page }) => {
  let release!: () => void
  const hold = new Promise<void>((r) => (release = r))
  await page.route(/\/assets\/.*\.(js|css)$/, async (r) => {
    await hold
    await r.continue()
  })
  try {
    await page.goto('/', { waitUntil: 'commit' })
    await expect(page.locator('#boot')).toBeVisible()
    await expect(page.locator('#boot')).toContainText('TojiMaker')
  } finally {
    release()
  }
  await expect(page.locator('.setup-builds')).toBeVisible()
  await expect(page.locator('#boot')).toHaveCount(0)
})

test('portraits and a distinct exercise preview stay visible when posters and video stall', async ({
  page,
}) => {
  const demos = new Set<string>()
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/demos/')) demos.add(path)
  })
  let release!: () => void
  const hold = new Promise<void>((r) => (release = r))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route(/\.(webp|mp4)$/, async (route) => {
    await hold
    await route.continue()
  })
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const portraits = page.locator('.build-pick img')
    await expect(portraits).toHaveCount(3)
    const urls = await portraits.evaluateAll((els) =>
      els.map((img) => getComputedStyle(img).backgroundImage),
    )
    expect(new Set(urls).size).toBe(3)
    expect(urls.every((url) => url.includes('data:image/webp'))).toBe(true)
    await page.getByRole('button', { name: 'Explore first' }).click()
    await page.getByRole('button', { name: 'Exercise guide' }).click()
    await expect(page.locator('.drill-grid img')).toHaveCount(40)
    await expect(page.locator('.drill-grid img').first()).toHaveAttribute('src', /^data:image\/webp/)
    expect(demos.size).toBe(0)
    await page.getByRole('button', { name: 'Wall push-up', exact: true }).click()
    await expect(page.locator('.frame .film-poster')).toBeVisible()
    await expect(page.locator('.frame .film-poster')).toHaveCSS('background-image', /data:image\/webp/)
    await expect(page.getByText('Loading demo')).toBeVisible()
    await expect(page.getByText('Form check', { exact: true })).toBeVisible()
    await expect.poll(() => [...demos].sort()).toEqual(['/demos/wall.mp4', '/demos/wall.webp'])
  } finally {
    release()
  }
  await expect(page.getByRole('button', { name: 'Pause demo' })).toBeVisible()
  await expect(page.locator('.film-poster')).toBeHidden()
})

test('a failed clip is retryable without leaving the movement or restarting the workout', async ({
  page,
}) => {
  await page.route('**/demos/wall.webp', (r) => r.abort('failed'))
  await page.route('**/demos/wall.mp4', (r) => r.abort('failed'), { times: 1 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore first' }).click()
  await page.getByRole('button', { name: 'Exercise guide' }).click()
  await page.getByRole('button', { name: 'Wall push-up', exact: true }).click()
  await page.getByRole('button', { name: 'Play demo' }).click()
  await expect(page.locator('.film-poster')).toBeVisible()
  await expect(page.locator('.film-poster')).toHaveAttribute('src', /^data:image\/webp/)
  await page.getByRole('button', { name: 'Retry demo' }).click({ timeout: 3500 })
  await expect(page.getByRole('button', { name: 'Pause demo' })).toBeVisible()
  await expect(page.locator('video')).toHaveJSProperty('muted', true)
})
