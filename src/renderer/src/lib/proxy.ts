import type { TrackRef } from '@shared/types'

let proxyBase = ''

export function setProxyBase(value: string): void {
  proxyBase = value.replace(/\/$/, '')
}

export function getProxyBase(): string {
  return proxyBase
}

function withQuery(route: string, url: string, referer?: string): string {
  const params = new URLSearchParams({ u: url })
  if (referer) params.set('ref', referer)
  return `${proxyBase}${route}?${params.toString()}`
}

export function localMedia(path: string): string {
  return `${proxyBase}/local?p=${encodeURIComponent(path)}`
}

export function remoteMedia(url: string, referer?: string): string {
  return withQuery('/remote', url, referer)
}

export function hlsMedia(url: string, referer?: string): string {
  return withQuery('/hls', url, referer)
}

export function imageMedia(url: string | undefined, referer?: string): string | undefined {
  if (!url) return undefined
  return withQuery('/image', url, referer)
}

export const BILIBILI_REFERER = 'https://www.bilibili.com/'

export function trackCover(track: TrackRef): string | undefined {
  if (track.source === 'local') {
    return track.coverPath ? localMedia(track.coverPath) : undefined
  }
  return imageMedia(track.cover, BILIBILI_REFERER)
}
