import { Trash2, X } from 'lucide-react'
import { clearQueue, jumpToQueueIndex, usePlayer } from '../store/player'
import { trackCover } from '../lib/proxy'
import { cn, formatDuration } from '../lib/format'
import { CoverArt } from './CoverArt'

interface QueueDrawerProps {
  open: boolean
  onClose: () => void
}

export function QueueDrawer({ open, onClose }: QueueDrawerProps) {
  const queue = usePlayer((state) => state.queue)
  const index = usePlayer((state) => state.index)
  if (!open) return null

  return (
    <>
      <button type="button" className="queue-scrim" aria-label="关闭播放队列" onClick={onClose} />
      <aside className="queue-drawer" aria-label="播放队列">
        <div className="queue-header">
          <div>
            <div className="eyebrow">UP NEXT</div>
            <h3>播放队列 <span>{queue.length}</span></h3>
          </div>
          <div className="queue-header-actions">
            <button
              type="button"
              className="icon-button subtle"
              title="清空队列"
              aria-label="清空队列"
              onClick={() => {
                clearQueue()
                onClose()
              }}
            >
              <Trash2 size={16} />
            </button>
            <button type="button" className="icon-button subtle" title="关闭" aria-label="关闭队列" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="queue-list">
          {queue.length === 0 ? (
            <div className="queue-empty">播放队列是空的</div>
          ) : (
            queue.map((track, itemIndex) => {
              const active = itemIndex === index
              return (
                <button
                  key={`${track.key}-${itemIndex}`}
                  type="button"
                  className={cn('queue-item', active && 'is-current')}
                  onClick={() => jumpToQueueIndex(itemIndex)}
                >
                  <span className="queue-item-index">
                    {active ? <span className="queue-eq">▮▮</span> : itemIndex + 1}
                  </span>
                  <CoverArt src={trackCover(track)} className="queue-cover" />
                  <span className="queue-item-text">
                    <span className="queue-item-title">{track.title}</span>
                    <span className="queue-item-sub">
                      {track.artist}
                      {track.part ? ` · ${track.part}` : ''}
                    </span>
                  </span>
                  <span className="queue-item-time">{formatDuration(track.duration)}</span>
                </button>
              )
            })
          )}
        </div>
        <div className="queue-footer">点击曲目即可切换播放</div>
      </aside>
    </>
  )
}
