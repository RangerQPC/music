import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  shell
} from 'electron'
import { AppDatabase } from './db'
import { LibraryService } from './library'
import { MediaProxy } from './mediaProxy'
import { BilibiliService } from './bilibili'
import { VideoService } from './video'
import type { HistoryAddInput, TrackRef } from '../shared/types'

const APP_DATA_DIR = process.env.SHENGYING_USER_DATA || join(app.getPath('appData'), 'ShengYing')

app.setName('声影')
app.setPath('userData', APP_DATA_DIR)
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

let mainWindow: BrowserWindow | null = null
let database: AppDatabase | null = null
let library: LibraryService | null = null
let proxy: MediaProxy | null = null
let bilibili: BilibiliService | null = null
let videos: VideoService | null = null

function sendToRenderer(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload)
}

function createWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show()
    return
  }
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    title: '声影',
    backgroundColor: '#0b0b0f',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 18 },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false
    }
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') {
      mainWindow?.webContents.toggleDevTools()
    }
  })
}

function registerIpc(): void {
  if (!library || !bilibili || !videos || !proxy) throw new Error('服务尚未初始化')

  ipcMain.handle('app:runtime', () => ({
    proxyBase: proxy!.baseUrl,
    platform: process.platform,
    version: app.getVersion()
  }))

  // -------------------------------------------------------------------------
  // Local library
  // -------------------------------------------------------------------------
  ipcMain.handle('local:chooseFolders', async () => {
    const options: Electron.OpenDialogOptions = {
      title: '选择音乐文件夹',
      buttonLabel: '添加到音乐库',
      properties: ['openDirectory', 'multiSelections']
    }
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null
    return library!.addFolders(result.filePaths)
  })
  ipcMain.handle('local:addFolders', async (_event, paths: string[]) => {
    if (!Array.isArray(paths)) throw new Error('参数格式错误')
    return library!.addFolders(paths)
  })
  ipcMain.handle('local:listFolders', () => library!.listFolders())
  ipcMain.handle('local:removeFolder', (_event, path: string) => {
    if (typeof path !== 'string') throw new Error('参数格式错误')
    library!.removeFolder(path)
  })
  ipcMain.handle('local:listTracks', () => library!.listTracks())
  ipcMain.handle('local:rescan', () => library!.rescanAll())

  // -------------------------------------------------------------------------
  // Bilibili
  // -------------------------------------------------------------------------
  ipcMain.handle('bili:status', () => bilibili!.status())
  ipcMain.handle('bili:login', () => bilibili!.login(mainWindow))
  ipcMain.handle('bili:logout', () => bilibili!.logout())
  ipcMain.handle('bili:search', (_event, keyword: string, page: number) => {
    if (typeof keyword !== 'string') throw new Error('参数格式错误')
    return bilibili!.search(keyword, Number(page) || 1)
  })
  ipcMain.handle('bili:getVideo', (_event, bvid: string) => {
    if (typeof bvid !== 'string') throw new Error('参数格式错误')
    return bilibili!.getVideo(bvid)
  })
  ipcMain.handle('bili:resolveAudio', (_event, bvid: string, cid: number) => {
    if (typeof bvid !== 'string') throw new Error('参数格式错误')
    return bilibili!.resolveAudio(bvid, Number(cid))
  })

  // -------------------------------------------------------------------------
  // Video sources
  // -------------------------------------------------------------------------
  ipcMain.handle('video:sources', () => videos!.sources())
  ipcMain.handle('video:search', (_event, keyword: string, page: number) => {
    if (typeof keyword !== 'string') throw new Error('参数格式错误')
    return videos!.search(keyword, Number(page) || 1)
  })
  ipcMain.handle('video:detail', (_event, sourceId: string, vodId: string) => {
    if (typeof sourceId !== 'string' || typeof vodId !== 'string') throw new Error('参数格式错误')
    return videos!.detail(sourceId, vodId)
  })

  // -------------------------------------------------------------------------
  // Playlists
  // -------------------------------------------------------------------------
  ipcMain.handle('playlists:list', () => database!.listPlaylists())
  ipcMain.handle('playlists:create', (_event, name: string) => {
    if (typeof name !== 'string') throw new Error('参数格式错误')
    return database!.createPlaylist(name)
  })
  ipcMain.handle('playlists:get', (_event, id: number) => database!.getPlaylist(Number(id)))
  ipcMain.handle('playlists:rename', (_event, id: number, name: string) => {
    if (typeof name !== 'string') throw new Error('参数格式错误')
    database!.renamePlaylist(Number(id), name)
  })
  ipcMain.handle('playlists:remove', (_event, id: number) => database!.removePlaylist(Number(id)))
  ipcMain.handle('playlists:addTrack', (_event, id: number, track: TrackRef) => {
    if (!track || typeof track !== 'object') throw new Error('参数格式错误')
    database!.addPlaylistTrack(Number(id), track)
  })
  ipcMain.handle('playlists:removeItem', (_event, itemId: number) => database!.removePlaylistItem(Number(itemId)))

  // -------------------------------------------------------------------------
  // History
  // -------------------------------------------------------------------------
  ipcMain.handle('history:list', () => database!.getHistory())
  ipcMain.handle('history:add', (_event, entry: HistoryAddInput) => {
    if (!entry || typeof entry !== 'object' || typeof entry.key !== 'string') throw new Error('参数格式错误')
    database!.addHistory(entry)
  })
  ipcMain.handle('history:clear', () => database!.clearHistory())
}

async function startServices(): Promise<void> {
  mkdirSync(APP_DATA_DIR, { recursive: true })
  database = new AppDatabase(join(APP_DATA_DIR, 'shengying.sqlite'))
  proxy = new MediaProxy()
  await proxy.start()
  bilibili = new BilibiliService(proxy)
  videos = new VideoService()
  library = new LibraryService(database, APP_DATA_DIR, (progress) => {
    sendToRenderer('local:scan-progress', progress)
  })
  await library.initialize()
  registerIpc()
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(async () => {
    try {
      if (process.platform === 'darwin' && app.dock) {
        app.dock.setIcon(join(__dirname, '../../build/icon.png'))
      }
    } catch {
      // The dock icon is cosmetic; startup should continue if it is unavailable.
    }
    try {
      await startServices()
    } catch (error) {
      console.error('[main] startup failed:', error)
      dialog.showErrorBox('声影启动失败', error instanceof Error ? error.message : String(error))
      app.quit()
      return
    }
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  }).catch((error) => console.error('[main] failed:', error))

  app.on('window-all-closed', () => {
    // On macOS the process stays around until the user explicitly quits.
  })

  app.on('before-quit', () => {
    void proxy?.stop()
    try {
      database?.close()
    } catch {
      // ignore
    }
  })
}
