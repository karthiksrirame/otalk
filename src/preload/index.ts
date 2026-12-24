import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopApi, MediaType, SearchInput } from '../shared/types'

const api: DesktopApi = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  },
  anilist: {
    search: (input: SearchInput) => ipcRenderer.invoke('anilist:search', input),
    byMal: (ids: number[], type: MediaType) => ipcRenderer.invoke('anilist:byMal', ids, type)
  },
  mal: {
    fetchList: (username: string) => ipcRenderer.invoke('mal:fetchList', username)
  },
  relay: {
    status: () => ipcRenderer.invoke('relay:status'),
    start: (port?: number) => ipcRenderer.invoke('relay:start', port),
    stop: () => ipcRenderer.invoke('relay:stop')
  }
}

contextBridge.exposeInMainWorld('otalk', api)
