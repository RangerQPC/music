import { create } from 'zustand'
import type { PlaylistSummary, TrackRef } from '@shared/types'

interface UiToast {
  id: number
  message: string
  tone: 'info' | 'error' | 'success'
}

interface UiState {
  toast: UiToast | null
  toastId: number
  showToast: (message: string, tone?: UiToast['tone']) => void
  clearToast: () => void

  addTrackPicker: TrackRef | null
  openAddTrackPicker: (track: TrackRef) => void
  closeAddTrackPicker: () => void

  createPlaylistOpen: boolean
  openCreatePlaylist: () => void
  closeCreatePlaylist: () => void

  createdPlaylist: PlaylistSummary | null
  setCreatedPlaylist: (playlist: PlaylistSummary | null) => void

  dataVersion: number
  bumpDataVersion: () => void
}

export const useUi = create<UiState>((set, get) => ({
  toast: null,
  toastId: 0,
  showToast: (message, tone = 'info') => {
    const id = get().toastId + 1
    set({ toast: { id, message, tone }, toastId: id })
    window.setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null })
    }, 3600)
  },
  clearToast: () => set({ toast: null }),

  addTrackPicker: null,
  openAddTrackPicker: (track) => set({ addTrackPicker: track }),
  closeAddTrackPicker: () => set({ addTrackPicker: null }),

  createPlaylistOpen: false,
  openCreatePlaylist: () => set({ createPlaylistOpen: true }),
  closeCreatePlaylist: () => set({ createPlaylistOpen: false }),

  createdPlaylist: null,
  setCreatedPlaylist: (playlist) => set({ createdPlaylist: playlist }),

  dataVersion: 0,
  bumpDataVersion: () => set((state) => ({ dataVersion: state.dataVersion + 1 }))
}))
