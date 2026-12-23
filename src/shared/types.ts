export type MediaSource = 'local' | 'bilibili'

/** 一条可以在播放器里播放的音频。持久化时不包含任何带过期时间的播放地址。 */
export interface TrackRef {
  key: string
  source: MediaSource
  title: string
  artist: string
  album?: string
  duration?: number
  /** 远程封面地址（B 站） */
  cover?: string
  /** 本地提取出来的封面缓存文件 */
  coverPath?: string
  /** 本地音频文件路径 */
  path?: string
  /** B 站字段 */
  bvid?: string
  cid?: number
  page?: number
  part?: string
}

export interface RuntimeInfo {
  proxyBase: string
  platform: string
  version: string
}

export interface ScanProgress {
  folder: string
  done: number
  total: number
  phase: 'scanning' | 'complete'
}

export interface ScanSummary {
  added: number
  updated: number
  skipped: number
  removed: number
  failed: number
  total: number
}

export interface FolderInfo {
  path: string
  trackCount: number
  addedAt: number
}

export interface BiliStatus {
  loggedIn: boolean
  uname?: string
  mid?: number
  face?: string
  level?: number
}

export interface BiliSearchItem {
  bvid: string
  aid: number
  title: string
  author: string
  mid: number
  cover: string
  duration: number
  play: number
  pubdate: number
  description: string
}

export interface BiliSearchResult {
  page: number
  numPages: number
  numResults: number
  items: BiliSearchItem[]
}

export interface BiliPage {
  cid: number
  page: number
  part: string
  duration: number
}

export interface BiliVideoDetail {
  bvid: string
  aid: number
  title: string
  cover: string
  desc: string
  duration: number
  owner: { name: string; mid: number; face?: string }
  pages: BiliPage[]
}

export interface BiliAudioInfo {
  /** 已通过本地代理、带好请求头的播放地址 */
  url: string
  quality: string
  bandwidth: number
}

export interface VideoSourceInfo {
  id: string
  name: string
}

export interface VideoSearchItem {
  sourceId: string
  sourceName: string
  vodId: string
  name: string
  cover: string
  typeName: string
  remarks: string
  year: string
  area: string
  score: string
}

export interface VideoSourceSearchStatus {
  sourceId: string
  sourceName: string
  total: number
  count: number
}

export interface VideoSearchResponse {
  keyword: string
  page: number
  items: VideoSearchItem[]
  sources: VideoSourceSearchStatus[]
  errors: Array<{ sourceId: string; sourceName: string; message: string }>
}

export interface VideoEpisode {
  name: string
  url: string
}

export interface VideoLine {
  name: string
  episodes: VideoEpisode[]
}

export interface VideoDetail {
  sourceId: string
  sourceName: string
  vodId: string
  name: string
  cover: string
  typeName: string
  year: string
  area: string
  remarks: string
  actors: string
  director: string
  description: string
  score: string
  lines: VideoLine[]
}

export interface VideoHistoryPayload {
  sourceId: string
  sourceName: string
  vodId: string
  title: string
  cover: string
  typeName: string
  lineName: string
  episodeIndex: number
  episodeName: string
}

export interface PlaylistSummary {
  id: number
  name: string
  count: number
  createdAt: number
}

export interface PlaylistItem {
  id: number
  playlistId: number
  track: TrackRef
}

export interface PlaylistDetail extends PlaylistSummary {
  items: PlaylistItem[]
}

export interface HistoryEntry {
  key: string
  kind: 'audio' | 'video'
  title: string
  subtitle: string
  payload: TrackRef | VideoHistoryPayload
  playedAt: number
}

export interface HistoryAddInput {
  key: string
  kind: 'audio' | 'video'
  title: string
  subtitle: string
  payload: TrackRef | VideoHistoryPayload
}

export interface MusicAPI {
  getRuntime(): Promise<RuntimeInfo>

  local: {
    chooseFolders(): Promise<ScanSummary | null>
    addFolders(paths: string[]): Promise<ScanSummary>
    listFolders(): Promise<FolderInfo[]>
    removeFolder(path: string): Promise<void>
    listTracks(): Promise<TrackRef[]>
    rescan(): Promise<ScanSummary>
    onScanProgress(callback: (progress: ScanProgress) => void): () => void
  }

  bilibili: {
    status(): Promise<BiliStatus>
    login(): Promise<BiliStatus>
    logout(): Promise<BiliStatus>
    search(keyword: string, page: number): Promise<BiliSearchResult>
    getVideo(bvid: string): Promise<BiliVideoDetail>
    resolveAudio(bvid: string, cid: number): Promise<BiliAudioInfo>
  }

  video: {
    sources(): Promise<VideoSourceInfo[]>
    search(keyword: string, page: number): Promise<VideoSearchResponse>
    detail(sourceId: string, vodId: string): Promise<VideoDetail>
  }

  playlists: {
    list(): Promise<PlaylistSummary[]>
    create(name: string): Promise<PlaylistSummary>
    get(id: number): Promise<PlaylistDetail>
    rename(id: number, name: string): Promise<void>
    remove(id: number): Promise<void>
    addTrack(id: number, track: TrackRef): Promise<void>
    removeItem(itemId: number): Promise<void>
  }

  history: {
    list(): Promise<HistoryEntry[]>
    add(entry: HistoryAddInput): Promise<void>
    clear(): Promise<void>
  }
}
