import { useCallback, useEffect, useState } from 'react'
import { ArrowUpRight, Clock3, Film, LoaderCircle, Music2, Trash2 } from 'lucide-react'
import type { HistoryEntry, TrackRef, VideoHistoryPayload } from '@shared/types'
import { playQueue } from '../store/player'
import { useUi } from '../store/ui'
import { imageMedia, trackCover } from '../lib/proxy'
import { cn, errorText, formatRelativeTime } from '../lib/format'
import { CoverArt } from '../components/CoverArt'
import { isHiddenDuplicate } from '../lib/knownDuplicates'

interface HistoryPageProps {
  onReplayVideo: (payload: VideoHistoryPayload) => void
}

export function HistoryPage({ onReplayVideo }: HistoryPageProps) {
  const toast = useUi((state) => state.showToast)
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const history = await window.music.history.list()
      setEntries(
        history.filter((entry) => entry.kind !== 'audio' || !isHiddenDuplicate(entry.payload as TrackRef))
      )
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  async function clearHistory() {
    if (entries.length === 0) return
    if (!window.confirm('清空全部播放历史？这个操作不可恢复。')) return
    try {
      await window.music.history.clear()
      setEntries([])
      toast('播放历史已清空', 'info')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  function playEntry(entry: HistoryEntry) {
    if (entry.kind === 'audio') {
      const track = entry.payload as TrackRef
      playQueue([track], 0)
    } else {
      onReplayVideo(entry.payload as VideoHistoryPayload)
    }
  }

  return (
    <div className="page-content history-page">
      <header className="page-header">
        <div>
          <div className="eyebrow">RECENTLY PLAYED</div>
          <h1>播放历史</h1>
          <p>最近听过的歌和看过的视频，保留在这台 Mac 上。</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" disabled={entries.length === 0} onClick={() => void clearHistory()}>
            <Trash2 size={15} />
            清空历史
          </button>
        </div>
      </header>

      {loading ? (
        <div className="loading-block">
          <LoaderCircle size={21} className="spin" /> 正在读取历史…
        </div>
      ) : entries.length === 0 ? (
        <div className="empty-state">
          <div className="empty-orbit small">
            <div className="empty-disc">
              <Clock3 size={25} />
            </div>
          </div>
          <h2>还没有播放记录</h2>
          <p>开始听一首歌或看一集视频，这里就会出现它们。</p>
        </div>
      ) : (
        <div className="history-list">
          {entries.map((entry) => {
            const isAudio = entry.kind === 'audio'
            const track = isAudio ? (entry.payload as TrackRef) : null
            const video = isAudio ? null : (entry.payload as VideoHistoryPayload)
            const cover = track
              ? trackCover(track)
              : imageMedia(video?.cover, undefined)
            return (
              <div
                className="history-row"
                key={entry.key}
                role="button"
                tabIndex={0}
                onClick={() => playEntry(entry)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') playEntry(entry)
                }}
              >
                <CoverArt src={cover} kind={isAudio ? 'music' : 'video'} className="history-cover" />
                <div className="history-text">
                  <div className="history-title">{entry.title}</div>
                  <div className="history-sub">{entry.subtitle}</div>
                </div>
                <span className={cn('kind-chip', isAudio ? 'audio-chip' : 'video-chip')}>
                  {isAudio ? <Music2 size={12} /> : <Film size={12} />}
                  {isAudio ? '音乐' : '视频'}
                </span>
                <span className="history-time">{formatRelativeTime(entry.playedAt)}</span>
                <ArrowUpRight size={17} className="history-arrow" />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
