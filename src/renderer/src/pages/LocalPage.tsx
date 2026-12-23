import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Clock3,
  FolderOpen,
  FolderPlus,
  HardDrive,
  LoaderCircle,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  X
} from 'lucide-react'
import type { FolderInfo, ScanProgress, TrackRef } from '@shared/types'
import { playQueue } from '../store/player'
import { useUi } from '../store/ui'
import { errorText, formatTotalDuration } from '../lib/format'
import { TrackList } from '../components/TrackList'
import { isHiddenDuplicate } from '../lib/knownDuplicates'

export function LocalPage() {
  const toast = useUi((state) => state.showToast)
  const openAddTrackPicker = useUi((state) => state.openAddTrackPicker)
  const [folders, setFolders] = useState<FolderInfo[]>([])
  const [tracks, setTracks] = useState<TrackRef[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<ScanProgress | null>(null)
  const [filter, setFilter] = useState('')
  const [showDuplicates, setShowDuplicates] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const [nextFolders, nextTracks] = await Promise.all([
        window.music.local.listFolders(),
        window.music.local.listTracks()
      ])
      setFolders(nextFolders)
      setTracks(nextTracks)
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void refresh()
    const off = window.music.local.onScanProgress((next) => setProgress(next))
    return () => {
      if (typeof off === 'function') off()
    }
  }, [refresh])

  const knownHiddenCount = useMemo(() => tracks.filter(isHiddenDuplicate).length, [tracks])
  const visibleTracks = useMemo(
    () => (showDuplicates ? tracks : tracks.filter((track) => !isHiddenDuplicate(track))),
    [showDuplicates, tracks]
  )

  const filtered = useMemo(() => {
    const keyword = filter.trim().toLowerCase()
    if (!keyword) return visibleTracks
    return visibleTracks.filter((track) =>
      [track.title, track.artist, track.album ?? ''].some((field) => field.toLowerCase().includes(keyword))
    )
  }, [filter, visibleTracks])

  const totalDuration = useMemo(
    () => visibleTracks.reduce((sum, track) => sum + (track.duration || 0), 0),
    [visibleTracks]
  )

  const visibleFolderCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const track of visibleTracks) {
      if (!track.path) continue
      const folder = folders
        .filter((candidate) => track.path === candidate.path || track.path!.startsWith(`${candidate.path}/`))
        .sort((a, b) => b.path.length - a.path.length)[0]
      if (folder) counts.set(folder.path, (counts.get(folder.path) ?? 0) + 1)
    }
    return counts
  }, [visibleTracks, folders])

  function announceScan(result: { added: number; updated: number; skipped: number; failed: number; removed: number }) {
    const pieces = [`新增 ${result.added}`, `更新 ${result.updated}`, `跳过 ${result.skipped}`]
    if (result.failed > 0) pieces.push(`失败 ${result.failed}`)
    if (result.removed > 0) pieces.push(`移除 ${result.removed}`)
    toast(`扫描完成：${pieces.join('，')}`, result.failed > 0 ? 'error' : 'success')
  }

  async function chooseFolders() {
    if (busy) return
    setBusy(true)
    try {
      const result = await window.music.local.chooseFolders()
      if (result) {
        await refresh()
        announceScan(result)
      }
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  async function rescan() {
    if (busy || folders.length === 0) return
    setBusy(true)
    try {
      const result = await window.music.local.rescan()
      await refresh()
      announceScan(result)
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  async function removeFolder(folder: FolderInfo) {
    if (!window.confirm(`移除文件夹「${folder.path}」？\n只会从音乐库移除，不会删除磁盘文件。`)) return
    try {
      await window.music.local.removeFolder(folder.path)
      await refresh()
      toast('已从音乐库移除该文件夹', 'info')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  const scanPercent =
    progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : null

  return (
    <div className="page-content">
      <header className="page-header">
        <div>
          <div className="eyebrow">LOCAL LIBRARY</div>
          <h1>本地音乐</h1>
          <p>读取你选择文件夹里的音频，不复制文件，只记录路径。</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" disabled={busy || folders.length === 0} onClick={() => void rescan()}>
            {busy ? <LoaderCircle size={16} className="spin" /> : <RefreshCw size={16} />}
            重新扫描
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void chooseFolders()}>
            {busy ? <LoaderCircle size={16} className="spin" /> : <FolderPlus size={16} />}
            添加文件夹
          </button>
        </div>
      </header>

      {folders.length > 0 && (
        <div className="folder-strip">
          {folders.map((folder) => (
            <div className="folder-chip" key={folder.path} title={folder.path}>
              <FolderOpen size={14} />
              <span className="folder-chip-path">{folder.path}</span>
              <span className="folder-chip-count">{visibleFolderCounts.get(folder.path) ?? folder.trackCount} 首</span>
              <button
                type="button"
                className="folder-chip-remove"
                aria-label="移除这个文件夹"
                title="从音乐库移除"
                onClick={() => void removeFolder(folder)}
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      {busy && progress && progress.phase === 'scanning' && (
        <div className="scan-banner">
          <div className="scan-banner-text">
            <span className="scan-pulse" />
            正在扫描 <strong>{progress.folder}</strong>
          </div>
          <div className="scan-progress-track">
            <span style={{ width: `${scanPercent ?? 0}%` }} />
          </div>
          <div className="scan-banner-count">
            {progress.done} / {progress.total} · {scanPercent ?? 0}%
          </div>
        </div>
      )}

      {loading ? (
        <div className="loading-block">
          <LoaderCircle size={22} className="spin" />
          正在读取音乐库…
        </div>
      ) : tracks.length === 0 ? (
        <div className="empty-state local-empty">
          <div className="empty-orbit">
            <div className="empty-disc">
              <Sparkles size={30} />
            </div>
            <span className="empty-ring ring-one" />
            <span className="empty-ring ring-two" />
          </div>
          <h2>把本地音乐放进来</h2>
          <p>选择一个音乐文件夹，声影会扫描其中的 mp3、m4a、flac、wav、ogg 等音频。</p>
          <button type="button" className="btn btn-primary" onClick={() => void chooseFolders()}>
            <FolderPlus size={16} />
            选择文件夹
          </button>
        </div>
      ) : (
        <>
          <div className="stats-row">
            <div className="stat-card">
              <div className="stat-icon">
                <HardDrive size={18} />
              </div>
              <div>
                <div className="stat-label">本机曲目</div>
                <div className="stat-value">{visibleTracks.length}</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">
                <Clock3 size={18} />
              </div>
              <div>
                <div className="stat-label">总时长</div>
                <div className="stat-value">{formatTotalDuration(totalDuration)}</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">
                <FolderOpen size={18} />
              </div>
              <div>
                <div className="stat-label">音乐文件夹</div>
                <div className="stat-value">{folders.length}</div>
              </div>
            </div>
          </div>

          <div className="toolbar">
            <label className="search-field">
              <Search size={17} />
              <input
                type="text"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="搜索歌曲、歌手或专辑"
              />
              {filter && (
                <button type="button" className="clear-input" aria-label="清除搜索" onClick={() => setFilter('')}>
                  <X size={14} />
                </button>
              )}
            </label>
            <div className="toolbar-right">
              <span className="muted-count">{filtered.length} 首</span>
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => playQueue(filtered, 0)}
                disabled={filtered.length === 0}
              >
                <Play size={15} fill="currentColor" />
                播放全部
              </button>
            </div>
          </div>

          {knownHiddenCount > 0 && (
            <div className="dedupe-notice">
              <div className="dedupe-notice-text">
                <span className="dedupe-dot" />
                {showDuplicates
                  ? `正在显示全部 ${tracks.length} 首，其中 ${knownHiddenCount} 个是重复版本`
                  : `已隐藏 ${knownHiddenCount} 个重复版本（文件仍在原处，没有删除）`}
              </div>
              <button type="button" className="dedupe-toggle" onClick={() => setShowDuplicates((value) => !value)}>
                {showDuplicates ? '隐藏重复项' : '显示重复项'}
              </button>
            </div>
          )}

          {filtered.length > 0 ? (
            <TrackList tracks={filtered} onPlay={(index) => playQueue(filtered, index)} onAddToPlaylist={openAddTrackPicker} />
          ) : (
            <div className="empty-state small-empty">
              <Search size={24} />
              <h2>没有找到相符的歌曲</h2>
              <p>换个关键词试试。</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
