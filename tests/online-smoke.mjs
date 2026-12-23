import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { _electron as electron } from 'playwright-core'

// Optional network check. Run after `npm run build`.
const root = process.cwd()
const profile = path.join(root, 'test-data', 'profile-smoke-online')
fs.rmSync(profile, { recursive: true, force: true })

const app = await electron.launch({
  args: ['--no-sandbox', '--disable-gpu', path.join(root, 'out/main/index.js')],
  cwd: root,
  env: { ...process.env, SHENGYING_USER_DATA: profile },
  timeout: 30000
})

try {
  const page = await app.firstWindow({ timeout: 30000 })
  await page.waitForSelector('.app-shell', { timeout: 30000 })

  const bili = await page.evaluate(() => window.music.bilibili.search('周杰伦', 1))
  assert.ok(bili.items.length > 0, 'Bilibili search returned no items')
  const video = await page.evaluate((bvid) => window.music.bilibili.getVideo(bvid), bili.items[0].bvid)
  const audio = await page.evaluate(
    ({ bvid, cid }) => window.music.bilibili.resolveAudio(bvid, cid),
    { bvid: video.bvid, cid: video.pages[0].cid }
  )
  assert.match(audio.url, /^http:\/\/127\.0\.0\.1:/)

  const results = await page.evaluate(() => window.music.video.search('庆余年', 1))
  assert.ok(results.items.length > 0, 'Video search returned no items')
  assert.ok(results.sources.some((source) => source.count > 0))
  console.log('online smoke passed:', {
    biliItems: bili.items.length,
    biliAudioQuality: audio.quality,
    videoItems: results.items.length,
    videoSources: results.sources.map((source) => `${source.sourceName}:${source.count}`)
  })
} finally {
  await app.close()
}
