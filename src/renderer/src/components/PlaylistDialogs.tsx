import { useEffect, useRef, useState } from 'react'
import { ListPlus, LoaderCircle, Plus, X } from 'lucide-react'
import type { PlaylistSummary, TrackRef } from '@shared/types'
import { useUi } from '../store/ui'
import { trackCover } from '../lib/proxy'
import { errorText, formatDuration } from '../lib/format'
import { CoverArt } from './CoverArt'

function useEscape(active: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!active) return
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [active, onClose])
}

export function CreatePlaylistDialog() {
  const open = useUi((state) => state.createPlaylistOpen)
  const close = useUi((state) => state.closeCreatePlaylist)
  const bump = useUi((state) => state.bumpDataVersion)
  const toast = useUi((state) => state.showToast)
  const setCreatedPlaylist = useUi((state) => state.setCreatedPlaylist)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEscape(open, close)
  useEffect(() => {
    if (!open) return
    setName('')
    setError('')
    setBusy(false)
    window.setTimeout(() => inputRef.current?.focus(), 30)
  }, [open])
  if (!open) return null

  async function submit() {
    if (busy) return
    if (!name.trim()) {
      setError('给歌单起个名字吧')
      return
    }
    setBusy(true)
    setError('')
    try {
      const playlist = await window.music.playlists.create(name)
      bump()
      setCreatedPlaylist(playlist)
      close()
      toast(`已创建歌单「${playlist.name}」`, 'success')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal-card small-modal" role="dialog" aria-modal="true" aria-label="新建歌单">
        <div className="modal-top">
          <div>
            <div className="eyebrow">PLAYLIST</div>
            <h2>新建歌单</h2>
          </div>
          <button type="button" className="icon-button subtle" aria-label="关闭" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <input
          ref={inputRef}
          className="text-input"
          value={name}
          maxLength={60}
          placeholder="例如：通勤路上"
          onChange={(event) => {
            setName(event.target.value)
            setError('')
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void submit()
          }}
        />
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={close}>
            取消
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void submit()}>
            {busy ? <LoaderCircle size={15} className="spin" /> : <Plus size={15} />}
            创建
          </button>
        </div>
      </div>
    </div>
  )
}

export function AddTrackDialog() {
  const track = useUi((state) => state.addTrackPicker) as TrackRef | null
  const close = useUi((state) => state.closeAddTrackPicker)
  const bump = useUi((state) => state.bumpDataVersion)
  const toast = useUi((state) => state.showToast)
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([])
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEscape(Boolean(track), close)
  useEffect(() => {
    if (!track) return
    setName('')
    setError('')
    setBusy(false)
    setLoading(true)
    window.music.playlists
      .list()
      .then(setPlaylists)
      .catch(() => setPlaylists([]))
      .finally(() => setLoading(false))
  }, [track])

  if (!track) return null

  async function addTo(playlist: PlaylistSummary) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await window.music.playlists.addTrack(playlist.id, track!)
      bump()
      toast(`已添加到「${playlist.name}」`, 'success')
      close()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function createAndAdd() {
    if (busy) return
    if (!name.trim()) {
      setError('给新歌单起个名字吧')
      inputRef.current?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      const playlist = await window.music.playlists.create(name)
      await window.music.playlists.addTrack(playlist.id, track!)
      bump()
      toast(`已创建「${playlist.name}」并添加`, 'success')
      close()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal-card playlist-picker" role="dialog" aria-modal="true" aria-label="添加到歌单">
        <div className="modal-top">
          <div>
            <div className="eyebrow">ADD TO PLAYLIST</div>
            <h2>添加到歌单</h2>
          </div>
          <button type="button" className="icon-button subtle" aria-label="关闭" onClick={close}>
            <X size={18} />
          </button>
        </div>

        <div className="picked-track">
          <CoverArt src={trackCover(track)} className="picked-track-cover" />
          <div className="picked-track-text">
            <div className="picked-track-title">{track.title}</div>
            <div className="picked-track-sub">
              {track.artist}
              {track.part ? ` · ${track.part}` : ''} · {formatDuration(track.duration)}
            </div>
          </div>
        </div>

        <div className="new-playlist-row">
          <input
            ref={inputRef}
            className="text-input"
            value={name}
            maxLength={60}
            placeholder="新建歌单并添加…"
            onChange={(event) => {
              setName(event.target.value)
              setError('')
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void createAndAdd()
            }}
          />
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void createAndAdd()}>
            <Plus size={15} />
            新建并添加
          </button>
        </div>

        {error && <div className="form-error">{error}</div>}

        <div className="playlist-choice-list">
          {loading ? (
            <div className="dialog-placeholder">
              <LoaderCircle className="spin" size={18} /> 正在读取歌单…
            </div>
          ) : playlists.length === 0 ? (
            <div className="dialog-placeholder">还没有歌单，可以在上面新建一个。</div>
          ) : (
            playlists.map((playlist) => (
              <button
                key={playlist.id}
                type="button"
                className="playlist-choice"
                disabled={busy}
                onClick={() => void addTo(playlist)}
              >
                <span className="playlist-choice-icon">
                  <ListPlus size={18} />
                </span>
                <span className="playlist-choice-name">{playlist.name}</span>
                <span className="playlist-choice-count">{playlist.count} 首</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
