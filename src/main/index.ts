import { app, BrowserWindow, ipcMain, session, shell } from 'electron'
import { join } from 'node:path'
import { findAniListByMal, searchAniList } from './anilist'
import { fetchMalList } from './mal'
import { relayStatus, startRelay, stopRelay } from './relay'
import { startTurn, stopTurn, turnStatus } from './turn'
import type { MediaType, RelayStatus, SearchInput } from '../shared/types'

const isDev = !app.isPackaged

let mainWindow: BrowserWindow | null = null

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

/** Voice calls need microphone access inside our own window only. */
function allowMicrophone(): void {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media' || permission === 'clipboard-sanitized-write')
  })
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return permission === 'media' || permission === 'clipboard-sanitized-write'
  })
}

function openExternal(url: string): void {
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:') void shell.openExternal(parsed.toString())
  } catch {
    // ignore malformed URLs
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1080,
    minHeight: 720,
    show: false,
    backgroundColor: '#000000',
    title: 'Otalk',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#000000',
      symbolColor: '#f4efe4',
      height: 42
    },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const current = mainWindow?.webContents.getURL()
    if (url !== current) {
      event.preventDefault()
      openExternal(url)
    }
  })

  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    app.setAppUserModelId('com.otalk.desktop')
    allowMicrophone()

    ipcMain.handle('anilist:search', (_event, input: SearchInput) => searchAniList(input))
    ipcMain.handle('anilist:byMal', (_event, ids: number[], type: MediaType) => findAniListByMal(ids, type))
    ipcMain.handle('mal:fetchList', (_event, username: string) => fetchMalList(username))
    ipcMain.handle('relay:status', () => ({ ...relayStatus(), turn: turnStatus() }) as RelayStatus)
    ipcMain.handle('relay:start', async (_event, port?: number) => {
      const status = await startRelay(port)
      if (!status.running) return status
      return { ...status, turn: await startTurn() } as RelayStatus
    })
    ipcMain.handle('relay:stop', async () => {
      stopTurn()
      return { ...(await stopRelay()), turn: turnStatus() } as RelayStatus
    })

    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
}

app.on('window-all-closed', () => {
  stopTurn()
  void stopRelay().catch(() => undefined)
  if (process.platform !== 'darwin') app.quit()
})
