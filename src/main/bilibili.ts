import { createHash } from 'node:crypto'
import { BrowserWindow, session, shell, type Session } from 'electron'
import type {
  BiliAudioInfo,
  BiliSearchItem,
  BiliSearchResult,
  BiliStatus,
  BiliVideoDetail,
  BiliPage
} from '../shared/types'
import type { MediaProxy } from './mediaProxy'
import { BROWSER_UA } from './mediaProxy'

const WBI_MIXIN_TABLE = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12,
  38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62,
  11, 36, 20, 34, 44, 52
]

const AUDIO_QUALITY_LABEL: Record<number, string> = {
  30216: '64K',
  30232: '132K',
  30280: '192K',
  30250: '杜比',
  30251: 'Hi-Res'
}

interface ApiEnvelope<T = unknown> {
  code: number
  message?: string
  data?: T
}

interface WbiKeys {
  mixinKey: string
  fetchedAt: number
}

function decodeHtml(input: string): string {
  const withoutTags = input.replace(/<[^>]*>/g, '')
  return withoutTags.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code = entity[1]?.toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    const named: Record<string, string> = {
      amp: '&',
      lt: '<',
      gt: '>',
      quot: '"',
      apos: "'",
      nbsp: ' '
    }
    return named[entity.toLowerCase()] ?? match
  })
}

function parseDuration(input: unknown): number {
  if (typeof input === 'number' && Number.isFinite(input)) return input
  const value = String(input ?? '').trim()
  const parts = value.split(':').map((part) => Number(part))
  if (parts.some((part) => !Number.isFinite(part))) return 0
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  return Number(value) || 0
}

function normalizeImageUrl(value: unknown): string {
  const text = String(value ?? '').trim()
  if (!text) return ''
  if (text.startsWith('//')) return `https:${text}`
  if (text.startsWith('http://')) return `https://${text.slice(7)}`
  return text
}

/**
 * Bilibili's web endpoints are not a public developer API. Everything here uses
 * the same normal web endpoints a browser would use, with the user's own session
 * and without attempting to bypass access controls.
 */
export class BilibiliService {
  private readonly ses: Session
  private loginWindow: BrowserWindow | null = null
  private wbi: WbiKeys | null = null

  constructor(private readonly proxy: MediaProxy) {
    this.ses = session.fromPartition('persist:bilibili')
  }

