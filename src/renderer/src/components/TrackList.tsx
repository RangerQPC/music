import { AudioLines, ListPlus, X } from 'lucide-react'
import type { TrackRef } from '@shared/types'
import { usePlayer } from '../store/player'
import { trackCover } from '../lib/proxy'
import { cn, formatDuration } from '../lib/format'
import { CoverArt } from './CoverArt'

interface TrackListProps {
  tracks: TrackRef[]
  onPlay: (index: number) => void
  onAddToPlaylist?: (track: TrackRef) => void
  onRemove?: (index: number) => void
  showAlbum?: boolean
}

export function TrackList({ tracks, onPlay, onAddToPlaylist, onRemove, showAlbum = true }: TrackListProps) {
  const currentKey = usePlayer((state) => state.current?.key)
  const isPlaying = usePlayer((state) => state.isPlaying)

  return (
    <div className={cn('track-list', !showAlbum && 'without-album')}>
      <div className="track-list-head">
        <div className="track-index">#</div>
        <div className="track-main">标题</div>
        <div className="track-artist">歌手</div>
        {showAlbum && <div className="track-album-col">专辑 / 分P</div>}
        <div className="track-duration">时长</div>
        <div className="track-actions" />
      </div>
      {tracks.map((track, index) => {
        const active = currentKey === track.key
        const extra = track.album || track.part
        return (
          <div
            key={track.key}
            className={cn('track-row', active && 'is-current')}
            role="button"
            tabIndex={0}
            onClick={() => onPlay(index)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onPlay(index)
              }
            }}
          >
            <div className="track-index">
              {active ? (
                <span className={cn('playing-indicator', isPlaying && 'active')}>
                  <AudioLines size={16} />
                </span>
              ) : (
                <span>{index + 1}</span>
              )}
            </div>
            <div className="track-main">
              <CoverArt src={trackCover(track)} className="track-cover" />
              <div className="track-text">
                <div className="track-title" title={track.title}>
                  {track.title}
                </div>
                <div className="track-sub" title={[track.artist, track.part].filter(Boolean).join(' · ')}>
                  {track.artist}
                  {track.part ? ` · ${track.part}` : ''}
                </div>
              </div>
            </div>
            <div className="track-artist" title={track.artist}>
              {track.artist}
            </div>
            {showAlbum && (
              <div className="track-album-col" title={extra || ''}>
                {extra || '—'}
              </div>
            )}
            <div className="track-duration">{formatDuration(track.duration)}</div>
            <div className="track-actions">
              {onAddToPlaylist && (
                <button
                  type="button"
                  className="icon-button subtle"
                  title="添加到歌单"
                  aria-label="添加到歌单"
                  onClick={(event) => {
                    event.stopPropagation()
                    onAddToPlaylist(track)
                  }}
                >
                  <ListPlus size={17} />
                </button>
              )}
              {onRemove && (
                <button
                  type="button"
                  className="icon-button subtle danger-hover"
                  title="从歌单移除"
                  aria-label="从歌单移除"
                  onClick={(event) => {
                    event.stopPropagation()
                    onRemove(index)
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
