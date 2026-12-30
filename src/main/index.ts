import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  powerMonitor,
  session,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from 'electron'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { windowsKeys } from './windows'
import { VaultStore } from './vault'
import { TimedClipboard } from './clipboard'
import { UserError } from './crypto'
import type { Auth, Reply, WindowAction } from '../shared/types'

app.setName('Velora')
const hiddenTest = !app.isPackaged && process.argv.includes('--velora-test-hidden')
const store = new VaultStore(join(app.getPath('userData'), 'vault.enc'), windowsKeys)
const clip = new TimedClipboard(clipboard)
const page = join(__dirname, '../renderer/index.html')
const devUrl = !app.isPackaged && process.env.ELECTRON_RENDERER_URL
const trustedUrl = devUrl ? new URL('/', devUrl).href : pathToFileURL(page).href
let win: BrowserWindow
let lastActivity = Date.now()
let busy = false
let epoch = 0

function needsPassword() {
  try {
    return store.legacy
  } catch {
    return false
  }
}
function lock() {
  epoch++
  store.lock()
  void clip.clear()
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed())
    win.webContents.send('locked', needsPassword())
}
function idleCheck() {
  if (store.minutes && Date.now() - lastActivity >= store.minutes * 60_000) lock()
}
function trusted(e: IpcMainEvent | IpcMainInvokeEvent) {
  return (
    !win.isDestroyed() &&
    e.sender === win.webContents &&
    e.senderFrame === win.webContents.mainFrame &&
    e.senderFrame.url === trustedUrl
  )
}
function handle<T, A extends unknown[]>(channel: string, fn: (...args: A) => T | Promise<T>) {
  ipcMain.handle(channel, async (event, ...args: A): Promise<Reply<T>> => {
    try {
      if (!trusted(event)) throw new UserError('Доступ запрещён.')
      idleCheck()
      return { ok: true, value: await fn(...args) }
    } catch (e) {
      return {
        ok: false,
        error: e instanceof UserError ? e.message : 'Операция не удалась. Проверьте файл и доступ к диску.',
      }
    }
  })
}
const filters = [{ name: 'Зашифрованное хранилище Velora', extensions: ['enc'] }]
async function authenticate(mode: Auth, password = '') {
  if (busy || !['open', 'import'].includes(mode)) throw new UserError('Операция недоступна.')
  const start = epoch
  busy = true
  try {
    let source: string | undefined
    if (mode === 'import') {
      const choice = await dialog.showOpenDialog(win, {
        title: 'Открыть резервную копию',
        filters,
        properties: ['openFile'],
      })
      if (choice.canceled || epoch !== start) return null
      source = choice.filePaths[0]
      if (store.exists) {
        const confirm = await dialog.showMessageBox(win, {
          type: 'warning',
          title: 'Импорт',
          message: 'Заменить текущее хранилище?',
          detail: 'Все текущие записи будут заменены данными из копии. Это действие нельзя отменить.',
          buttons: ['Отмена', 'Заменить'],
          defaultId: 0,
          cancelId: 0,
        })
        if (confirm.response !== 1 || epoch !== start) return null
      }
    }
    const data = await store.open(password, source)
    await clip.clear()
    if (start !== epoch) return null
    lastActivity = Date.now()
    return data
  } finally {
    busy = false
  }
}

function registerIPC() {
  ipcMain.handle('status', (e) =>
    trusted(e) ? { legacy: needsPassword(), maximized: win.isMaximized() } : null,
  )
  handle('auth', authenticate)
  handle('change', (change: unknown) => store.change(change))
  handle('reveal', (id: unknown) => store.account(id).password)
  handle('copy', async (id: unknown, field: unknown) => {
    if (field !== 'email' && field !== 'password') throw new UserError('Неверное поле.')
    await clip.copy(store.account(id)[field], field === 'password')
    return true
  })
  handle('backup', async (password?: string) => {
    if (!store.minutes) throw new UserError('Хранилище заблокировано.')
    const start = epoch
    const choice = await dialog.showSaveDialog(win, {
      title: 'Сохранить резервную копию',
      filters,
      defaultPath: 'vault.enc',
    })
    if (choice.canceled || !choice.filePath || start !== epoch) return false
    if (resolve(choice.filePath).toLowerCase() === resolve(store.file).toLowerCase())
      throw new UserError('Выберите другой файл для копии.')
    await store.export(choice.filePath, password)
    return true
  })
  ipcMain.on('lock', (e) => {
    if (trusted(e)) lock()
  })
  ipcMain.on('activity', (e) => {
    if (trusted(e) && win.isFocused()) {
      idleCheck()
      lastActivity = Date.now()
    }
  })
  ipcMain.on('window', (e, action: WindowAction) => {
    if (!trusted(e)) return
    if (action === 'minimize') win.minimize()
    if (action === 'maximize') win.isMaximized() ? win.unmaximize() : win.maximize()
    if (action === 'close') win.close()
  })
}

function showWindow() {
  Menu.setApplicationMenu(null)
  const isolated = session.fromPartition('velora', { cache: false })
  isolated.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  isolated.setPermissionCheckHandler(() => false)
  if (!devUrl)
    isolated.webRequest.onBeforeRequest(
      { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
      (_details, cb) => cb({ cancel: true }),
    )
  win = new BrowserWindow({
    width: 1240,
    height: 816,
    minWidth: 900,
    minHeight: 620,
    show: false,
    frame: false,
    backgroundColor: '#0B0D12',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      session: isolated,
      devTools: !app.isPackaged,
      spellcheck: false,
    },
  })
  if (!hiddenTest) win.once('ready-to-show', () => win.show())
  win.on('maximize', () => win.webContents.send('maximized', true))
  win.on('unmaximize', () => win.webContents.send('maximized', false))
  win.once('close', (event) => {
    event.preventDefault()
    lock()
    void clip.clear().finally(() => {
      if (!win.isDestroyed()) win.destroy()
    })
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('did-start-navigation', (_event, _url, inPlace, main) => {
    if (main && !inPlace) lock()
  })
  win.webContents.on('render-process-gone', lock)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.control && input.code === 'KeyL') {
      event.preventDefault()
      lock()
    }
  })
  void win.loadURL(trustedUrl)
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(() => {
    app.setAppUserModelId('app.velora.vault')
    registerIPC()
    showWindow()
    powerMonitor.on('suspend', lock)
    powerMonitor.on('lock-screen', lock)
    setInterval(idleCheck, 1000).unref()
  })
}