  private async apiJson<T>(url: string, referer = 'https://www.bilibili.com/'): Promise<ApiEnvelope<T>> {
    let lastError: unknown
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await this.ses.fetch(url, {
          method: 'GET',
          credentials: 'include',
          headers: {
            'User-Agent': BROWSER_UA,
            Referer: referer,
            Origin: 'https://www.bilibili.com',
            Accept: 'application/json, text/plain, */*',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.6'
          },
          signal: AbortSignal.timeout(15000)
        })
        if (!response.ok) throw new Error(`B站接口返回 HTTP ${response.status}`)
        return (await response.json()) as ApiEnvelope<T>
      } catch (error) {
        lastError = error
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 350))
      }
    }
    const message = lastError instanceof Error ? lastError.message : String(lastError)
    throw new Error(`B站接口连接失败：${message}`)
  }

  private async getWbiKeys(force = false): Promise<WbiKeys> {
    if (!force && this.wbi && Date.now() - this.wbi.fetchedAt < 30 * 60 * 1000) return this.wbi
    const nav = await this.apiJson<{ wbi_img?: { img_url: string; sub_url: string } }>(
      'https://api.bilibili.com/x/web-interface/nav'
    )
    const imgUrl = nav.data?.wbi_img?.img_url
    const subUrl = nav.data?.wbi_img?.sub_url
    if (!imgUrl || !subUrl) throw new Error('无法获取 B 站签名配置')
    const imgKey = imgUrl.split('/').pop()!.split('.')[0]
    const subKey = subUrl.split('/').pop()!.split('.')[0]
    const source = imgKey + subKey
    const mixinKey = WBI_MIXIN_TABLE.map((index) => source[index] ?? '')
      .join('')
      .slice(0, 32)
    this.wbi = { mixinKey, fetchedAt: Date.now() }
    return this.wbi
  }

  private async signedQuery(params: Record<string, string | number>, forceKey = false): Promise<string> {
    const keys = await this.getWbiKeys(forceKey)
    const withTimestamp: Record<string, string | number> = { ...params, wts: Math.floor(Date.now() / 1000) }
    const query = Object.keys(withTimestamp)
      .sort()
      .map((key) => {
        const value = String(withTimestamp[key]).replace(/[!'()*]/g, '')
        return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`
      })
      .join('&')
    const wRid = createHash('md5').update(query + keys.mixinKey).digest('hex')
    return `${query}&w_rid=${wRid}`
  }

  async status(): Promise<BiliStatus> {
    try {
      const nav = await this.apiJson<{
        isLogin: boolean
        uname?: string
        mid?: number
        face?: string
        level_info?: { current_level?: number }
      }>('https://api.bilibili.com/x/web-interface/nav')
      if (nav.code === 0 && nav.data?.isLogin) {
        return {
          loggedIn: true,
          uname: nav.data.uname,
          mid: nav.data.mid,
          face: normalizeImageUrl(nav.data.face),
          level: nav.data.level_info?.current_level
        }
      }
    } catch (error) {
      console.warn('[bilibili] status check failed:', error)
    }
    return { loggedIn: false }
  }

  async login(parent: BrowserWindow | null): Promise<BiliStatus> {
    const current = await this.status()
    if (current.loggedIn) return current
    if (this.loginWindow && !this.loginWindow.isDestroyed()) {
      this.loginWindow.focus()
      return this.status()
    }

    // Remove stale Bilibili cookies if a previous session has expired, otherwise
    // the cookie-based detection below would close the login window immediately.
    const oldCookies = await this.ses.cookies.get({})
    if (oldCookies.some((cookie) => cookie.name === 'SESSDATA')) {
      await this.ses.clearStorageData({ storages: ['cookies'] })
    }

    const win = new BrowserWindow({
      width: 500,
      height: 760,
      parent: parent ?? undefined,
      modal: parent !== null && parent !== undefined,
      show: false,
      title: '登录 B 站',
      backgroundColor: '#ffffff',
      autoHideMenuBar: true,
      webPreferences: {
        partition: 'persist:bilibili',
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    this.loginWindow = win
    win.webContents.setUserAgent(BROWSER_UA)
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://')) void shell.openExternal(url)
      return { action: 'deny' }
    })
    win.once('ready-to-show', () => win.show())

    void win.loadURL('https://passport.bilibili.com/login').catch((error) => {
      console.error('[bilibili] login page failed to load:', error)
    })

    return await new Promise<BiliStatus>((resolve) => {
      let settled = false
      const poll = setInterval(async () => {
        if (settled || win.isDestroyed()) return
        try {
          const cookies = await this.ses.cookies.get({})
          const names = new Set(cookies.map((cookie) => cookie.name))
          if (names.has('SESSDATA') && names.has('DedeUserID')) {
            clearInterval(poll)
            if (!win.isDestroyed()) win.close()
          }
        } catch {
          // Keep polling; the window may be navigating between login domains.
        }
      }, 900)

      win.once('closed', () => {
        clearInterval(poll)
        if (settled) return
        settled = true
        this.loginWindow = null
        void this.status()
          .catch(() => ({ loggedIn: false } as BiliStatus))
          .then(resolve)
      })
    })
  }

  async logout(): Promise<BiliStatus> {
    if (this.loginWindow && !this.loginWindow.isDestroyed()) this.loginWindow.close()
    await this.ses.clearStorageData({ storages: ['cookies'] })
    return { loggedIn: false }
  }

  async search(keyword: string, page: number): Promise<BiliSearchResult> {
    const clean = keyword.trim()
    if (!clean) throw new Error('请输入搜索关键词')
    const pageNumber = Math.max(1, Math.min(50, Math.floor(page) || 1))
    let payload = await this.searchRequest(clean, pageNumber)

    // A stale WBI key can show up as a non-zero response code. Refresh once.
    if (payload.code !== 0) {
      payload = await this.searchRequest(clean, pageNumber, true)
    }
    if (payload.code !== 0) {
      throw new Error(`B站搜索失败：${payload.message || '接口返回异常'}`)
    }

    const data = payload.data as {
      numResults?: number
      numPages?: number
      result?: Array<Record<string, unknown>>
    } | undefined
    const rows = Array.isArray(data?.result) ? data!.result! : []
    const items: BiliSearchItem[] = rows
      .filter((row) => row.type === 'video' && typeof row.bvid === 'string')
      .map((row) => ({
        bvid: String(row.bvid),
        aid: Number(row.aid) || 0,
        title: decodeHtml(String(row.title ?? '')).trim(),
        author: String(row.author ?? ''),
        mid: Number(row.mid) || 0,
        cover: normalizeImageUrl(row.pic),
        duration: parseDuration(row.duration),
        play: Number(row.play) || 0,
        pubdate: Number(row.pubdate) || 0,
        description: decodeHtml(String(row.description ?? '')).trim()
      }))

    return {
      page: pageNumber,
      numPages: Math.max(1, Number(data?.numPages) || 1),
      numResults: Math.max(items.length, Number(data?.numResults) || 0),
      items
    }
  }

  private async searchRequest(keyword: string, page: number, forceKey = false): Promise<ApiEnvelope> {
    const query = await this.signedQuery(
      {
        search_type: 'video',
        keyword,
        page,
        page_size: 24,
        order: 'totalrank'
      },
      forceKey
    )
    return this.apiJson(
      `https://api.bilibili.com/x/web-interface/wbi/search/type?${query}`,
      'https://search.bilibili.com/'
    )
  }

  async getVideo(bvid: string): Promise<BiliVideoDetail> {
    if (!/^BV[0-9A-Za-z]{10}$/.test(bvid)) throw new Error('没有识别到有效的 BV 号')
    const payload = await this.apiJson<Record<string, unknown>>(
      `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`
    )
    if (payload.code !== 0 || !payload.data) {
      throw new Error(`B站视频信息获取失败：${payload.message || '接口返回异常'}`)
    }
    const data = payload.data as Record<string, unknown>
    const rawPages = Array.isArray(data.pages) ? (data.pages as Array<Record<string, unknown>>) : []
    let pages: BiliPage[] = rawPages.map((item, index) => ({
      cid: Number(item.cid) || 0,
      page: Number(item.page) || index + 1,
      part: String(item.part ?? `第 ${index + 1} P`),
      duration: Number(item.duration) || 0
    }))
    if (pages.length === 0 && data.cid) {
      pages = [{ cid: Number(data.cid), page: 1, part: String(data.title ?? '正片'), duration: Number(data.duration) || 0 }]
    }
    if (pages.length === 0) throw new Error('这个视频没有可播放的分 P')
    const owner = (data.owner ?? {}) as Record<string, unknown>
    return {
      bvid: String(data.bvid ?? bvid),
      aid: Number(data.aid) || 0,
      title: String(data.title ?? '未命名视频'),
      cover: normalizeImageUrl(data.pic),
      desc: String(data.desc ?? ''),
      duration: Number(data.duration) || 0,
      owner: {
        name: String(owner.name ?? 'B站用户'),
        mid: Number(owner.mid) || 0,
        face: normalizeImageUrl(owner.face)
      },
      pages
    }
  }

  async resolveAudio(bvid: string, cid: number): Promise<BiliAudioInfo> {
    if (!/^BV[0-9A-Za-z]{10}$/.test(bvid)) throw new Error('没有识别到有效的 BV 号')
    if (!Number.isFinite(cid) || cid <= 0) throw new Error('缺少有效的分 P 信息')
    let payload = await this.playUrlRequest(bvid, cid)
    if (payload.code !== 0) payload = await this.playUrlRequest(bvid, cid, true)
    if (payload.code !== 0) {
      throw new Error(`B站音频地址获取失败：${payload.message || '接口返回异常'}`)
    }
    const data = payload.data as {
      dash?: {
        audio?: Array<Record<string, unknown>>
        duration?: number
        flac?: { audio?: Record<string, unknown> | null } | null
      }
      durl?: Array<Record<string, unknown>>
    } | undefined

    const normalAudio = Array.isArray(data?.dash?.audio) ? data!.dash.audio : []
    const candidates = normalAudio
      .map((item) => ({
        url: String(item.baseUrl ?? item.base_url ?? ''),
        backupUrl: Array.isArray(item.backupUrl)
          ? String(item.backupUrl[0])
          : Array.isArray(item.backup_url)
            ? String(item.backup_url[0])
            : '',
        bandwidth: Number(item.bandwidth) || 0,
        id: Number(item.id) || 0,
        codecs: String(item.codecs ?? '')
      }))
      .filter((item) => item.url.length > 0 && item.url.startsWith('http'))
      .sort((a, b) => b.bandwidth - a.bandwidth)

    if (candidates.length === 0) {
      throw new Error('该视频没有可用的独立音频流')
    }
    const selected = candidates[0]
    return {
      url: this.proxy.remote({ url: selected.url || selected.backupUrl, referer: 'https://www.bilibili.com/' }),
      quality: AUDIO_QUALITY_LABEL[selected.id] ?? `${Math.round(selected.bandwidth / 1000)} kbps`,
      bandwidth: selected.bandwidth
    }
  }

  private async playUrlRequest(bvid: string, cid: number, forceKey = false): Promise<ApiEnvelope> {
    const query = await this.signedQuery(
      { bvid, cid, qn: 0, fnval: 4048, fnver: 0, fourk: 1 },
      forceKey
    )
    return this.apiJson(
      `https://api.bilibili.com/x/player/wbi/playurl?${query}`,
      'https://www.bilibili.com/'
    )
  }
}
