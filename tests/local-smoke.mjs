import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { _electron as electron } from 'playwright-core'

const root = process.cwd()
const fixtureDir = path.join(root, 'test-data', 'smoke-music')
const profile = path.join(root, 'test-data', 'profile-smoke-local')
fs.rmSync(fixtureDir, { recursive: true, force: true })
fs.rmSync(profile, { recursive: true, force: true })
fs.mkdirSync(fixtureDir, { recursive: true })

function writeWav(filePath, frequency, seconds) {
  const rate = 44100
  const samples = rate * seconds
  const buffer = Buffer.alloc(44 + samples * 2)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + samples * 2, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(rate, 24)
  buffer.writeUInt32LE(rate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i += 1) {
    const value = Math.sin((2 * Math.PI * frequency * i) / rate) * 0.2
    buffer.writeInt16LE(Math.round(value * 32767), 44 + i * 2)
  }
  fs.writeFileSync(filePath, buffer)
}

writeWav(path.join(fixtureDir, '测试歌曲.wav'), 440, 4)
writeWav(path.join(fixtureDir, 'Another Tone.wav'), 660, 3)

const app = await electron.launch({
  args: ['--no-sandbox', '--disable-gpu', path.join(root, 'out/main/index.js')],
  cwd: root,
  env: { ...process.env, SHENGYING_USER_DATA: profile },
  timeout: 30000
})

try {
  const page = await app.firstWindow({ timeout: 30000 })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.waitForSelector('.app-shell', { timeout: 30000 })
  assert.equal(await page.locator('h1').first().innerText(), '本地音乐')

  const scan = await page.evaluate((dir) => window.music.local.addFolders([dir]), fixtureDir)
  assert.equal(scan.total, 2)
  assert.equal(scan.added, 2)
  await page.reload()
  await page.waitForSelector('.track-row')
  assert.equal(await page.locator('.track-row').count(), 2)

  await page.locator('.track-row').first().click()
  await page.waitForFunction(() => {
    const time = document.querySelector('.player-timeline .time')?.textContent ?? ''
    return time !== '0:00'
  }, null, { timeout: 15000 })
  assert.equal(await page.locator('.play-button').getAttribute('aria-label'), '暂停')
  assert.equal(await page.locator('.track-row.is-current').count(), 1)

  // Add the playing track to a new playlist.
  await page.locator('.player-add').click()
  await page.waitForSelector('.playlist-picker')
  await page.locator('.new-playlist-row input').fill('冒烟测试歌单')
  await page.locator('.new-playlist-row .btn-primary').click()
  await page.waitForSelector('.playlist-picker', { state: 'detached' })
  await page.locator('.playlist-link', { hasText: '冒烟测试歌单' }).click()
  await page.waitForSelector('.playlist-detail-hero')
  assert.equal(await page.locator('.track-row').count(), 1)

  // Queue drawer + history page.
  await page.locator('.queue-button').click()
  await page.waitForSelector('.queue-drawer')
  assert.equal(await page.locator('.queue-item').count(), 2)
  await page.locator('.queue-scrim').click()

  await page.locator('.nav-item', { hasText: '播放历史' }).click()
  await page.waitForSelector('.history-row')
  assert.ok((await page.locator('.history-title').first().innerText()).length > 0)

  assert.deepEqual(errors, [])
  console.log('local smoke passed')
} finally {
  await app.close()
}
