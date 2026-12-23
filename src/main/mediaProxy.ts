import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname } from 'node:path'
import { randomBytes } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { net } from 'electron'

export const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36'

const MIME_TYPES: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.m4b': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/opus',
  '.weba': 'audio/webm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range, Content-Type, Accept',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Type'
}

export interface ProxyTarget {
  url: string
  referer?: string
}

type UpstreamInit = Parameters<typeof net.fetch>[1]

/**
 * Chromium's network stack handles most streams well, but some video CDNs use
 * TLS setups it rejects even though Node's fetch can open them. Try Chromium
 * first, then fall back to Node's fetch for compatibility.
 */
async function fetchUpstream(url: string, init: UpstreamInit): Promise<Response> {
  let primary: Response | null = null
  let primaryError: unknown
  try {
    primary = await net.fetch(url, init)
  } catch (error) {
    primaryError = error
  }
  if (primary?.ok) return primary

  // Some video CDNs reject Chromium's HTTP/2 connection with an error or a
  // synthetic 4xx response while working over Node's HTTP stack. Give that
  // path a chance before reporting the primary response as failed.
  try {
    const fallback = await fetch(url, init)
    if (fallback.ok) {
      if (primary && primary.body) void primary.body.cancel().catch(() => undefined)
      return fallback
    }
    if (primary) {
      if (fallback.body) void fallback.body.cancel().catch(() => undefined)
      return primary
    }
    return fallback
  } catch (fallbackError) {
    if (primary) return primary
    throw fallbackError instanceof Error ? fallbackError : primaryError
  }
}

export class MediaProxy {
  private readonly token = randomBytes(24).toString('hex')
  private server: Server | null = null
  public baseUrl = ''

