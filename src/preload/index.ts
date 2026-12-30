import { contextBridge, ipcRenderer as ipc } from 'electron'
import type { Bridge } from '../shared/types'

function listen(channel: string, cb: (state: boolean) => void) {
  const listener = (_: unknown, state: boolean) => cb(state)
  ipc.on(channel, listener)
  return () => {
    ipc.removeListener(channel, listener)
  }
}
const api: Bridge = {
  status: () => ipc.invoke('status'),
  auth: (mode, password) => ipc.invoke('auth', mode, password),
  change: (change) => ipc.invoke('change', change),
  reveal: (id) => ipc.invoke('reveal', id),
  copy: (id, field) => ipc.invoke('copy', id, field),
  backup: (password) => ipc.invoke('backup', password),
  lock: () => ipc.send('lock'),
  activity: () => ipc.send('activity'),
  window: (action) => ipc.send('window', action),
  onLock: (cb) => listen('locked', cb),
  onMaximized: (cb) => listen('maximized', cb),
}
contextBridge.exposeInMainWorld('velora', api)
