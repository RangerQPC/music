import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Info,
  ListPlus,
  LoaderCircle,
  LogIn,
  LogOut,
  Play,
  Search,
  Sparkles,
  X
} from 'lucide-react'
import type { BiliPage, BiliSearchItem, BiliSearchResult, BiliStatus, BiliVideoDetail, TrackRef } from '@shared/types'
import { playQueue } from '../store/player'
import { useUi } from '../store/ui'
import { BILIBILI_REFERER, imageMedia } from '../lib/proxy'
import { errorText, formatCount, formatDuration, parseBvid } from '../lib/format'
import { CoverArt } from '../components/CoverArt'

const SUGGESTIONS = ['轻音乐', '华语现场', '纯音乐', '原声带']

function trackFromBiliPage(detail: BiliVideoDetail, part: BiliPage): TrackRef {
  return {
    key: `bilibili:${detail.bvid}:${part.cid}`,
    source: 'bilibili',
    title: detail.title,
    artist: detail.owner.name,
    album: 'B站音频',
    duration: part.duration || detail.duration,
    cover: detail.cover,
    bvid: detail.bvid,
    cid: part.cid,
    page: part.page,
    part: part.part
  }
}

export function BilibiliPage() {
  const toast = useUi((state) => state.showToast)
  const openAddTrackPicker = useUi((state) => state.openAddTrackPicker)

  const [status, setStatus] = useState<BiliStatus | null>(null)
  const [loginBusy, setLoginBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [keyword, setKeyword] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [result, setResult] = useState<BiliSearchResult | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [detailLoading, setDetailLoading] = useState<string | null>(null)
  const [detail, setDetail] = useState<BiliVideoDetail | null>(null)

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await window.music.bilibili.status())
    } catch {
      setStatus({ loggedIn: false })
    }
  }, [])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  async function runSearch(nextKeyword: string, page = 1) {
    const clean = nextKeyword.trim()
    if (!clean) return
    setSearching(true)
    setSearchError('')
    setKeyword(clean)
    try {
      const next = await window.music.bilibili.search(clean, page)
      setResult(next)
      setCurrentPage(next.page)
    } catch (error) {
      setSearchError(errorText(error))
      setResult(null)
    } finally {
      setSearching(false)
    }
  }

  async function showDetail(bvid: string) {
    if (detailLoading) return
    setDetailLoading(bvid)
    try {
      const info = await window.music.bilibili.getVideo(bvid)
      if (info.pages.length === 1) {
        const track = trackFromBiliPage(info, info.pages[0])
        playQueue([track], 0)
        toast(`正在播放：${info.title}`, 'success')
      } else {
        setDetail(info)
      }
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setDetailLoading(null)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const bvid = parseBvid(query)
    if (bvid) {
      void showDetail(bvid)
      return
    }
    if (query.includes('b23.tv')) {
      toast('暂不支持 b23 短链，请复制包含 BV 号的完整链接', 'info')
      return
    }
    void runSearch(query, 1)
  }

  function playPage(selected: BiliPage) {
    if (!detail) return
    const tracks = detail.pages.map((part) => trackFromBiliPage(detail, part))
    const index = Math.max(
      0,
      detail.pages.findIndex((part) => part.cid === selected.cid)
    )
    playQueue(tracks, index)
    setDetail(null)
    toast(`正在播放：${detail.title} · ${selected.part}`, 'success')
  }

  async function handleLogin() {
    if (loginBusy) return
    setLoginBusy(true)
    try {
      const next = await window.music.bilibili.login()
      setStatus(next)
      if (next.loggedIn) toast(`已登录：${next.uname}`, 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setLoginBusy(false)
    }
  }

  async function handleLogout() {
    if (!window.confirm('退出 B 站登录？本机保存的 Cookie 会被清除。')) return
    try {
      setStatus(await window.music.bilibili.logout())
      toast('已退出 B 站登录', 'info')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  return (
    <div className="page-content bili-page">
      <header className="page-header">
        <div>
          <div className="eyebrow">BILIBILI AUDIO</div>
          <h1>B站音乐</h1>
          <p>搜索 B 站视频，只播放其中的音频轨。登录状态只保存在本机。</p>
        </div>
        <div className="bili-account">
          {status?.loggedIn ? (
            <>
              <div className="bili-user">
                {status.face && (
                  <img
                    className="bili-avatar"
                    src={imageMedia(status.face, BILIBILI_REFERER)}
                    alt=""
                    onError={(event) => {
                      event.currentTarget.style.display = 'none'
                    }}
                  />
                )}
                <div>
                  <div className="bili-uname">{status.uname}</div>
                  <div className="bili-user-state">
                    已登录{typeof status.level === 'number' ? ` · Lv${status.level}` : ''}
                  </div>
                </div>
              </div>
              <button type="button" className="icon-button subtle" title="退出登录" aria-label="退出登录" onClick={() => void handleLogout()}>
                <LogOut size={17} />
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-soft login-button" disabled={loginBusy} onClick={() => void handleLogin()}>
              {loginBusy ? <LoaderCircle size={15} className="spin" /> : <LogIn size={15} />}
              {loginBusy ? '登录窗口已打开' : '扫码登录'}
            </button>
          )}
        </div>
      </header>

      <form className="bili-search-bar" onSubmit={submit}>
        <Search size={20} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索歌曲、现场，或直接粘贴 BV 号 / B 站链接"
          aria-label="搜索 B 站音乐"
        />
        {query && (
          <button type="button" className="icon-button subtle" aria-label="清空关键词" onClick={() => setQuery('')}>
            <X size={16} />
          </button>
        )}
        <button type="submit" className="btn btn-primary search-submit" disabled={searching || !query.trim()}>
          {searching ? <LoaderCircle size={16} className="spin" /> : <Search size={16} />}
          搜索
        </button>
      </form>

      <div className="bili-hint">
        <Info size={14} />
        <span>
          {status?.loggedIn
            ? '使用当前账号可以访问的音频流；不绕过付费或区域限制。'
            : '未登录也可以搜索和播放部分内容；登录后通常能拿到更好的音质。'}
        </span>
      </div>

      {searchError && (
        <div className="notice-banner error-banner">
          <span>{searchError}</span>
          <button type="button" className="btn btn-ghost" onClick={() => void runSearch(keyword, currentPage)}>
            重试
          </button>
        </div>
      )}

      {searching ? (
        <div className="bili-grid">
          {Array.from({ length: 8 }).map((_, index) => (
            <div className="bili-card skeleton-card" key={index}>
              <div className="skeleton skeleton-cover" />
              <div className="skeleton skeleton-title" />
              <div className="skeleton skeleton-sub" />
            </div>
          ))}
        </div>
      ) : result ? (
        <>
          <div className="results-head">
            <div>
              <div className="results-title">“{keyword}” 的搜索结果</div>
              <div className="results-sub">
                约 {result.numResults} 条 · 第 {result.page} / {result.numPages} 页
              </div>
            </div>
            <div className="pager">
              <button
                type="button"
                className="icon-button subtle"
                title="上一页"
                aria-label="上一页"
                disabled={currentPage <= 1}
                onClick={() => void runSearch(keyword, currentPage - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <span>
                {currentPage} / {result.numPages}
              </span>
              <button
                type="button"
                className="icon-button subtle"
                title="下一页"
                aria-label="下一页"
                disabled={currentPage >= result.numPages}
                onClick={() => void runSearch(keyword, currentPage + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          {result.items.length === 0 ? (
            <div className="empty-state small-empty">
              <Search size={26} />
              <h2>没有找到这个关键词</h2>
              <p>换个说法，或者试试更短的关键词。</p>
            </div>
          ) : (
            <div className="bili-grid">
              {result.items.map((item) => (
                <BiliResultCard
                  key={item.bvid}
                  item={item}
                  loading={detailLoading === item.bvid}
                  onOpen={() => void showDetail(item.bvid)}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="bili-welcome">
          <div className="bili-welcome-mark">
            <Sparkles size={26} />
          </div>
          <h2>想听点什么？</h2>
          <p>这里搜索到的是 B 站视频，播放时只取音频轨。也可以粘贴 BV 号或链接直接打开。</p>
          <div className="suggestion-row">
            {SUGGESTIONS.map((item) => (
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
          <button type="button" className="bili-login-callout" disabled={loginBusy} onClick={() => void handleLogin()}>
            <LogIn size={16} />
            {status?.loggedIn ? `已登录为 ${status.uname}` : '登录自己的 B 站账号'}
          </button>
        </div>
      )}

      {detail && (
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setDetail(null)}>
          <div className="modal-card parts-modal" role="dialog" aria-modal="true" aria-label="选择视频分P">
            <div className="modal-top">
              <div>
                <div className="eyebrow">BILIBILI VIDEO</div>
                <h2>{detail.title}</h2>
              </div>
              <button type="button" className="icon-button subtle" aria-label="关闭" onClick={() => setDetail(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="bili-detail-summary">
              <CoverArt src={imageMedia(detail.cover, BILIBILI_REFERER)} kind="music" className="bili-detail-cover" />
              <div className="bili-detail-text">
                <div className="bili-detail-owner">
                  {detail.owner.name}
                  {detail.duration > 0 ? ` · ${formatDuration(detail.duration)}` : ''} · {detail.pages.length} 个分P
                </div>
                <p>{detail.desc || '这个视频没有简介。'}</p>
                <button type="button" className="btn btn-primary small" onClick={() => playPage(detail.pages[0])}>
                  <Play size={14} fill="currentColor" />
                  从第 1 P 开始播放
                </button>
              </div>
            </div>

            <div className="parts-scroll">
              {detail.pages.map((part) => {
                const track = trackFromBiliPage(detail, part)
                return (
                  <div
                    key={part.cid}
                    className="part-row"
                    role="button"
                    tabIndex={0}
                    onClick={() => playPage(part)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') playPage(part)
                    }}
                  >
                    <span className="part-number">P{part.page}</span>
                    <span className="part-text">
                      <span className="part-name">{part.part}</span>
                      <span className="part-duration">
                        <Clock3 size={12} /> {formatDuration(part.duration)}
                      </span>
                    </span>
                    <span className="part-play">
                      <Play size={15} fill="currentColor" />
                    </span>
                    <button
                      type="button"
                      className="icon-button subtle"
                      title="添加这个分P到歌单"
                      aria-label="添加这个分P到歌单"
                      onClick={(event) => {
                        event.stopPropagation()
                        openAddTrackPicker(track)
                      }}
                    >
                      <ListPlus size={16} />
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function BiliResultCard({ item, loading, onOpen }: { item: BiliSearchItem; loading: boolean; onOpen: () => void }) {
  const cover = imageMedia(item.cover, BILIBILI_REFERER)
  return (
    <article
      className="bili-card"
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
      <div className="bili-cover-wrap">
        <CoverArt src={cover} kind="music" className="bili-cover" />
        <span className="bili-duration">{formatDuration(item.duration)}</span>
        <span className="bili-play-overlay">
          {loading ? <LoaderCircle size={24} className="spin" /> : <Play size={24} fill="currentColor" />}
        </span>
      </div>
      <div className="bili-card-title" title={item.title}>
        {item.title}
      </div>
      <div className="bili-card-meta">
        <span>{item.author}</span>
        <span>{formatCount(item.play)} 播放</span>
      </div>
    </article>
  )
}
