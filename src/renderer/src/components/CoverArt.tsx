import { useEffect, useState } from 'react'
import { Disc3, Film } from 'lucide-react'
import { cn } from '../lib/format'

interface CoverArtProps {
  src?: string
  alt?: string
  kind?: 'music' | 'video'
  className?: string
}

export function CoverArt({ src, alt = '', kind = 'music', className }: CoverArtProps) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])

  return (
    <div className={cn('cover-art', `cover-art-${kind}`, className)}>
      {src && !failed ? (
        <img src={src} alt={alt} loading="lazy" draggable={false} onError={() => setFailed(true)} />
      ) : (
        <div className="cover-fallback">{kind === 'video' ? <Film /> : <Disc3 />}</div>
      )}
    </div>
  )
}
