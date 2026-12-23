import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join, resolve } from 'node:path'
import type { AppDatabase } from './db'
import type { FolderInfo, ScanProgress, ScanSummary, TrackRef } from '../shared/types'

const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.m4a',
  '.m4b',
  '.aac',
  '.flac',
  '.wav',
  '.ogg',
  '.oga',
  '.opus'
])

export class LibraryService {
  private readonly coversDir: string
  private scanning = false
  private readonly onProgress: (progress: ScanProgress) => void

  constructor(
    private readonly db: AppDatabase,
    userDataPath: string,
    onProgress: (progress: ScanProgress) => void
  ) {
    this.coversDir = join(userDataPath, 'covers')
    this.onProgress = onProgress
  }

  async initialize(): Promise<void> {
    await mkdir(this.coversDir, { recursive: true })
  }

  listFolders(): FolderInfo[] {
    return this.db.getFolders()
  }

  listTracks(): TrackRef[] {
    return this.db.getTracks()
  }

  async addFolders(paths: string[]): Promise<ScanSummary> {
    const folders: string[] = []
    for (const rawPath of paths) {
      if (typeof rawPath !== 'string' || rawPath.length === 0) continue
      const folder = resolve(rawPath)
      const info = await stat(folder).catch(() => null)
      if (!info || !info.isDirectory()) {
        throw new Error(`不是有效的文件夹：${folder}`)
      }
      this.db.addFolder(folder)
      folders.push(folder)
    }
    if (folders.length === 0) {
      return { added: 0, updated: 0, skipped: 0, removed: 0, failed: 0, total: 0 }
    }
    return this.runScan(folders)
  }

  async rescanAll(): Promise<ScanSummary> {
    return this.runScan(this.db.getFolderPaths())
  }

  removeFolder(path: string): void {
    this.db.removeFolder(resolve(path))
  }

  private async runScan(folders: string[]): Promise<ScanSummary> {
    if (this.scanning) throw new Error('正在扫描本地音乐，请稍候再试')
    this.scanning = true
    const result: ScanSummary = { added: 0, updated: 0, skipped: 0, removed: 0, failed: 0, total: 0 }
    try {
      for (const folder of folders) {
        const summary = await this.scanFolder(folder)
        result.added += summary.added
        result.updated += summary.updated
        result.skipped += summary.skipped
        result.removed += summary.removed
        result.failed += summary.failed
        result.total += summary.total
      }
      return result
    } finally {
      this.scanning = false
    }
  }

  private async walk(folder: string): Promise<string[]> {
    const files: string[] = []
    const pending = [folder]
    while (pending.length > 0) {
      const current = pending.pop()!
      let entries
      try {
        entries = await readdir(current, { withFileTypes: true })
      } catch {
        continue
      }
      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue
        const fullPath = join(current, entry.name)
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules') continue
          pending.push(fullPath)
        } else if (entry.isFile() && AUDIO_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
          files.push(fullPath)
        }
      }
    }
    files.sort()
    return files
  }

  private async scanFolder(folder: string): Promise<ScanSummary> {
    const summary: ScanSummary = { added: 0, updated: 0, skipped: 0, removed: 0, failed: 0, total: 0 }
    const files = await this.walk(folder)
    summary.total = files.length
    const existingRows = this.db.getLocalTrackScanRows(folder)
    const existingByPath = new Map(existingRows.map((row) => [row.path, row]))
    const seen = new Set<string>()

    let done = 0
    this.onProgress({ folder, done, total: files.length, phase: 'scanning' })

    for (const filePath of files) {
      seen.add(filePath)
      try {
        const fileStat = await stat(filePath)
        const existing = existingByPath.get(filePath)
        if (existing && existing.mtime === Math.round(fileStat.mtimeMs) && existing.size === fileStat.size) {
          summary.skipped += 1
        } else {
          const metadata = await this.readMetadata(filePath, fileStat.mtimeMs, fileStat.size)
          this.db.upsertLocalTrack({ ...metadata, folderPath: folder })
          if (existing) summary.updated += 1
          else summary.added += 1
        }
      } catch (error) {
        summary.failed += 1
        console.error('[local-scan] failed:', filePath, error)
      } finally {
        done += 1
        if (done % 5 === 0 || done === files.length) {
          this.onProgress({ folder, done, total: files.length, phase: 'scanning' })
        }
      }
    }

    for (const row of existingRows) {
      if (!seen.has(row.path)) {
        this.db.removeLocalTrack(row.path)
        summary.removed += 1
      }
    }

    this.onProgress({ folder, done: files.length, total: files.length, phase: 'complete' })
    return summary
  }

  private async readMetadata(filePath: string, mtimeMs: number, size: number) {
    const fallbackTitle = basename(filePath, extname(filePath))
    let title = fallbackTitle
    let artist = '未知歌手'
    let album: string | undefined
    let duration: number | undefined
    let coverPath: string | undefined

    try {
      const mm = await import('music-metadata')
      const meta = await mm.parseFile(filePath, { duration: true })
      const common = meta.common
      title = (common.title || '').trim() || fallbackTitle
      artist =
        (common.artist || '').trim() ||
        (common.artists && common.artists.length > 0 ? common.artists.join(' / ') : '').trim() ||
        '未知歌手'
      album = (common.album || '').trim() || undefined
      if (typeof meta.format.duration === 'number' && Number.isFinite(meta.format.duration)) {
        duration = meta.format.duration
      }

      const picture = common.picture?.[0]
      if (picture && picture.data && picture.data.length > 0) {
        let ext = '.jpg'
        const format = (picture.format || '').toLowerCase()
        if (format.includes('png')) ext = '.png'
        else if (format.includes('webp')) ext = '.webp'
        else if (format.includes('gif')) ext = '.gif'
        const coverName = createHash('sha1').update(`${filePath}:${Math.round(mtimeMs)}`).digest('hex') + ext
        const target = join(this.coversDir, coverName)
        if (!existsSync(target)) {
          await writeFile(target, Buffer.from(picture.data))
        }
        coverPath = target
      }
    } catch (error) {
      console.warn('[local-scan] metadata fallback:', filePath, error)
    }

    return {
      path: filePath,
      title,
      artist,
      album,
      duration,
      coverPath,
      mtime: mtimeMs,
      size
    }
  }
}
