export const defaultCategories = [
  'Работа',
  'Личное',
  'Игры',
  'Финансы',
  'Соцсети',
  'Покупки',
  'Другое',
] as const
export const intervals = [1, 2, 5, 10, 15, 30, 60] as const
export const categoryMaxLength = 48
export type Minutes = (typeof intervals)[number]
export type ServiceFields = { name: string; category: string | null; favorite: boolean }
export type AccountFields = { label: string; email: string; password: string; notes: string }
export type Account = AccountFields & { id: string; createdAt: string; updatedAt: string }
export type Service = ServiceFields & { id: string; accounts: Account[] }
export type Vault = { services: Service[]; categories: string[]; minutes: Minutes }
export type PublicAccount = Omit<Account, 'password'>
export type PublicService = ServiceFields & { id: string; accounts: PublicAccount[] }
export type Snapshot = { services: PublicService[]; categories: string[]; minutes: Minutes }
export type Change =
  | { type: 'addCategory'; name: string }
  | { type: 'service'; id?: string; fields: ServiceFields }
  | { type: 'account'; service: string; id?: string; fields: AccountFields }
  | { type: 'deleteService'; id: string }
  | { type: 'deleteAccount'; service: string; id: string }
  | { type: 'minutes'; minutes: Minutes }
export type Auth = 'open' | 'import'
export type WindowAction = 'minimize' | 'maximize' | 'close'
export type Reply<T> = { ok: true; value: T } | { ok: false; error: string }
export interface Bridge {
  status(): Promise<{ legacy: boolean; maximized: boolean }>
  auth(mode: Auth, password?: string): Promise<Reply<Snapshot | null>>
  change(change: Change): Promise<Reply<Snapshot>>
  reveal(id: string): Promise<Reply<string>>
  copy(id: string, field: 'email' | 'password'): Promise<Reply<boolean>>
  backup(password?: string): Promise<Reply<boolean>>
  lock(): void
  activity(): void
  window(action: WindowAction): void
  onLock(cb: (legacy: boolean) => void): () => void
  onMaximized(cb: (maximized: boolean) => void): () => void
}
