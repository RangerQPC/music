import { useCallback, useEffect, useState } from 'react'
import type { VideoHistoryPayload } from '@shared/types'
import { Sidebar } from './components/Sidebar'
import { PlayerBar } from './components/PlayerBar'
import { QueueDrawer } from './components/QueueDrawer'
import { Toast } from './components/Toast'
import { AddTrackDialog, CreatePlaylistDialog } from './components/PlaylistDialogs'
import { LocalPage } from './pages/LocalPage'
import { BilibiliPage } from './pages/BilibiliPage'
import { VideoPage } from './pages/VideoPage'
import { PlaylistsPage } from './pages/PlaylistsPage'
import { PlaylistDetailPage } from './pages/PlaylistDetailPage'
import { HistoryPage } from './pages/HistoryPage'
import { useUi } from './store/ui'
import type { AppView, PageKey } from './types'

export default function App() {
  const [view, setView] = useState<AppView>({ name: 'local' })
  const [queueOpen, setQueueOpen] = useState(false)
  const [videoReplay, setVideoReplay] = useState<VideoHistoryPayload | null>(null)
  const createdPlaylist = useUi((state) => state.createdPlaylist)
  const setCreatedPlaylist = useUi((state) => state.setCreatedPlaylist)

  useEffect(() => {
    if (createdPlaylist) {
      setView({ name: 'playlist', id: createdPlaylist.id })
      setCreatedPlaylist(null)
    }
  }, [createdPlaylist, setCreatedPlaylist])

  const navigate = useCallback((name: PageKey) => {
    setVideoReplay(null)
    setView({ name })
  }, [])
  const openPlaylist = useCallback((id: number) => {
    setVideoReplay(null)
    setView({ name: 'playlist', id })
  }, [])
  const replayVideo = useCallback((payload: VideoHistoryPayload) => {
    setVideoReplay(payload)
    setView({ name: 'video' })
  }, [])
  const consumeReplay = useCallback(() => setVideoReplay(null), [])

  return (
    <div className="app-shell">
      <div className="drag-zone" />
      <Sidebar view={view} onNavigate={navigate} onOpenPlaylist={openPlaylist} />
      <main className="main-area">
        {view.name === 'local' && <LocalPage />}
        {view.name === 'bilibili' && <BilibiliPage />}
        {view.name === 'video' && <VideoPage replay={videoReplay} onReplayConsumed={consumeReplay} />}
        {view.name === 'playlists' && <PlaylistsPage onOpenPlaylist={openPlaylist} />}
        {view.name === 'playlist' && (
          <PlaylistDetailPage
            playlistId={view.id}
            onBack={() => navigate('playlists')}
            onDeleted={() => navigate('playlists')}
          />
        )}
        {view.name === 'history' && <HistoryPage onReplayVideo={replayVideo} />}
      </main>
      <PlayerBar queueOpen={queueOpen} onToggleQueue={() => setQueueOpen((open) => !open)} />
      <QueueDrawer open={queueOpen} onClose={() => setQueueOpen(false)} />
      <Toast />
      <CreatePlaylistDialog />
      <AddTrackDialog />
    </div>
  )
}