  async start(): Promise<string> {
    if (this.server) return this.baseUrl
    this.server = createServer({ maxHeaderSize: 65536 }, (req, res) => {
      void this.handle(req, res).catch((error: unknown) => {
        if (!res.headersSent) {
          this.json(res, 502, error instanceof Error ? error.message : String(error))
        } else {
          res.destroy()
        }
      })
    })
    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject)
      this.server!.listen(0, '127.0.0.1', () => resolve())
    })
    const address = this.server.address()
    if (!address || typeof address === 'string') throw new Error('无法启动本地媒体代理')
    this.baseUrl = `http://127.0.0.1:${address.port}/p/${this.token}`
    return this.baseUrl
  }

  async stop(): Promise<void> {
    if (!this.server) return
    const server = this.server
    this.server = null
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }

  local(filePath: string): string {
    return `${this.baseUrl}/local?p=${encodeURIComponent(filePath)}`
  }

  remote(target: ProxyTarget): string {
    return this.build('/remote', target)
  }

  hls(target: ProxyTarget): string {
    return this.build('/hls', target)
  }

  image(target: ProxyTarget): string {
    return this.build('/image', target)
  }

  private build(route: string, target: ProxyTarget): string {
    const params = new URLSearchParams({ u: target.url })
    if (target.referer) params.set('ref', target.referer)
    return `${this.baseUrl}${route}?${params.toString()}`
  }

  private json(res: ServerResponse, status: number, message: string): void {
    const body = JSON.stringify({ error: message })
    res.writeHead(status, {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store'
    })
    res.end(body)
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    for (const [key, value] of Object.entries(CORS_HEADERS)) res.setHeader(key, value)
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const prefix = `/p/${this.token}/`
    if (!url.pathname.startsWith(prefix)) {
      this.json(res, 404, 'not found')
      return
    }
    const route = url.pathname.slice(prefix.length)
    if (route === 'local') {
      await this.serveLocal(req, res, url)
      return
    }
    if (route === 'remote' || route === 'image') {
      await this.serveRemote(req, res, url)
      return
    }
    if (route === 'hls') {
      await this.serveHls(res, url)
      return
    }
    this.json(res, 404, 'unknown route')
  }

  private targetFrom(url: URL): ProxyTarget {
    const raw = url.searchParams.get('u') ?? ''
    let targetUrl: URL
    try {
      targetUrl = new URL(raw)
    } catch {
      throw new Error('无效的远程地址')
    }
    if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
      throw new Error('只支持 http/https 地址')
    }
    return {
      url: targetUrl.toString(),
      referer: url.searchParams.get('ref') ?? `${targetUrl.origin}/`
    }
  }

  private outboundHeaders(target: ProxyTarget, incoming?: IncomingMessage): Record<string, string> {
    const headers: Record<string, string> = {
      'User-Agent': BROWSER_UA,
      Referer: target.referer ?? 'https://www.bilibili.com/',
      Accept: '*/*',
      'Accept-Encoding': 'identity',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.6'
    }
    const range = incoming?.headers.range
    if (range) headers.Range = range
    return headers
  }

  private async serveRemote(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const target = this.targetFrom(url)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 25000)
    try {
      const upstream = await fetchUpstream(target.url, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers: this.outboundHeaders(target, req),
        redirect: 'follow',
        signal: controller.signal
      })
      clearTimeout(timeout)

      res.statusCode = upstream.status
      const contentType = upstream.headers.get('content-type')
      if (contentType) res.setHeader('Content-Type', contentType)
      const hasEncoding = Boolean(upstream.headers.get('content-encoding'))
      for (const name of ['content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag', 'cache-control']) {
        // fetch() transparently decodes compressed bodies. Forwarding the
        // original Content-Encoding or Content-Length would make Chromium try
        // to decode the already-decoded bytes a second time.
        if (hasEncoding && (name === 'content-length' || name === 'content-range')) continue
        const value = upstream.headers.get(name)
        if (value) res.setHeader(name, value)
      }
      if (!res.getHeader('cache-control') && url.pathname.includes('/image')) {
        res.setHeader('Cache-Control', 'public, max-age=86400')
      }

      if (req.method === 'HEAD' || !upstream.body) {
        res.end()
        return
      }
      const nodeStream = Readable.fromWeb(
        upstream.body as unknown as Parameters<typeof Readable.fromWeb>[0]
      )
      res.on('close', () => {
        if (!res.writableEnded) controller.abort()
      })
      await pipeline(nodeStream, res).catch(() => {
        // The browser can abort a range request when seeking. Nothing to do.
      })
    } catch (error) {
      clearTimeout(timeout)
      if (!res.headersSent) {
        const message = error instanceof Error ? error.message : String(error)
        this.json(res, error instanceof Error && error.name === 'AbortError' ? 504 : 502, message)
      } else {
        res.destroy()
      }
    }
  }

  private async serveHls(res: ServerResponse, url: URL): Promise<void> {
    const target = this.targetFrom(url)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20000)
    try {
      const upstream = await fetchUpstream(target.url, {
        headers: { ...this.outboundHeaders(target), Accept: '*/*' },
        redirect: 'follow',
        signal: controller.signal
      })
      const body = await upstream.text()
      clearTimeout(timeout)
      if (!upstream.ok) {
        this.json(res, upstream.status, `线路返回 HTTP ${upstream.status}`)
        return
      }

      const base = new URL(target.url)
      const proxied = this.rewriteManifest(body, base, target.referer)
      const payload = Buffer.from(proxied, 'utf8')
      res.writeHead(200, {
        'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
        'Content-Length': payload.length,
        'Cache-Control': 'no-store'
      })
      res.end(payload)
    } catch (error) {
      clearTimeout(timeout)
      console.error('[hls-proxy] failed:', target.url, error)
      if (!res.headersSent) {
        const detail = error instanceof Error ? error.message : String(error)
        this.json(
          res,
          error instanceof Error && error.name === 'AbortError' ? 504 : 502,
          `视频线路加载失败：${detail}`
        )
      } else {
        res.destroy()
      }
    }
  }

  private rewriteManifest(text: string, base: URL, referer?: string): string {
    const rewriteUri = (raw: string): string => {
      if (!raw || raw.startsWith('data:') || raw.startsWith('blob:')) return raw
      let absolute: URL
      try {
        absolute = new URL(raw, base)
      } catch {
        return raw
      }
      const target: ProxyTarget = { url: absolute.toString(), referer }
      const isPlaylist =
        /\.m3u8(?:$|[?#])/i.test(absolute.pathname + absolute.search) ||
        absolute.pathname.toLowerCase().includes('m3u8')
      return isPlaylist ? this.hls(target) : this.remote(target)
    }

    return text
      .split(/\r?\n/)
      .map((line) => {
        const trimmed = line.trim()
        if (!trimmed) return line
        if (trimmed.startsWith('#')) {
          if (trimmed.includes('URI="')) {
            return line.replace(/URI="([^"]*)"/g, (_match, uri: string) => `URI="${rewriteUri(uri)}"`)
          }
          return line
        }
        return rewriteUri(trimmed)
      })
      .join('\n')
  }

  private async serveLocal(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const filePath = url.searchParams.get('p') ?? ''
    if (!filePath) {
      this.json(res, 400, '缺少文件路径')
      return
    }
    let stat
    try {
      stat = statSync(filePath)
    } catch {
      this.json(res, 404, '文件不存在')
      return
    }
    if (!stat.isFile()) {
      this.json(res, 404, '不是文件')
      return
    }
    const mime = MIME_TYPES[extname(filePath).toLowerCase()]
    if (!mime) {
      this.json(res, 415, '不支持的本地文件类型')
      return
    }

    const total = stat.size
    let start = 0
    let end = total - 1
    let status = 200
    const rangeHeader = req.headers.range
    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader)
      if (!match) {
        res.writeHead(416, { ...CORS_HEADERS, 'Content-Range': `bytes */${total}` })
        res.end()
        return
      }
      const left = match[1] ? Number(match[1]) : null
      const right = match[2] ? Number(match[2]) : null
      if (left === null && right !== null) {
        start = Math.max(0, total - right)
        end = total - 1
      } else {
        start = left ?? 0
        end = right === null ? total - 1 : Math.min(right, total - 1)
      }
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        res.writeHead(416, { ...CORS_HEADERS, 'Content-Range': `bytes */${total}` })
        res.end()
        return
      }
      status = 206
    }

    res.statusCode = status
    res.setHeader('Content-Type', mime)
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('Content-Length', end - start + 1)
    res.setHeader('Cache-Control', 'no-cache')
    if (status === 206) res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`)
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    try {
      await pipeline(createReadStream(filePath, { start, end }), res)
    } catch {
      res.destroy()
    }
  }
}

export function fileExists(path: string): boolean {
  try {
    return existsSync(path)
  } catch {
    return false
  }
}
