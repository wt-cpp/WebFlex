import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', {name, exact: true})

test.beforeEach(async ({page}) => {
  await page.route('**/api/config',route=>route.fulfill({json:{sources:[]}}))
  await page.goto('/')
})

test('browse, filter, search, switch profiles and save a movie', async ({page}) => {
  await expect(page.getByRole('heading', {name: 'Charge'})).toBeVisible()
  await button(page, 'Next featured movie').click()
  await expect(page.getByRole('heading', {name:'Sintel'})).toBeVisible()
  await button(page, 'More Info').click()
  await page.getByRole('dialog').getByLabel('Add to My List').click()
  await page.keyboard.press('Escape')
  await page.reload()
  await button(page, 'My List').click()
  await expect(button(page, 'Sintel')).toBeVisible()
  await button(page, 'Profile, Alex').click()
  await button(page, 'Guest').click()
  await button(page, 'My List').click()
  await expect(page.getByText('Your list is empty')).toBeVisible()
  await button(page, 'Movies').click()
  await page.getByLabel('Filter by source').selectOption('WebFlex')
  await page.getByLabel('Filter by genre').selectOption('Horror')
  await expect(page.locator('.card')).toHaveCount(1)
  await expect(button(page, 'Sprite Fright')).toBeVisible()
  await button(page, 'Search').click()
  await page.getByLabel('Search movies and shows').fill('steel')
  await expect(button(page, 'Tears of Steel')).toBeVisible()
  await page.getByLabel('Search movies and shows').fill('does not exist')
  await expect(page.getByText('No matches found')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', {name:'Movies'})).toBeVisible()
})

test('carousel scroll and notifications', async ({page}) => {
  await button(page, 'More Trending Now').click()
  await expect(button(page, 'Previous Trending Now')).toBeVisible()
  await button(page, 'Previous Trending Now').click()
  await expect(button(page, 'Previous Trending Now')).toHaveCount(0)
  await button(page, 'Notifications').click()
  await page.locator('.notifications button').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await button(page, 'Close').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('responsive pages fit without horizontal document scrolling', async ({page}) => {
  for (const width of [320, 390, 768, 1024, 1280, 1920]) {
    await page.setViewportSize({width, height: 844})
    await page.evaluate(() => document.fonts.ready)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await page.setViewportSize({width: 390, height: 844})
  await button(page, 'Browse').click()
  await page.locator('.mobile-menu').getByText('Local Videos').click()
  await expect(button(page, 'Add videos')).toBeEnabled()
  await button(page, 'Search').click()
  await expect(page.getByLabel('Search movies and shows')).toBeFocused()
})

test('local import preserves bytes, survives reload and can be removed', async ({page}) => {
  const external: string[] = []
  page.on('request', req => {
    if (req.method() === 'GET' && req.resourceType() === 'image' && req.url().startsWith('https://dnm.nflximg.net/')) return
    if (/^https?:/.test(req.url()) && !req.url().startsWith('http://127.0.0.1:4198/')) external.push(req.url())
  })
  await button(page, 'Local Videos').click()
  await expect(button(page, 'Add videos')).toBeEnabled()
  // Record a small browser-native test clip so the test needs no media fixture or network.
  const hash = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1280
    canvas.height = 720
    const ctx = canvas.getContext('2d')!
    const recorder = new MediaRecorder(canvas.captureStream(12), {mimeType:'video/webm'})
    const data = new Promise<Blob>(resolve => recorder.ondataavailable = e => resolve(e.data))
    recorder.start()
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = i % 2 ? '#222' : '#333'
      ctx.fillRect(0,0,1280,720)
      await new Promise(resolve => setTimeout(resolve, 85))
    }
    recorder.stop()
    const file = new File([await data], 'test.webm', {type: 'video/webm'})
    const transfer = new DataTransfer()
    transfer.items.add(file)
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!
    input.files = transfer.files
    input.dispatchEvent(new Event('change', {bubbles: true}))
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))]
  })
  await expect(button(page, 'test')).toBeVisible({timeout: 22000})
  await page.reload()
  await button(page, 'Local Videos').click()
  await button(page, 'test').click()
  await button(page, 'Play').click()
  const video = page.locator('video')
  await expect(video).toHaveJSProperty('videoWidth', 1280)
  const stored = await video.evaluate(async (el: HTMLVideoElement) => {
    const bytes = await (await fetch(el.src)).arrayBuffer()
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
  })
  expect(stored).toEqual(hash)
  await button(page, 'Back to browsing').click()
  await button(page, 'test').click()
  await button(page, 'Remove local video').click()
  await button(page, 'Remove').click()
  await expect(page.getByText('Your local library')).toBeVisible()
  expect(external).toEqual([])
})

test('Netflix discovery, trailers and watchlist stay distinct from local playback', async ({page}) => {
  await button(page, 'TV Shows').click()
  await expect(page.locator('.card')).toHaveCount(21)
  await page.getByLabel('Filter by genre').selectOption('Mystery')
  await button(page, 'Wednesday').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('link', {name: 'Watch on Netflix'})).toHaveAttribute('href', 'https://www.netflix.com/sg/title/81231974')
  await expect(dialog.getByText('Remove local video')).toHaveCount(0)
  await expect(dialog.locator('iframe')).toHaveCount(0)
  await button(page, 'Add to My List').click()
  await button(page, 'Trailer').click()
  await expect(dialog.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/03u4xyj0TH4/)
  await button(page, 'Stop trailer').click()
  await expect(dialog.locator('iframe')).toHaveCount(0)
  await button(page, 'Close').click()
  await page.reload()
  await button(page, 'My List').click()
  await button(page, 'Wednesday').click()
  await button(page, 'Remove from My List').click()
  await button(page, 'Close').click()
  await expect(page.getByText('Your list is empty')).toBeVisible()
  await button(page, 'Movies').click()
  await page.getByLabel('Filter by source').selectOption('Netflix')
  await expect(page.locator('.card')).toHaveCount(30)
  await button(page, 'Search').click()
  await page.getByLabel('Search movies and shows').fill('spiderman')
  await button(page, 'Spider-Man: Brand New Day').click()
  await expect(dialog.getByText('2h 25m')).toBeVisible()
  await expect(dialog.getByRole('link', {name: 'Watch on Netflix'})).toHaveAttribute('href', 'https://www.netflix.com/sg/title/82647423')
})

test('TV discovery works on a phone with blocked artwork', async ({page}) => {
  await page.setViewportSize({width: 360, height: 740})
  await page.route('https://dnm.nflximg.net/**', route => route.abort())
  await page.reload()
  await button(page, 'Browse').click()
  await button(page, 'TV Shows').click()
  await expect(button(page, 'Trinity').locator('.fallback-title')).toHaveText('Trinity')
  await button(page, 'Trinity').click()
  await expect(page.getByRole('link', {name:'Watch on Netflix'})).toBeVisible()
  expect(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy()
})

test('unsupported media shows a useful local error', async ({page}) => {
  await button(page, 'Local Videos').click()
  await expect(button(page, 'Add videos')).toBeEnabled()
  await page.locator('input[type=file]').setInputFiles('index.html')
  await expect(page.getByRole('status')).toContainText('couldn’t read')
})
