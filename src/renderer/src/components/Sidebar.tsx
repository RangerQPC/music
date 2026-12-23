import { useEffect, useState } from 'react'
import {
  AudioLines,
  Clapperboard,
  Film,
  FolderOpen,
  History,
  ListMusic,
  Plus
} from 'lucide-react'
import type { PlaylistSummary } from '@shared/types'
import { useUi } from '../store/ui'
import { cn } from '../lib/format'
import type { AppView, PageKey } from '../types'

interface SidebarProps {
  view: AppView
  onNavigate: (name: PageKey) => void
  onOpenPlaylist: (id: number) => void
}

const NAV: Array<{ key: PageKey; label: string; icon: typeof FolderOpen }> = [
  { key: 'local', label: '本地音乐', icon: FolderOpen },
  { key: 'bilibili', label: 'B站音乐', icon: AudioLines },
  { key: 'video', label: '视频', icon: Clapperboard },
  { key: 'playlists', label: '歌单', icon: ListMusic },
  { key: 'history', label: '播放历史', icon: History }
]

export function Sidebar({ view, onNavigate, onOpenPlaylist }: SidebarProps) {
  const dataVersion = useUi((state) => state.dataVersion)
  const openCreatePlaylist = useUi((state) => state.openCreatePlaylist)
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([])

  useEffect(() => {
    let alive = true
    window.music.playlists
      .list()
      .then((items) => {
        if (alive) setPlaylists(items)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [dataVersion])

  const activePage = view.name === 'playlist' ? 'playlists' : view.name

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Film size={20} strokeWidth={1.8} />
          <span className="brand-note" />
        </div>
        <div className="brand-text">
          <div className="brand-name">声影</div>
          <div className="brand-sub">MUSIC &amp; VIDEO</div>
        </div>
      </div>

      <nav className="nav-list" aria-label="主导航">
        {NAV.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            className={cn('nav-item', activePage === key && 'active')}
            onClick={() => onNavigate(key)}
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{label}</span>
            {activePage === key && <span className="nav-pip" />}
          </button>
        ))}
      </nav>

      <div className="sidebar-divider" />

      <div className="sidebar-section-title">
        <span>我的歌单</span>
        <button
          type="button"
          className="icon-button small ghost"
          title="新建歌单"
          aria-label="新建歌单"
          onClick={openCreatePlaylist}
        >
          <Plus size={17} />
        </button>
      </div>

      <div className="sidebar-playlists">
        {playlists.length === 0 ? (
          <div className="sidebar-empty">歌单还是空的</div>
        ) : (
          playlists.map((playlist) => (
            <button
              key={playlist.id}
              type="button"
              className={cn('playlist-link', view.name === 'playlist' && view.id === playlist.id && 'active')}
              onClick={() => onOpenPlaylist(playlist.id)}
              title={playlist.name}
            >
              <ListMusic size={15} strokeWidth={1.8} />
              <span className="playlist-link-name">{playlist.name}</span>
              <span className="playlist-link-count">{playlist.count}</span>
            </button>
          ))
        )}
      </div>

      <div className="sidebar-footer">
        <span className="status-dot" />
        <span>仅本机 · 数据保存在你的 Mac</span>
      </div>
    </aside>
  )
}
