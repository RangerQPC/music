export type PageKey = 'local' | 'bilibili' | 'video' | 'playlists' | 'history'

export type AppView = { name: PageKey } | { name: 'playlist'; id: number }
