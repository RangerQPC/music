import { create } from 'zustand'
import type { TrackRef } from '@shared/types'
import { localMedia } from '../lib/proxy'
import { errorText } from '../lib/format'

export type PlayMode = 'loop' | 'one' | 'shuffle'

interface PlayerState {
  queue: TrackRef[]
  index: number
  current: TrackRef | null
  isPlaying: boolean
  isLoading: boolean
  error: string | null
  currentTime: number
  duration: number
  volume: number
  muted: boolean
  mode: PlayMode
}

function initialVolume(): number {
  try {
    const raw = localStorage.getItem('shengying.volume')
    if (raw === null) return 0.8
    const stored = Number(raw)
    if (Number.isFinite(stored) && stored >= 0 && stored <= 1) return stored
  } catch {
    // ignore
  }
  return 0.8
}

function initialMuted(): boolean {
  try {
    return localStorage.getItem('shengying.muted') === '1'
  } catch {
    return false
  }
}

export const usePlayer = create<PlayerState>(() => ({
  queue: [],
  index: -1,
  current: null,
  isPlaying: false,
  isLoading: false,
  error: null,
  currentTime: 0,
  duration: 0,
  volume: initialVolume(),
  muted: initialMuted(),
  mode: 'loop'
}))

let audioElement: HTMLAudioElement | null = null
let loadGeneration = 0

function audioErrorText(audio: HTMLAudioElement): string {
  const code = audio.error?.code
  if (code === 2) return '网络错误，音频加载失败'
  if (code === 3) return '音频解码失败'
  if (code === 4) return '无法播放这个音频（文件可能已移动，或格式不受支持）'
  return '播放失败'
}

function getAudio(): HTMLAudioElement {
  if (audioElement) return audioElement
  const state = usePlayer.getState()
  const audio = new Audio()
  audio.preload = 'auto'
  audio.volume = state.volume
  audio.muted = state.muted
  audioElement = audio

  audio.addEventListener('play', () => usePlayer.setState({ isPlaying: true }))
  audio.addEventListener('pause', () => usePlayer.setState({ isPlaying: false }))
  audio.addEventListener('playing', () => usePlayer.setState({ isPlaying: true, isLoading: false, error: null }))
  audio.addEventListener('waiting', () => usePlayer.setState({ isLoading: true }))
  audio.addEventListener('canplay', () => usePlayer.setState({ isLoading: false }))
  audio.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      usePlayer.setState({ duration: audio.duration })
    }
  })
  audio.addEventListener('durationchange', () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      usePlayer.setState({ duration: audio.duration })
    }
  })
  audio.addEventListener('timeupdate', () => {
    usePlayer.setState({ currentTime: audio.currentTime })
  })
  audio.addEventListener('error', () => {
    if (audio.error?.code === 1) return
    usePlayer.setState({ isPlaying: false, isLoading: false, error: audioErrorText(audio) })
  })
  audio.addEventListener('ended', () => {
    const current = usePlayer.getState()
    if (current.mode === 'one' && current.current) {
      audio.currentTime = 0
      void audio.play().catch(() => undefined)
      return
    }
    const next = nextIndex(true)
    if (next === null) {
      usePlayer.setState({ isPlaying: false })
    } else {
      void startIndex(next)
    }
  })
  return audio
}

function nextIndex(auto: boolean): number | null {
  const { queue, index, mode } = usePlayer.getState()
  if (queue.length === 0) return null
  if (mode === 'shuffle') {
    if (queue.length === 1) return 0
    let candidate = index
    for (let attempts = 0; attempts < 20 && candidate === index; attempts += 1) {
      candidate = Math.floor(Math.random() * queue.length)
    }
    if (candidate === index) candidate = (index + 1) % queue.length
    return candidate
  }
  if (index < queue.length - 1) return index + 1
  if (auto || mode === 'loop') return 0
  return 0
}

function buildHistory(track: TrackRef) {
  const subtitle = [track.artist, track.part || track.album].filter(Boolean).join(' · ')
  return {
    key: `audio:${track.key}`,
    kind: 'audio' as const,
    title: track.title,
    subtitle,
    payload: track
  }
}

