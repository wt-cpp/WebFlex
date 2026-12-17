import { test, expect } from '@playwright/test'
import { films } from '../src/catalog'

test.describe.configure({ mode: 'parallel' })
// The Blender playback tests don't depend on remote Netflix artwork.
test.beforeEach(async ({page}) => {
  await page.route('**/api/config',route=>route.fulfill({json:{sources:[]}}))
  await page.route('https://dnm.nflximg.net/**', route => route.abort())
})
for (const film of films) {
  test('stream at source resolution — ' + film.title, async ({page}) => {
    await page.goto('/')
    await page.getByRole('navigation').getByText('Movies', {exact: true}).click()
    await page.getByRole('button', {name: film.title, exact: true}).click()
    await page.getByRole('button', {name: 'Play', exact: true}).click()
    const video = page.locator('video')
    await expect(video).toHaveAttribute('src', film.src)
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => [v.videoWidth, v.videoHeight]),
      {timeout: 18000}).toEqual([film.width, film.height])
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), {timeout: 15000}).toBeGreaterThan(0.1)
    await video.hover()
    await page.getByLabel('Forward 10 seconds').click()
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.seeking && v.currentTime > 10 && v.readyState >= 2),
      {timeout: 12000}).toBeTruthy()
  })
}

test('pause, rate, mute, fullscreen, resume and clear progress', async ({page}) => {
  await page.goto('/')
  await page.getByRole('button', {name: 'Play', exact: true}).click()
  const video = page.locator('video')
  await expect(video).toHaveJSProperty('paused', false, {timeout: 15000})
  await expect(page.getByText('3840 × 1608')).toBeVisible({timeout: 15000})
  await page.getByRole('button', {name: 'Pause'}).click()
  await page.getByLabel('Playback speed').selectOption('1.5')
  await expect(video).toHaveJSProperty('playbackRate', 1.5)
  await page.getByRole('button', {name: 'Mute', exact:true}).click()
  await expect(video).toHaveJSProperty('muted', true)
  await page.getByLabel('Fullscreen', {exact:true}).click()
  await page.getByLabel('Exit fullscreen').click()
  await page.getByLabel('Forward 10 seconds').click()
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.seeking && v.currentTime >= 10),
    {timeout: 12000}).toBeTruthy()
  await page.getByLabel('Back to browsing').click()
  await page.reload()
  await expect(page.getByRole('heading', {name:'Continue Watching'})).toBeVisible()
  await page.getByRole('button', {name: 'Resume'}).click()
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), {timeout: 15000}).toBeGreaterThanOrEqual(10)
  await page.keyboard.press('Escape')
  await page.getByRole('region', {name:'Continue Watching'}).getByRole('button', {name:'Charge'}).click()
  await page.getByText('Remove from Continue Watching').click()
  await page.getByRole('button', {name: 'Close'}).click()
  await expect(page.getByRole('heading', {name:'Continue Watching'})).toHaveCount(0)
})
