import { useEffect, useState } from 'react'
import { ArrowRight, ListMusic, LoaderCircle, Plus, Sparkles } from 'lucide-react'
import type { PlaylistSummary } from '@shared/types'
import { useUi } from '../store/ui'
import { errorText } from '../lib/format'

interface PlaylistsPageProps {
  onOpenPlaylist: (id: number) => void
}

export function PlaylistsPage({ onOpenPlaylist }: PlaylistsPageProps) {
  const dataVersion = useUi((state) => state.dataVersion)
  const openCreate = useUi((state) => state.openCreatePlaylist)
  const toast = useUi((state) => state.showToast)
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    setLoading(true)
    window.music.playlists
      .list()
      .then((items) => {
        if (alive) setPlaylists(items)
      })
      .catch((error) => {
        if (alive) toast(errorText(error), 'error')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [dataVersion, toast])

  const backgrounds = [
    'linear-gradient(135deg, #3d2b55 0%, #201b33 60%, #14141a 100%)',
    'linear-gradient(135deg, #253e44 0%, #17252b 60%, #11151a 100%)',
    'linear-gradient(135deg, #4c3229 0%, #2a1d1b 60%, #171316 100%)',
    'linear-gradient(135deg, #2e3b5c 0%, #1b2237 60%, #12131b 100%)',
    'linear-gradient(135deg, #3e3a2b 0%, #24231c 60%, #151513 100%)'
  ]

  return (
    <div className="page-content">
      <header className="page-header">
        <div>
          <div className="eyebrow">YOUR PLAYLISTS</div>
          <h1>歌单</h1>
          <p>把本地歌曲和 B 站听到的内容，收进自己的歌单里。</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} />
            新建歌单
          </button>
        </div>
      </header>

      {loading ? (
        <div className="loading-block">
          <LoaderCircle size={21} className="spin" /> 正在读取歌单…
        </div>
      ) : playlists.length === 0 ? (
        <div className="empty-state">
          <div className="empty-orbit small">
            <div className="empty-disc">
              <ListMusic size={26} />
            </div>
          </div>
          <h2>还没有歌单</h2>
          <p>新建一个歌单，再从本地音乐或正在播放的歌曲里添加。</p>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} />
            新建歌单
          </button>
        </div>
      ) : (
        <div className="playlists-grid">
          {playlists.map((playlist, index) => (
            <button
              key={playlist.id}
              type="button"
              className="playlist-card"
              style={{ background: backgrounds[index % backgrounds.length] }}
              onClick={() => onOpenPlaylist(playlist.id)}
            >
              <div className="playlist-card-art">
                <Sparkles size={22} />
              </div>
              <div className="playlist-card-bottom">
                <div>
                  <div className="playlist-card-name">{playlist.name}</div>
                  <div className="playlist-card-count">{playlist.count} 首歌曲</div>
                </div>
                <ArrowRight size={18} />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
