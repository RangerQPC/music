import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, LoaderCircle, Pencil, Play, Trash2 } from 'lucide-react'
import type { PlaylistDetail } from '@shared/types'
import { playQueue } from '../store/player'
import { useUi } from '../store/ui'
import { errorText, formatRelativeTime, formatTotalDuration } from '../lib/format'
import { TrackList } from '../components/TrackList'

interface PlaylistDetailPageProps {
  playlistId: number
  onBack: () => void
  onDeleted: () => void
}

export function PlaylistDetailPage({ playlistId, onBack, onDeleted }: PlaylistDetailPageProps) {
  const dataVersion = useUi((state) => state.dataVersion)
  const bump = useUi((state) => state.bumpDataVersion)
  const toast = useUi((state) => state.showToast)
  const openAddTrackPicker = useUi((state) => state.openAddTrackPicker)
  const [playlist, setPlaylist] = useState<PlaylistDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState('')

  const load = useCallback(async () => {
    try {
      setPlaylist(await window.music.playlists.get(playlistId))
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [playlistId, toast])

  useEffect(() => {
    void load()
  }, [load, dataVersion])

  if (loading) {
    return (
      <div className="page-content">
        <div className="loading-block">
          <LoaderCircle size={21} className="spin" /> 正在读取歌单…
        </div>
      </div>
    )
  }

  if (!playlist) {
    return (
      <div className="page-content">
        <button type="button" className="back-link" onClick={onBack}>
          <ArrowLeft size={16} /> 返回歌单
        </button>
        <div className="empty-state small-empty">
          <h2>没有找到这个歌单</h2>
        </div>
      </div>
    )
  }

  const tracks = playlist.items.map((item) => item.track)
  const totalDuration = tracks.reduce((sum, track) => sum + (track.duration || 0), 0)

  async function saveName() {
    if (!playlist) return
    const clean = editName.trim()
    if (!clean) {
      toast('歌单名不能为空', 'error')
      return
    }
    try {
      await window.music.playlists.rename(playlist.id, clean)
      setEditing(false)
      bump()
      toast('歌单已重命名', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function removePlaylist() {
    if (!playlist) return
    if (!window.confirm(`删除歌单「${playlist.name}」？歌单里的歌曲不会从本地删除。`)) return
    try {
      await window.music.playlists.remove(playlist.id)
      bump()
      onDeleted()
      toast('歌单已删除', 'info')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function removeItem(index: number) {
    if (!playlist) return
    const item = playlist.items[index]
    if (!item) return
    try {
      await window.music.playlists.removeItem(item.id)
      bump()
      toast('已从歌单移除', 'info')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  return (
    <div className="page-content playlist-detail-page">
      <button type="button" className="back-link" onClick={onBack}>
        <ArrowLeft size={16} />
        返回歌单
      </button>

      <div className="playlist-detail-hero">
        <div className="playlist-detail-art">
          <div className="playlist-detail-art-inner">{playlist.name.slice(0, 1).toUpperCase()}</div>
        </div>
        <div className="playlist-detail-info">
          <div className="eyebrow">PLAYLIST</div>
          {editing ? (
            <div className="playlist-rename-row">
              <input
                className="text-input large"
                autoFocus
                maxLength={60}
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void saveName()
                  if (event.key === 'Escape') setEditing(false)
                }}
              />
              <button type="button" className="btn btn-primary" onClick={() => void saveName()}>
                保存
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
                取消
              </button>
            </div>
          ) : (
            <h1>{playlist.name}</h1>
          )}
          <div className="playlist-detail-meta">
            <span>{playlist.count} 首歌曲</span>
            <span>{formatTotalDuration(totalDuration)}</span>
            <span>创建于 {formatRelativeTime(playlist.createdAt)}</span>
          </div>
          <div className="playlist-detail-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={tracks.length === 0}
              onClick={() => playQueue(tracks, 0)}
            >
              <Play size={15} fill="currentColor" />
              播放全部
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setEditName(playlist.name)
                setEditing(true)
              }}
            >
              <Pencil size={15} />
              重命名
            </button>
            <button type="button" className="btn btn-ghost danger-button" onClick={() => void removePlaylist()}>
              <Trash2 size={15} />
              删除歌单
            </button>
          </div>
        </div>
      </div>

      {tracks.length === 0 ? (
        <div className="empty-state small-empty playlist-empty">
          <h2>这个歌单还是空的</h2>
          <p>在本地音乐里点“+”，或者播放 B 站歌曲后在底部播放栏添加到歌单。</p>
        </div>
      ) : (
        <TrackList
          tracks={tracks}
          onPlay={(index) => playQueue(tracks, index)}
          onAddToPlaylist={openAddTrackPicker}
          onRemove={(index) => void removeItem(index)}
        />
      )}
    </div>
  )
}
