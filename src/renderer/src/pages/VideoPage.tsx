import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import Hls from 'hls.js'
import {
  ArrowLeft,
  Clapperboard,
  Clock3,
  Film,
  LoaderCircle,
  Play,
  RotateCcw,
  Search,
  Star
} from 'lucide-react'
import type { VideoDetail, VideoHistoryPayload, VideoSearchItem, VideoSearchResponse } from '@shared/types'
import { useUi } from '../store/ui'
import { pauseAudio } from '../store/player'
import { hlsMedia, imageMedia } from '../lib/proxy'
import { cn, errorText } from '../lib/format'
import { CoverArt } from '../components/CoverArt'

interface VideoPageProps {
  replay: VideoHistoryPayload | null
  onReplayConsumed: () => void
}

const VIDEO_SUGGESTIONS = ['喜剧', '科幻', '纪录片', '动画']

interface PlayState {
  lineIndex: number
  episodeIndex: number
}

function scrollPageTop(ref: RefObject<HTMLDivElement | null>): void {
  requestAnimationFrame(() => ref.current?.scrollTo({ top: 0 }))
}

export function VideoPage({ replay, onReplayConsumed }: VideoPageProps) {
  const toast = useUi((state) => state.showToast)
  const pageRef = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [keyword, setKeyword] = useState('')
  const [result, setResult] = useState<VideoSearchResponse | null>(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  const [filterSource, setFilterSource] = useState('all')
  const [detail, setDetail] = useState<VideoDetail | null>(null)
  const [openingVodId, setOpeningVodId] = useState<string | null>(null)
  const [playState, setPlayState] = useState<PlayState | null>(null)
  const [replayLoading, setReplayLoading] = useState(false)

  const runSearch = async (nextKeyword: string, page = 1) => {
    const clean = nextKeyword.trim()
    if (!clean) return
    setSearching(true)
    setError('')
    setFilterSource('all')
    try {
      const next = await window.music.video.search(clean, page)
      setResult(next)
      setKeyword(clean)
      scrollPageTop(pageRef)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSearching(false)
    }
  }

  async function openDetail(item: VideoSearchItem) {
    if (openingVodId) return
    setOpeningVodId(item.vodId)
    try {
      const next = await window.music.video.detail(item.sourceId, item.vodId)
      setDetail(next)
      setPlayState(null)
      scrollPageTop(pageRef)
      if (next.lines.length === 0) {
        toast('这个资源暂时没有可直接播放的 m3u8 线路', 'info')
      }
    } catch (err) {
      toast(errorText(err), 'error')
    } finally {
      setOpeningVodId(null)
    }
  }

  useEffect(() => {
    if (!replay) return
    let alive = true
    setReplayLoading(true)
    window.music.video
      .detail(replay.sourceId, replay.vodId)
      .then((next) => {
        if (!alive) return
        setDetail(next)
        setError('')
        if (next.lines.length === 0) {
          toast('这条观看记录的资源已经没有可播放的线路', 'error')
          return
        }
        const foundIndex = next.lines.findIndex((line) => line.name === replay.lineName)
        const lineIndex = foundIndex >= 0 ? foundIndex : 0
        const episodeIndex = Math.min(
          Math.max(0, replay.episodeIndex),
          next.lines[lineIndex].episodes.length - 1
        )
        setPlayState({ lineIndex, episodeIndex })
      })
      .catch((err) => {
        if (alive) toast(errorText(err), 'error')
      })
      .finally(() => {
        if (alive) {
          setReplayLoading(false)
          onReplayConsumed()
        }
      })
    return () => {
      alive = false
    }
  }, [replay, onReplayConsumed, toast])

  if (playState && detail) {
    return (
      <div className="page-content video-page" ref={pageRef}>
        <Theater
          detail={detail}
          initialLineIndex={playState.lineIndex}
          initialEpisodeIndex={playState.episodeIndex}
          onClose={() => {
            setPlayState(null)
            scrollPageTop(pageRef)
          }}
        />
      </div>
    )
  }

  if (detail) {
    return (
      <div className="page-content video-page" ref={pageRef}>
        <VideoDetailView
          detail={detail}
          onBack={() => {
            setDetail(null)
            scrollPageTop(pageRef)
          }}
          onPlay={(lineIndex, episodeIndex) => setPlayState({ lineIndex, episodeIndex })}
        />
      </div>
    )
  }

  if (replayLoading) {
    return (
      <div className="page-content video-page" ref={pageRef}>
        <div className="loading-block">
          <LoaderCircle size={22} className="spin" />
          正在打开观看记录…
        </div>
      </div>
    )
  }

  const filteredItems = result
    ? result.items.filter((item) => filterSource === 'all' || item.sourceId === filterSource)
    : []

  function submit(event: FormEvent) {
    event.preventDefault()
    void runSearch(query, 1)
  }

  return (
    <div className="page-content video-page" ref={pageRef}>
      <header className="page-header">
        <div>
          <div className="eyebrow">VIDEO</div>
          <h1>视频</h1>
          <p>搜索三个视频资源站，选线路和集数，在应用内直接播放。</p>
        </div>
      </header>

      <form className="bili-search-bar video-search-bar" onSubmit={submit}>
        <Search size={20} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索电影、电视剧、动漫、纪录片…"
          aria-label="搜索视频"
        />
        <button type="submit" className="btn btn-primary search-submit" disabled={searching || !query.trim()}>
          {searching ? <LoaderCircle size={16} className="spin" /> : <Search size={16} />}
          搜索
        </button>
      </form>

      <div className="video-source-note">
        <span className="source-note-dot" />
        <span>已接入：金鹰资源 · 豪华资源 · U酷影视</span>
        <span className="source-note-sep">/</span>
        <span className="source-note-risk">第三方采集站，内容授权来源无法确认，仅供本机自用。</span>
      </div>

      {error && (
        <div className="notice-banner error-banner">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost" onClick={() => void runSearch(keyword || query, 1)}>
            重试
          </button>
        </div>
      )}

      {searching ? (
        <div className="video-grid">
          {Array.from({ length: 10 }).map((_, index) => (
            <div className="video-card skeleton-card" key={index}>
              <div className="skeleton video-skeleton-poster" />
              <div className="skeleton skeleton-title" />
              <div className="skeleton skeleton-sub" />
            </div>
          ))}
        </div>
      ) : result ? (
        <>
          <div className="results-head video-results-head">
            <div>
              <div className="results-title">“{keyword}” 的搜索结果</div>
              <div className="results-sub">第 {result.page} 页 · 点开海报选择线路和集数</div>
            </div>
            <div className="source-filter-row">
              <button
                type="button"
                className={cn('filter-chip', filterSource === 'all' && 'active')}
                onClick={() => setFilterSource('all')}
              >
                全部 <span>{result.items.length}</span>
              </button>
              {result.sources.map((source) => (
                <button
                  type="button"
                  key={source.sourceId}
                  className={cn('filter-chip', filterSource === source.sourceId && 'active')}
                  onClick={() => setFilterSource(source.sourceId)}
                >
                  {source.sourceName} <span>{source.count}</span>
                </button>
              ))}
            </div>
          </div>

          {result.errors.length > 0 && (
            <div className="source-error-list">
              {result.errors.map((item) => (
                <span key={item.sourceId} className="source-error">
                  {item.sourceName}：{item.message}
                </span>
              ))}
            </div>
          )}

          {filteredItems.length === 0 ? (
            <div className="empty-state small-empty">
              <Clapperboard size={26} />
              <h2>没有找到这个关键词</h2>
              <p>换个片名，或者试试更短的词。</p>
            </div>
          ) : (
            <div className="video-grid">
              {filteredItems.map((item) => (
                <VideoCard
                  key={`${item.sourceId}:${item.vodId}`}
                  item={item}
                  loading={openingVodId === item.vodId}
                  onOpen={() => void openDetail(item)}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="video-welcome">
          <div className="video-welcome-mark">
            <Clapperboard size={28} />
          </div>
          <h2>今晚看点什么？</h2>
          <p>输入片名，声影会同时搜索三个资源站。点击结果即可查看线路和选集。</p>
          <div className="suggestion-row">
            {VIDEO_SUGGESTIONS.map((item) => (
              <button
                key={item}
                type="button"
                className="suggestion-chip"
                onClick={() => {
                  setQuery(item)
                  void runSearch(item, 1)
                }}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function VideoCard({ item, loading, onOpen }: { item: VideoSearchItem; loading: boolean; onOpen: () => void }) {
  const [failed, setFailed] = useState(false)
  const src = imageMedia(item.cover)
  return (
    <article
      className={cn('video-card', loading && 'is-loading')}
      role="button"
      tabIndex={0}
      onClick={() => {
        if (!loading) onOpen()
      }}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !loading) {
          event.preventDefault()
          onOpen()
        }
      }}
    >
      <div className="video-poster-wrap">
        {src && !failed ? (
          <img
            className="video-poster"
            src={src}
            alt=""
            loading="lazy"
            draggable={false}
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="video-poster cover-fallback">
            <Film />
          </div>
        )}
        {item.remarks && <span className="video-remarks">{item.remarks}</span>}
        <span className="video-source-badge">{item.sourceName}</span>
        <span className="video-play-overlay">
          {loading ? <LoaderCircle size={24} className="spin" /> : <Play size={24} fill="currentColor" />}
        </span>
      </div>
      <div className="video-card-title" title={item.name}>
        {item.name}
      </div>
      <div className="video-card-meta">
        {[item.typeName, item.year].filter(Boolean).join(' · ') || '视频'}
        {item.score && Number(item.score) > 0 ? (
          <span className="video-score">
            <Star size={11} fill="currentColor" /> {Number(item.score).toFixed(1)}
          </span>
        ) : null}
      </div>
    </article>
  )
}

function VideoDetailView({
  detail,
  onBack,
  onPlay
}: {
  detail: VideoDetail
  onBack: () => void
  onPlay: (lineIndex: number, episodeIndex: number) => void
}) {
  const [lineIndex, setLineIndex] = useState(0)
  useEffect(() => setLineIndex(0), [detail.vodId])

  const line = detail.lines[lineIndex]
  const score = Number(detail.score)
  const background = imageMedia(detail.cover)

  return (
    <div className="video-detail">
      <button type="button" className="back-link" onClick={onBack}>
        <ArrowLeft size={16} />
        返回搜索结果
      </button>

      <div className="video-detail-hero">
        {background && <div className="video-detail-glow" style={{ backgroundImage: `url(${background})` }} />}
        <div className="video-detail-poster-wrap">
          <CoverArt src={background} kind="video" className="video-detail-poster" />
        </div>
        <div className="video-detail-info">
          <div className="video-detail-source-line">
            <span>{detail.sourceName}</span>
            {detail.typeName && <span>{detail.typeName}</span>}
            {detail.year && <span>{detail.year}</span>}
            {detail.area && <span>{detail.area}</span>}
          </div>
          <h1>{detail.name}</h1>
          <div className="video-detail-meta">
            {detail.remarks && <span className="meta-pill accent-pill">{detail.remarks}</span>}
            {score > 0 && (
              <span className="meta-pill">
                <Star size={12} fill="currentColor" /> {score.toFixed(1)}
              </span>
            )}
            {detail.director && <span>导演：{detail.director}</span>}
            {detail.actors && <span>主演：{detail.actors}</span>}
          </div>
          <p className="video-detail-desc">{detail.description || '暂无简介。'}</p>
        </div>
      </div>

      {detail.lines.length === 0 ? (
        <div className="notice-banner">
          <span>这个资源目前只提供网页播放线路，没有可直接播放的 m3u8 地址。</span>
        </div>
      ) : (
        <>
          <div className="line-tabs">
            {detail.lines.map((candidate, index) => (
              <button
                key={`${candidate.name}-${index}`}
                type="button"
                className={cn('line-tab', index === lineIndex && 'active')}
                onClick={() => setLineIndex(index)}
              >
                线路 {index + 1}
                <span>{candidate.episodes.length} 集</span>
              </button>
            ))}
          </div>

          {line && (
            <div className="episode-section">
              <div className="episode-section-head">
                <div>
                  <div className="eyebrow">EPISODES</div>
                  <h2>选集</h2>
                </div>
                <button type="button" className="btn btn-soft" onClick={() => onPlay(lineIndex, 0)}>
                  <Play size={14} fill="currentColor" />
                  从第 1 集开始
                </button>
              </div>
              <div className="episode-grid">
                {line.episodes.map((episode, index) => (
                  <button
                    key={`${episode.name}-${index}`}
                    type="button"
                    className="episode-button"
                    onClick={() => onPlay(lineIndex, index)}
                  >
                    <Play size={13} fill="currentColor" />
                    <span>{episode.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Theater({
  detail,
  initialLineIndex,
  initialEpisodeIndex,
  onClose
}: {
  detail: VideoDetail
  initialLineIndex: number
  initialEpisodeIndex: number
  onClose: () => void
}) {
  const safeInitialLine = Math.max(0, Math.min(initialLineIndex, detail.lines.length - 1))
  const [lineIndex, setLineIndex] = useState(safeInitialLine)
  const [episodeIndex, setEpisodeIndex] = useState(() =>
    Math.max(
      0,
      Math.min(initialEpisodeIndex, detail.lines[safeInitialLine]?.episodes.length - 1 || 0)
    )
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retryNonce, setRetryNonce] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const activeEpisodeRef = useRef<HTMLButtonElement>(null)

  const line = detail.lines[lineIndex]
  const episode = line?.episodes[Math.max(0, Math.min(episodeIndex, line.episodes.length - 1))]

  useEffect(() => {
    activeEpisodeRef.current?.scrollIntoView({ block: 'nearest' })
  }, [episodeIndex, lineIndex])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !episode) return
    let hls: Hls | null = null
    let destroyed = false
    let recorded = false
    let networkRetries = 0
    let mediaRetries = 0

    pauseAudio()
    setLoading(true)
    setError('')

    const recordHistory = () => {
      if (recorded || destroyed) return
      recorded = true
      const payload: VideoHistoryPayload = {
        sourceId: detail.sourceId,
        sourceName: detail.sourceName,
        vodId: detail.vodId,
        title: detail.name,
        cover: detail.cover,
        typeName: detail.typeName,
        lineName: line.name,
        episodeIndex,
        episodeName: episode.name
      }
      void window.music.history
        .add({
          key: `video:${detail.sourceId}:${detail.vodId}:${line.name}:${episodeIndex}`,
          kind: 'video',
          title: detail.name,
          subtitle: [detail.sourceName, detail.typeName, episode.name].filter(Boolean).join(' · '),
          payload
        })
        .catch(() => undefined)
    }

    const onPlaying = () => {
      if (destroyed) return
      setLoading(false)
      setError('')
      recordHistory()
    }
    const onWaiting = () => {
      if (!destroyed) setLoading(true)
    }
    const onCanPlay = () => {
      if (!destroyed) setLoading(false)
    }
    const onError = () => {
      if (destroyed) return
      setLoading(false)
      if (!hls) setError('视频加载失败，可以重试或换一条线路。')
    }
    const onEnded = () => {
      if (!destroyed && episodeIndex < line.episodes.length - 1) {
        setEpisodeIndex((current) => current + 1)
      }
    }

    video.addEventListener('playing', onPlaying)
    video.addEventListener('waiting', onWaiting)
    video.addEventListener('canplay', onCanPlay)
    video.addEventListener('error', onError)
    video.addEventListener('ended', onEnded)

    const tryPlay = () => {
      void video.play().catch((err: unknown) => {
        if (destroyed) return
        setLoading(false)
        if (err instanceof DOMException && err.name === 'NotAllowedError') return
        setError('点击视频上的播放按钮开始播放。')
      })
    }

    const sourceUrl = hlsMedia(episode.url)

    if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true, lowLatencyMode: false })
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!destroyed) tryPlay()
      })
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (destroyed || !data.fatal) return
        console.error('[hls]', data.type, data.details, 'http=', data.response?.code)
        const manifestError = String(data.details).toLowerCase().includes('manifest')
        if (
          data.type === Hls.ErrorTypes.NETWORK_ERROR &&
          networkRetries < 1 &&
          !manifestError
        ) {
          networkRetries += 1
          hls?.startLoad()
          return
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 1) {
          mediaRetries += 1
          hls?.recoverMediaError()
          return
        }
        setLoading(false)
        const code = data.response?.code
        setError(
          code
            ? `视频线路返回 HTTP ${code}。可以重试，或者换一条线路。`
            : '视频加载失败，可能是资源线路不稳定。可以重试或换一条线路。'
        )
        hls?.destroy()
        hls = null
      })
      hls.loadSource(sourceUrl)
      hls.attachMedia(video)
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = sourceUrl
      tryPlay()
    } else {
      setLoading(false)
      setError('当前环境不能播放 HLS 视频。')
    }

    return () => {
      destroyed = true
      video.removeEventListener('playing', onPlaying)
      video.removeEventListener('waiting', onWaiting)
      video.removeEventListener('canplay', onCanPlay)
      video.removeEventListener('error', onError)
      video.removeEventListener('ended', onEnded)
      if (hls) hls.destroy()
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [detail, line, episode, episodeIndex, lineIndex, retryNonce])

  if (!line || !episode) {
    return (
      <div className="theater">
        <div className="theater-header">
          <button type="button" className="back-link light" onClick={onClose}>
            <ArrowLeft size={16} /> 返回详情
          </button>
        </div>
        <div className="loading-block">这个视频暂时没有可播放的集数。</div>
      </div>
    )
  }

  return (
    <div className="theater">
      <header className="theater-header">
        <button type="button" className="back-link light" onClick={onClose}>
          <ArrowLeft size={17} />
          返回详情
        </button>
        <div className="theater-title">
          <span className="theater-title-main">{detail.name}</span>
          <span className="theater-title-sub">
            {episode.name} · {detail.sourceName} · 线路 {lineIndex + 1}
          </span>
        </div>
      </header>

      <div className="theater-body">
        <div className="theater-screen">
          <div className="video-stage">
            <video ref={videoRef} controls autoPlay playsInline />
            {loading && !error && (
              <div className="theater-status">
                <LoaderCircle size={24} className="spin" />
                <span>正在加载视频…</span>
              </div>
            )}
            {error && (
              <div className="theater-error">
                <div className="theater-error-title">这条线路暂时播不了</div>
                <div className="theater-error-message">{error}</div>
                <div className="theater-error-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setError('')
                      setRetryNonce((value) => value + 1)
                    }}
                  >
                    <RotateCcw size={14} />
                    重试
                  </button>
                  {detail.lines.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        const next = (lineIndex + 1) % detail.lines.length
                        setLineIndex(next)
                        setEpisodeIndex((current) =>
                          Math.min(current, detail.lines[next].episodes.length - 1)
                        )
                      }}
                    >
                      换一条线路
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="theater-caption">
            <span>{episode.name}</span>
            <span className="theater-caption-meta">
              <Clock3 size={13} />
              <span className="theater-caption-dot">·</span>
              仅本机播放
            </span>
          </div>
        </div>

        <aside className="theater-side">
          <div className="theater-side-head">
            <div>
              <div className="eyebrow">SOURCE LINES</div>
              <h3>线路</h3>
            </div>
            <span className="theater-source-name">{detail.sourceName}</span>
          </div>
          <div className="theater-lines">
            {detail.lines.map((candidate, index) => (
              <button
                key={`${candidate.name}-${index}`}
                type="button"
                className={cn('theater-line', index === lineIndex && 'active')}
                onClick={() => {
                  setLineIndex(index)
                  setEpisodeIndex((current) =>
                    Math.min(current, candidate.episodes.length - 1)
                  )
                }}
              >
                线路 {index + 1}
                <span>{candidate.episodes.length} 集</span>
              </button>
            ))}
          </div>

          <div className="theater-side-head episode-head">
            <div>
              <div className="eyebrow">EPISODES</div>
              <h3>选集</h3>
            </div>
            <span>
              {episodeIndex + 1} / {line.episodes.length}
            </span>
          </div>
          <div className="theater-episodes">
            {line.episodes.map((candidate, index) => (
              <button
                key={`${candidate.name}-${index}`}
                ref={index === episodeIndex ? activeEpisodeRef : undefined}
                type="button"
                className={cn('theater-episode', index === episodeIndex && 'active')}
                title={candidate.name}
                onClick={() => setEpisodeIndex(index)}
              >
                <span>{candidate.name}</span>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  )
}
