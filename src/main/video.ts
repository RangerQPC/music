import { net } from 'electron'
import type {
  VideoDetail,
  VideoEpisode,
  VideoLine,
  VideoSearchItem,
  VideoSearchResponse,
  VideoSourceInfo,
  VideoSourceSearchStatus
} from '../shared/types'
import { BROWSER_UA } from './mediaProxy'

interface VideoSource {
  id: string
  name: string
  api: string
}

const VIDEO_SOURCES: VideoSource[] = [
  { id: 'jinying', name: '金鹰资源', api: 'https://jyzyapi.com/api.php/provide/vod' },
  { id: 'haohua', name: '豪华资源', api: 'https://hhzyapi.com/api.php/provide/vod' },
  { id: 'uku', name: 'U酷影视', api: 'https://api.ukuapi88.com/api.php/provide/vod' }
]

function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

function normalizeImageUrl(value: unknown): string {
  const url = text(value).trim()
  if (!url) return ''
  if (url.startsWith('//')) return `https:${url}`
  if (url.startsWith('http://')) return `https://${url.slice(7)}`
  return url
}

function stripHtml(input: string): string {
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') return '请求超时'
    if (error.message.toLowerCase().includes('fetch failed')) return '连接失败'
    return error.message
  }
  return String(error)
}

/**
 * These are MacCMS-style VOD endpoints. They are third-party aggregation
 * sources, not official licensed distributors. Access is read-only: search,
 * metadata, and the episode URLs needed by the player.
 */
export class VideoService {
  sources(): VideoSourceInfo[] {
    return VIDEO_SOURCES.map((source) => ({ id: source.id, name: source.name }))
  }

  private async requestJson(source: VideoSource, params: Record<string, string>): Promise<Record<string, unknown>> {
    const url = new URL(source.api)
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)

    let lastError: unknown
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await net.fetch(url.toString(), {
          headers: {
            'User-Agent': BROWSER_UA,
            Accept: 'application/json, text/plain, */*',
            Referer: `${url.origin}/`
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(12000)
        })
        if (!response.ok) throw new Error(`接口返回 HTTP ${response.status}`)
        const body = await response.text()
        try {
          return JSON.parse(body) as Record<string, unknown>
        } catch {
          throw new Error('接口返回的不是 JSON（可能被拦截）')
        }
      } catch (error) {
        lastError = error
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 500))
      }
    }
    throw new Error(describeError(lastError))
  }

  private rawList(payload: Record<string, unknown>): Array<Record<string, unknown>> {
    const topLevel = payload.list
    if (Array.isArray(topLevel)) return topLevel as Array<Record<string, unknown>>
    const nested = payload.data as { list?: unknown } | undefined
    if (nested && Array.isArray(nested.list)) return nested.list as Array<Record<string, unknown>>
    return []
  }

  private mapSearchItem(source: VideoSource, row: Record<string, unknown>): VideoSearchItem {
    return {
      sourceId: source.id,
      sourceName: source.name,
      vodId: text(row.vod_id),
      name: text(row.vod_name),
      cover: normalizeImageUrl(row.vod_pic),
      typeName: text(row.type_name),
      remarks: text(row.vod_remarks),
      year: text(row.vod_year),
      area: text(row.vod_area),
      score: text(row.vod_score)
    }
  }

  async search(keyword: string, page: number): Promise<VideoSearchResponse> {
    const clean = keyword.trim()
    if (!clean) throw new Error('请输入搜索关键词')
    const pageNumber = Math.max(1, Math.min(100, Math.floor(page) || 1))
    const errors: VideoSearchResponse['errors'] = []
    const statuses: VideoSourceSearchStatus[] = []
    const perSource: Array<{ source: VideoSource; items: VideoSearchItem[] }> = []

    const results = await Promise.allSettled(
      VIDEO_SOURCES.map(async (source) => {
        const payload = await this.requestJson(source, {
          ac: 'detail',
          wd: clean,
          pg: String(pageNumber)
        })
        const list = this.rawList(payload)
        return {
          source,
          items: list.map((row) => this.mapSearchItem(source, row)),
          total: Number(payload.total) || list.length,
          pageCount: Number(payload.pagecount) || 1
        }
      })
    )

    results.forEach((result, index) => {
      const source = VIDEO_SOURCES[index]
      if (result.status === 'fulfilled') {
        perSource.push({ source, items: result.value.items })
        statuses.push({
          sourceId: source.id,
          sourceName: source.name,
          total: result.value.total,
          count: result.value.items.length
        })
      } else {
        errors.push({
          sourceId: source.id,
          sourceName: source.name,
          message: describeError(result.reason)
        })
        statuses.push({ sourceId: source.id, sourceName: source.name, total: 0, count: 0 })
      }
    })

    return {
      keyword: clean,
      page: pageNumber,
      items: perSource.flatMap((entry) => entry.items),
      sources: statuses,
      errors
    }
  }

  async detail(sourceId: string, vodId: string): Promise<VideoDetail> {
    const source = VIDEO_SOURCES.find((item) => item.id === sourceId)
    if (!source) throw new Error('未知的视频来源')
    if (!vodId) throw new Error('缺少视频 ID')
    const payload = await this.requestJson(source, { ac: 'detail', ids: vodId })
    const list = this.rawList(payload)
    if (list.length === 0) throw new Error('没有找到这个视频')
    const row = list[0]

    const froms = text(row.vod_play_from).split('$$$')
    const blocks = text(row.vod_play_url).split('$$$')
    const lines: VideoLine[] = []

    froms.forEach((from, index) => {
      const block = blocks[index] ?? ''
      const episodes: VideoEpisode[] = []
      for (const piece of block.split('#')) {
        if (!piece) continue
        const separator = piece.indexOf('$')
        const name = separator >= 0 ? piece.slice(0, separator) : '正片'
        const url = separator >= 0 ? piece.slice(separator + 1) : piece
        if (!url) continue
        if (!/m3u8/i.test(url)) continue
        episodes.push({ name: name || `第 ${episodes.length + 1} 集`, url })
      }
      if (episodes.length > 0) {
        lines.push({ name: from || `线路 ${index + 1}`, episodes })
      }
    })

    return {
      sourceId: source.id,
      sourceName: source.name,
      vodId: text(row.vod_id) || vodId,
      name: text(row.vod_name) || '未命名视频',
      cover: normalizeImageUrl(row.vod_pic),
      typeName: text(row.type_name),
      year: text(row.vod_year),
      area: text(row.vod_area),
      remarks: text(row.vod_remarks),
      actors: text(row.vod_actor),
      director: text(row.vod_director),
      description: stripHtml(text(row.vod_content) || text(row.vod_blurb)),
      score: text(row.vod_score),
      lines
    }
  }
}