async function startIndex(index: number): Promise<void> {
  const state = usePlayer.getState()
  const track = state.queue[index]
  if (!track) {
    usePlayer.setState({ current: null, isPlaying: false, isLoading: false })
    return
  }
  const loadId = ++loadGeneration
  const audio = getAudio()
  audio.pause()
  audio.removeAttribute('src')
  audio.load()

  usePlayer.setState({
    index,
    current: track,
    error: null,
    isLoading: true,
    isPlaying: false,
    currentTime: 0,
    duration: track.duration ?? 0
  })

  try {
    let url: string
    if (track.source === 'local') {
      if (!track.path) throw new Error('缺少本地音频文件路径')
      url = localMedia(track.path)
    } else {
      if (!track.bvid || !track.cid) throw new Error('缺少 B 站视频信息')
      const info = await window.music.bilibili.resolveAudio(track.bvid, track.cid)
      if (loadId !== loadGeneration) return
      url = info.url
    }

    audio.src = url
    audio.load()
    await audio.play()
    if (loadId !== loadGeneration) return
    usePlayer.setState({ isPlaying: true, isLoading: false, error: null })
    void window.music.history.add(buildHistory(track)).catch(() => undefined)
  } catch (error) {
    if (loadId !== loadGeneration) return
    usePlayer.setState({ error: errorText(error), isLoading: false, isPlaying: false })
  }
}

export function playQueue(tracks: TrackRef[], start = 0): void {
  if (tracks.length === 0) return
  const index = Math.max(0, Math.min(tracks.length - 1, start))
  usePlayer.setState({ queue: [...tracks], index })
  void startIndex(index)
}

export function playSingle(track: TrackRef): void {
  playQueue([track], 0)
}

export function togglePlay(): void {
  const state = usePlayer.getState()
  if (!state.current) {
    if (state.queue.length > 0) void startIndex(Math.max(0, state.index))
    return
  }
  const audio = getAudio()
  if (audio.paused) {
    void audio.play().catch((error) => {
      usePlayer.setState({ error: errorText(error) })
    })
  } else {
    audio.pause()
  }
}

export function pauseAudio(): void {
  if (audioElement && !audioElement.paused) audioElement.pause()
}

export function nextTrack(): void {
  const next = nextIndex(false)
  if (next !== null) void startIndex(next)
}

export function prevTrack(): void {
  const audio = getAudio()
  if (audio.currentTime > 3) {
    audio.currentTime = 0
    usePlayer.setState({ currentTime: 0 })
    return
  }
  const { index, queue, mode } = usePlayer.getState()
  if (queue.length === 0) return
  let previous: number
  if (mode === 'shuffle' && queue.length > 1) {
    previous = Math.floor(Math.random() * queue.length)
    if (previous === index) previous = (index + 1) % queue.length
  } else {
    previous = index <= 0 ? queue.length - 1 : index - 1
  }
  void startIndex(previous)
}

export function seekTo(seconds: number): void {
  const audio = getAudio()
  const { duration } = usePlayer.getState()
  const value = Math.max(0, Math.min(Number.isFinite(duration) && duration > 0 ? duration : seconds, seconds))
  audio.currentTime = value
  usePlayer.setState({ currentTime: value })
}

export function setVolume(volume: number): void {
  const value = Math.max(0, Math.min(1, volume))
  const audio = getAudio()
  audio.volume = value
  if (value > 0 && audio.muted) audio.muted = false
  usePlayer.setState({ volume: value, muted: audio.muted })
  try {
    localStorage.setItem('shengying.volume', String(value))
  } catch {
    // ignore
  }
}

export function toggleMute(): void {
  const audio = getAudio()
  audio.muted = !audio.muted
  usePlayer.setState({ muted: audio.muted })
  try {
    localStorage.setItem('shengying.muted', audio.muted ? '1' : '0')
  } catch {
    // ignore
  }
}

export function cyclePlayMode(): void {
  const mode = usePlayer.getState().mode
  const next: PlayMode = mode === 'loop' ? 'one' : mode === 'one' ? 'shuffle' : 'loop'
  usePlayer.setState({ mode: next })
}

export function jumpToQueueIndex(index: number): void {
  const { queue } = usePlayer.getState()
  if (index < 0 || index >= queue.length) return
  void startIndex(index)
}

export function clearQueue(): void {
  loadGeneration += 1
  if (audioElement) {
    audioElement.pause()
    audioElement.removeAttribute('src')
    audioElement.load()
  }
  usePlayer.setState({ queue: [], index: -1, current: null, isPlaying: false, isLoading: false, error: null, currentTime: 0, duration: 0 })
}

export function retryCurrent(): void {
  const { queue, index } = usePlayer.getState()
  if (queue.length > 0 && index >= 0) void startIndex(index)
}
