import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import {
  atomicWrite,
  decrypt,
  derive,
  encrypt,
  isPortable,
  legacyFile,
  localSecrets,
  type KeyProtection,
  readEncrypted,
  type Secrets,
  UserError,
} from './crypto'
import { changeSchema, idSchema, uniqueCategories, vaultSchema } from './schema'
import type { Snapshot, Vault, Change } from '../shared/types'

function find<T extends { id: string }>(items: T[], id: string) {
  const result = items.find((item) => item.id === id)
  if (!result) throw new UserError('Запись не найдена.')
  return result
}
function apply(data: Vault, change: Change) {
  switch (change.type) {
    case 'minutes':
      data.minutes = change.minutes
      break
    case 'addCategory':
      if (!uniqueCategories([...data.categories, change.name]))
        throw new UserError('Такое название категории уже используется.')
      data.categories.push(change.name)
      break
    case 'service': {
      if (change.fields.category !== null && !data.categories.includes(change.fields.category))
        throw new UserError('Категория не найдена.')
      if (
        data.services.some(
          (s) => s.id !== change.id && s.name.toLowerCase() === change.fields.name.toLowerCase(),
        )
      )
        throw new UserError('Сервис с таким названием уже есть.')
      if (change.id) Object.assign(find(data.services, change.id), change.fields)
      else data.services.push({ ...change.fields, id: randomUUID(), accounts: [] })
      break
    }
    case 'deleteService':
      data.services = data.services.filter((s) => s.id !== change.id)
      break
    case 'account': {
      const { accounts } = find(data.services, change.service)
      const now = new Date().toISOString()
      if (change.id) Object.assign(find(accounts, change.id), change.fields, { updatedAt: now })
      else accounts.push({ ...change.fields, id: randomUUID(), createdAt: now, updatedAt: now })
      break
    }
    case 'deleteAccount': {
      const service = find(data.services, change.service)
      service.accounts = service.accounts.filter((a) => a.id !== change.id)
    }
  }
}

export class VaultStore {
  private live?: { data: Vault; secrets: Secrets }
  private revision = 0
  constructor(
    readonly file: string,
    private readonly protector: KeyProtection,
  ) {}
  get legacy() {
    return this.exists && legacyFile(this.file)
  }
  get exists() {
    return existsSync(this.file)
  }
  get minutes() {
    return this.live?.data.minutes
  }
  get session() {
    if (!this.live) throw new UserError('Хранилище заблокировано.')
    return this.live
  }
  lock() {
    this.revision++
    this.live?.secrets.key.fill(0)
    this.live = undefined
  }
  private snapshot(): Snapshot {
    const { services, minutes, categories } = this.session.data
    return {
      minutes,
      categories: [...categories],
      services: services.map((s) => ({
        ...s,
        accounts: s.accounts.map(({ password: _secret, ...visible }) => visible),
      })),
    }
  }
  async open(password = '', source?: string) {
    if (typeof password !== 'string' || password.length > 1024) throw new UserError('Проверьте пароль.')
    const revision = this.revision
    const contents = source || this.exists ? readEncrypted(source || this.file) : undefined
    const opened = contents ? await decrypt(contents, password, this.protector) : undefined
    const rewrite = !!source || !contents || isPortable(contents)
    let secrets = opened?.secrets
    try {
      const parsed = vaultSchema.safeParse(opened ? opened.data : { services: [], minutes: 5 })
      if (!parsed.success) throw new UserError('Структура хранилища повреждена.')
      if (rewrite) {
        secrets?.key.fill(0)
        secrets = await localSecrets(this.protector)
      }
      if (revision !== this.revision || !secrets) throw new UserError('Операция прервана. Повторите попытку.')
      if (!contents && this.exists) throw new UserError('Хранилище уже существует.')
      if (rewrite) atomicWrite(this.file, encrypt(parsed.data, secrets))
      this.lock()
      this.live = { data: parsed.data, secrets }
      return this.snapshot()
    } catch (e) {
      secrets?.key.fill(0)
      throw e
    }
  }
  change(payload: unknown) {
    const { data, secrets } = this.session
    const parsed = changeSchema.safeParse(payload)
    if (!parsed.success) throw new UserError('Проверьте заполнение полей.')
    const next = structuredClone(data)
    apply(next, parsed.data)
    atomicWrite(this.file, encrypt(next, secrets))
    this.session.data = next
    this.revision++
    return this.snapshot()
  }
  account(id: unknown) {
    const key = idSchema.parse(id)
    for (const s of this.session.data.services) {
      const found = s.accounts.find((a) => a.id === key)
      if (found) return found
    }
    throw new UserError('Запись не найдена.')
  }
  async export(file: string, password = '') {
    const { data, secrets } = this.session
    if (password === '') return atomicWrite(file, encrypt(data, secrets))
    if (typeof password !== 'string' || password.trim().length < 12 || password.length > 1024)
      throw new UserError('Для переносимой копии нужно не менее 12 символов.')
    const revision = this.revision
    const portable = await derive(password)
    try {
      if (revision !== this.revision) throw new UserError('Хранилище изменилось. Повторите экспорт.')
      atomicWrite(file, encrypt(data, portable))
    } finally {
      portable.key.fill(0)
    }
  }
}
