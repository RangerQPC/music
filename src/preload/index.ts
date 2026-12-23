import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { MusicAPI, ScanProgress } from '../shared/types'

const api: MusicAPI = {
  getRuntime: () => ipcRenderer.invoke('app:runtime'),

  local: {
    chooseFolders: () => ipcRenderer.invoke('local:chooseFolders'),
    addFolders: (paths) => ipcRenderer.invoke('local:addFolders', paths),
    listFolders: () => ipcRenderer.invoke('local:listFolders'),
    removeFolder: (path) => ipcRenderer.invoke('local:removeFolder', path),
    listTracks: () => ipcRenderer.invoke('local:listTracks'),
    rescan: () => ipcRenderer.invoke('local:rescan'),
    onScanProgress: (callback) => {
      const listener = (_event: IpcRendererEvent, progress: ScanProgress) => callback(progress)
      ipcRenderer.on('local:scan-progress', listener)
      return () => ipcRenderer.removeListener('local:scan-progress', listener)
    }
  },

  bilibili: {
    status: () => ipcRenderer.invoke('bili:status'),
    login: () => ipcRenderer.invoke('bili:login'),
    logout: () => ipcRenderer.invoke('bili:logout'),
    search: (keyword, page) => ipcRenderer.invoke('bili:search', keyword, page),
    getVideo: (bvid) => ipcRenderer.invoke('bili:getVideo', bvid),
    resolveAudio: (bvid, cid) => ipcRenderer.invoke('bili:resolveAudio', bvid, cid)
  },

  video: {
    sources: () => ipcRenderer.invoke('video:sources'),
    search: (keyword, page) => ipcRenderer.invoke('video:search', keyword, page),
    detail: (sourceId, vodId) => ipcRenderer.invoke('video:detail', sourceId, vodId)
  },

  playlists: {
    list: () => ipcRenderer.invoke('playlists:list'),
    create: (name) => ipcRenderer.invoke('playlists:create', name),
    get: (id) => ipcRenderer.invoke('playlists:get', id),
    rename: (id, name) => ipcRenderer.invoke('playlists:rename', id, name),
    remove: (id) => ipcRenderer.invoke('playlists:remove', id),
    addTrack: (id, track) => ipcRenderer.invoke('playlists:addTrack', id, track),
    removeItem: (itemId) => ipcRenderer.invoke('playlists:removeItem', itemId)
  },

  history: {
    list: () => ipcRenderer.invoke('history:list'),
    add: (entry) => ipcRenderer.invoke('history:add', entry),
    clear: () => ipcRenderer.invoke('history:clear')
  }
}

contextBridge.exposeInMainWorld('music', api)
