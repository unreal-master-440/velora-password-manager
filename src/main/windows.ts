import { safeStorage } from 'electron'
import { type KeyProtection, UserError } from './crypto'

function checkWindows() {
  if (process.platform !== 'win32' || !safeStorage.isEncryptionAvailable())
    throw new UserError('Защита ключей Windows недоступна. Хранилище не изменено.')
}
export const windowsKeys: KeyProtection = {
  async wrap(key) {
    checkWindows()
    try {
      return await safeStorage.encryptStringAsync(key.toString('base64'))
    } catch {
      throw new UserError('Не удалось защитить ключ в профиле Windows.')
    }
  },
  async unwrap(wrapped) {
    checkWindows()
    try {
      const { result } = await safeStorage.decryptStringAsync(wrapped)
      const key = Buffer.from(result, 'base64')
      if (key.length !== 32) throw new Error()
      return key
    } catch {
      throw new UserError(
        'Не удалось открыть файл в этом профиле Windows. Проверьте учётную запись или восстановите копию.',
      )
    }
  },
}
