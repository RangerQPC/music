import type { CSSProperties } from 'react'
import {
  ListMusic,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX
} from 'lucide-react'
import {
  cyclePlayMode,
  nextTrack,
  prevTrack,
  retryCurrent,
  seekTo,
  setVolume,
  toggleMute,
  togglePlay,
  usePlayer
} from '../store/player'
import { useUi } from '../store/ui'
import { trackCover } from '../lib/proxy'
import { cn, formatDuration } from '../lib/format'
import { CoverArt } from './CoverArt'

interface PlayerBarProps {
  queueOpen: boolean
  onToggleQueue: () => void
}

export function PlayerBar({ queueOpen, onToggleQueue }: PlayerBarProps) {
  const current = usePlayer((state) => state.current)
  const isPlaying = usePlayer((state) => state.isPlaying)
  const isLoading = usePlayer((state) => state.isLoading)
  const error = usePlayer((state) => state.error)
  const currentTime = usePlayer((state) => state.currentTime)
  const duration = usePlayer((state) => state.duration)
  const volume = usePlayer((state) => state.volume)
  const muted = usePlayer((state) => state.muted)
  const mode = usePlayer((state) => state.mode)
  const queueCount = usePlayer((state) => state.queue.length)
  const openAddTrackPicker = useUi((state) => state.openAddTrackPicker)

  const maxDuration = Number.isFinite(duration) && duration > 0 ? duration : current?.duration ?? 0
  const progress = maxDuration > 0 ? Math.min(100, (currentTime / maxDuration) * 100) : 0
  const ModeIcon = mode === 'one' ? Repeat1 : mode === 'shuffle' ? Shuffle : Repeat
  const modeLabel = mode === 'one' ? '单曲循环' : mode === 'shuffle' ? '随机播放' : '列表循环'

  return (
    <footer className="player-bar">
      <div className="player-left">
        {current ? (
          <>
            <CoverArt src={trackCover(current)} className="player-cover" />
            <div className="player-meta">
              <div className="player-title" title={current.title}>
                {current.title}
              </div>
              <div className="player-sub" title={[current.artist, current.part].filter(Boolean).join(' · ')}>
                {current.artist}
                {current.part ? ` · ${current.part}` : ''}
              </div>
              {error && (
                <div className="player-error" title={error}>
                  {error}
                  <button type="button" onClick={retryCurrent} title="重试" aria-label="重试">
                    <RotateCcw size={12} />
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="icon-button subtle player-add"
              title="添加到歌单"
              aria-label="添加到歌单"
              onClick={() => openAddTrackPicker(current)}
            >
              <Plus size={17} />
            </button>
          </>
        ) : (
          <div className="player-empty">
            <div className="player-empty-mark">
              <Play size={15} />
            </div>
            <div>
              <div className="player-empty-title">还没有播放内容</div>
              <div className="player-empty-sub">挑一首歌，开始此刻</div>
            </div>
          </div>
        )}
      </div>

      <div className="player-center">
        <div className="player-controls">
          <button
            type="button"
            className={cn('icon-button', mode !== 'loop' && 'accent-icon')}
            title={modeLabel}
            aria-label={modeLabel}
            onClick={cyclePlayMode}
          >
            <ModeIcon size={17} />
          </button>
          <button type="button" className="icon-button" title="上一首" aria-label="上一首" onClick={prevTrack}>
            <SkipBack size={19} fill="currentColor" />
          </button>
          <button
            type="button"
            className="play-button"
            title={isPlaying ? '暂停' : '播放'}
            aria-label={isPlaying ? '暂停' : '播放'}
            onClick={togglePlay}
          >
            {isLoading ? (
              <LoaderCircle size={22} className="spin" />
            ) : isPlaying ? (
              <Pause size={21} fill="currentColor" />
            ) : (
              <Play size={21} fill="currentColor" style={{ transform: 'translateX(1px)' }} />
            )}
          </button>
          <button type="button" className="icon-button" title="下一首" aria-label="下一首" onClick={nextTrack}>
            <SkipForward size={19} fill="currentColor" />
          </button>
          <span className="player-control-spacer" />
        </div>
        <div className="player-timeline">
          <span className="time">{formatDuration(currentTime)}</span>
          <input
            type="range"
            className="range progress-range"
            aria-label="播放进度"
            min={0}
            max={maxDuration || 1}
            step={0.1}
            value={maxDuration > 0 ? Math.min(currentTime, maxDuration) : 0}
            disabled={maxDuration <= 0}
            onChange={(event) => seekTo(Number(event.target.value))}
            style={{ '--range-progress': `${progress}%` } as CSSProperties}
          />
          <span className="time">{formatDuration(maxDuration)}</span>
        </div>
      </div>

      <div className="player-right">
        <button
          type="button"
          className="icon-button"
          title={muted ? '取消静音' : '静音'}
          aria-label={muted ? '取消静音' : '静音'}
          onClick={toggleMute}
        >
          {muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <input
          type="range"
          className="range volume-range"
          aria-label="音量"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(event) => setVolume(Number(event.target.value))}
          style={{ '--range-progress': `${Math.round(volume * 100)}%` } as CSSProperties}
        />
        <button
          type="button"
          className={cn('queue-button', queueOpen && 'active')}
          title="播放队列"
          aria-label="播放队列"
          onClick={onToggleQueue}
        >
          <ListMusic size={18} />
          <span>{queueCount}</span>
        </button>
      </div>
    </footer>
  )
}
