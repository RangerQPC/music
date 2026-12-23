import { DatabaseSync } from 'node:sqlite'
import type {
  FolderInfo,
  HistoryAddInput,
  HistoryEntry,
  PlaylistDetail,
  PlaylistItem,
  PlaylistSummary,
  TrackRef,
  VideoHistoryPayload
} from '../shared/types'

interface FolderRow {
  path: string
  added_at: number
  track_count: number
}

interface LocalTrackRow {
  path: string
  folder_path: string
  title: string
  artist: string
  album: string | null
  duration: number | null
  cover_path: string | null
  mtime: number
  size: number
  added_at: number
}

export interface LocalTrackUpsert {
  path: string
  folderPath: string
  title: string
  artist: string
  album?: string
  duration?: number
  coverPath?: string
  mtime: number
  size: number
}

export interface LocalTrackScanRow {
  path: string
  mtime: number
  size: number
}

function asNumber(value: unknown): number {
  return typeof value === 'bigint' ? Number(value) : Number(value ?? 0)
}

export class AppDatabase {
  private readonly db: DatabaseSync

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath)
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
    this.migrate()
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS folders (
        path TEXT PRIMARY KEY,
        added_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_tracks (
        path TEXT PRIMARY KEY,
        folder_path TEXT NOT NULL,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        album TEXT,
        duration REAL,
        cover_path TEXT,
        mtime INTEGER NOT NULL,
        size INTEGER NOT NULL,
        added_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_local_tracks_folder ON local_tracks(folder_path);

      CREATE TABLE IF NOT EXISTS playlists (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS playlist_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
        track_key TEXT NOT NULL,
        track_json TEXT NOT NULL,
        added_at INTEGER NOT NULL,
        UNIQUE(playlist_id, track_key)
      );
      CREATE INDEX IF NOT EXISTS idx_playlist_items_playlist ON playlist_items(playlist_id);

      CREATE TABLE IF NOT EXISTS history (
        key TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        subtitle TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        played_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_history_played_at ON history(played_at DESC);
    `)
  }

  close(): void {
    this.db.close()
  }

  getFolders(): FolderInfo[] {
    const rows = this.db
      .prepare(
        `SELECT f.path, f.added_at,
          (SELECT COUNT(*) FROM local_tracks t WHERE t.folder_path = f.path) AS track_count
         FROM folders f ORDER BY f.added_at ASC`
      )
      .all() as unknown as FolderRow[]
    return rows.map((row) => ({
      path: row.path,
      addedAt: asNumber(row.added_at),
      trackCount: asNumber(row.track_count)
    }))
  }

  getFolderPaths(): string[] {
    const rows = this.db.prepare('SELECT path FROM folders ORDER BY added_at ASC').all() as Array<{ path: string }>
    return rows.map((row) => row.path)
  }

  addFolder(path: string): void {
    this.db.prepare('INSERT OR IGNORE INTO folders(path, added_at) VALUES (?, ?)').run(path, Date.now())
  }

  removeFolder(path: string): void {
    this.db.prepare('DELETE FROM local_tracks WHERE folder_path = ?').run(path)
    this.db.prepare('DELETE FROM folders WHERE path = ?').run(path)
  }

  getTracks(): TrackRef[] {
    const rows = this.db
      .prepare(
        `SELECT path, folder_path, title, artist, album, duration, cover_path, mtime, size, added_at
         FROM local_tracks ORDER BY title COLLATE NOCASE ASC`
      )
      .all() as unknown as LocalTrackRow[]
    return rows.map((row) => this.rowToTrack(row))
  }

  getTrackByPath(path: string): TrackRef | undefined {
    const row = this.db
      .prepare(
        `SELECT path, folder_path, title, artist, album, duration, cover_path, mtime, size, added_at
         FROM local_tracks WHERE path = ?`
      )
      .get(path) as unknown as LocalTrackRow | undefined
    return row ? this.rowToTrack(row) : undefined
  }

  private rowToTrack(row: LocalTrackRow): TrackRef {
    return {
      key: `local:${row.path}`,
      source: 'local',
      title: row.title,
      artist: row.artist,
      album: row.album ?? undefined,
      duration: row.duration ?? undefined,
      coverPath: row.cover_path ?? undefined,
      path: row.path
    }
  }

  getLocalTrackScanRows(folderPath: string): LocalTrackScanRow[] {
    const rows = this.db
      .prepare('SELECT path, mtime, size FROM local_tracks WHERE folder_path = ?')
      .all(folderPath) as unknown as Array<{ path: string; mtime: number; size: number }>
    return rows.map((row) => ({ path: row.path, mtime: asNumber(row.mtime), size: asNumber(row.size) }))
  }

  upsertLocalTrack(entry: LocalTrackUpsert): void {
    this.db
      .prepare(
        `INSERT INTO local_tracks
          (path, folder_path, title, artist, album, duration, cover_path, mtime, size, added_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(path) DO UPDATE SET
           folder_path = excluded.folder_path,
           title = excluded.title,
           artist = excluded.artist,
           album = excluded.album,
           duration = excluded.duration,
           cover_path = excluded.cover_path,
           mtime = excluded.mtime,
           size = excluded.size`
      )
      .run(
        entry.path,
        entry.folderPath,
        entry.title,
        entry.artist,
        entry.album ?? null,
        entry.duration ?? null,
        entry.coverPath ?? null,
        Math.round(entry.mtime),
        entry.size,
        Date.now()
      )
  }

  removeLocalTrack(path: string): void {
    this.db.prepare('DELETE FROM local_tracks WHERE path = ?').run(path)
  }

  // ---------------------------------------------------------------------------
  // Playlists
  // ---------------------------------------------------------------------------

  listPlaylists(): PlaylistSummary[] {
    const rows = this.db
      .prepare(
        `SELECT p.id, p.name, p.created_at,
           (SELECT COUNT(*) FROM playlist_items i WHERE i.playlist_id = p.id) AS count
         FROM playlists p ORDER BY p.created_at ASC`
      )
      .all() as unknown as Array<{ id: number; name: string; created_at: number; count: number }>
    return rows.map((row) => ({
      id: asNumber(row.id),
      name: row.name,
      createdAt: asNumber(row.created_at),
      count: asNumber(row.count)
    }))
  }

  createPlaylist(name: string): PlaylistSummary {
    const clean = name.trim()
    if (!clean) throw new Error('歌单名不能为空')
    if (clean.length > 60) throw new Error('歌单名太长（最多 60 个字符）')
    const createdAt = Date.now()
    const result = this.db.prepare('INSERT INTO playlists(name, created_at) VALUES (?, ?)').run(clean, createdAt)
    const id = asNumber(result.lastInsertRowid)
    return { id, name: clean, count: 0, createdAt }
  }

  getPlaylist(id: number): PlaylistDetail {
    const summary = this.listPlaylists().find((playlist) => playlist.id === id)
    if (!summary) throw new Error('歌单不存在')
    const rows = this.db
      .prepare(
        `SELECT id, playlist_id, track_json FROM playlist_items
         WHERE playlist_id = ? ORDER BY id ASC`
      )
      .all(id) as unknown as Array<{ id: number; playlist_id: number; track_json: string }>
    const items: PlaylistItem[] = []
    for (const row of rows) {
      try {
        const track = JSON.parse(row.track_json) as TrackRef
        items.push({ id: asNumber(row.id), playlistId: asNumber(row.playlist_id), track })
      } catch {
        // Skip a broken row rather than losing the whole playlist.
      }
    }
    return { ...summary, items }
  }

  renamePlaylist(id: number, name: string): void {
    const clean = name.trim()
    if (!clean) throw new Error('歌单名不能为空')
    if (clean.length > 60) throw new Error('歌单名太长（最多 60 个字符）')
    this.db.prepare('UPDATE playlists SET name = ? WHERE id = ?').run(clean, id)
  }

  removePlaylist(id: number): void {
    this.db.prepare('DELETE FROM playlist_items WHERE playlist_id = ?').run(id)
    this.db.prepare('DELETE FROM playlists WHERE id = ?').run(id)
  }

  addPlaylistTrack(id: number, track: TrackRef): void {
    const exists = this.db.prepare('SELECT id FROM playlists WHERE id = ?').get(id)
    if (!exists) throw new Error('歌单不存在')
    if (!track || typeof track.key !== 'string' || typeof track.title !== 'string') {
      throw new Error('无效的曲目')
    }
    this.db
      .prepare(
        `INSERT OR IGNORE INTO playlist_items(playlist_id, track_key, track_json, added_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(id, track.key, JSON.stringify(track), Date.now())
  }

  removePlaylistItem(itemId: number): void {
    this.db.prepare('DELETE FROM playlist_items WHERE id = ?').run(itemId)
  }

  // ---------------------------------------------------------------------------
  // Play history
  // ---------------------------------------------------------------------------

  getHistory(limit = 300): HistoryEntry[] {
    const rows = this.db
      .prepare('SELECT key, kind, title, subtitle, payload_json, played_at FROM history ORDER BY played_at DESC LIMIT ?')
      .all(limit) as unknown as Array<{
        key: string
        kind: 'audio' | 'video'
        title: string
        subtitle: string
        payload_json: string
        played_at: number
      }>
    const entries: HistoryEntry[] = []
    for (const row of rows) {
      try {
        const payload = JSON.parse(row.payload_json) as TrackRef | VideoHistoryPayload
        entries.push({
          key: row.key,
          kind: row.kind,
          title: row.title,
          subtitle: row.subtitle,
          payload,
          playedAt: asNumber(row.played_at)
        })
      } catch {
        // ignore broken row
      }
    }
    return entries
  }

  addHistory(entry: HistoryAddInput): void {
    this.db
      .prepare(
        `INSERT INTO history(key, kind, title, subtitle, payload_json, played_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           kind = excluded.kind,
           title = excluded.title,
           subtitle = excluded.subtitle,
           payload_json = excluded.payload_json,
           played_at = excluded.played_at`
      )
      .run(
        entry.key,
        entry.kind,
        entry.title,
        entry.subtitle,
        JSON.stringify(entry.payload),
        Date.now()
      )
    this.db.exec(`DELETE FROM history WHERE key NOT IN (
      SELECT key FROM history ORDER BY played_at DESC LIMIT 500
    )`)
  }

  clearHistory(): void {
    this.db.exec('DELETE FROM history')
  }
}
