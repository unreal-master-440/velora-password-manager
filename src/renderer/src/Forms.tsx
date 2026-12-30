import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  AppWindow,
  Check,
  ChevronDown,
  Dices,
  Download,
  FileUp,
  FolderPlus,
  Plus,
  RefreshCw,
  Settings2,
  Timer,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import {
  categoryMaxLength,
  intervals,
  type Change,
  type PublicService,
  type PublicAccount,
  type Minutes,
  type AccountFields,
  type Snapshot,
} from '../../shared/types'
import { api, CheckBox, Modal, Password, Tool, unwrap, useSubmit } from './ui'
import { Brand } from './brands'
import { generate, type Options } from './generator'
import { ImportForm } from './LockScreen'

export type Editor =
  | { kind: 'service'; service?: PublicService; initialCategory?: string | null }
  | {
      kind: 'account'
      service: PublicService
      account?: PublicAccount
      password?: string
      draft?: AccountFields
    }
  | { kind: 'delete'; service: PublicService; account?: PublicAccount }
type Actions = { close: () => void; save: (change: Change) => Promise<void> }
function Generator({ usePassword }: { usePassword: (value: string) => void }) {
  const [opts, setOpts] = useState<Options>({ length: 20, upper: true, digits: true, special: true })
  const [candidate, setCandidate] = useState(() => generate(opts))
  function change(partial: Partial<Options>) {
    const next = { ...opts, ...partial }
    setOpts(next)
    setCandidate(generate(next))
  }
  return (
    <motion.div className="generator" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
      <div className="flex items-center justify-between">
        <label htmlFor="length">Длина пароля</label>
        <b>{opts.length}</b>
      </div>
      <input
        id="length"
        type="range"
        min={12}
        max={64}
        value={opts.length}
        onChange={(e) => change({ length: +e.target.value })}
      />
      <div className="flex gap-4 flex-wrap">
        <CheckBox label="Цифры" checked={opts.digits} onChange={(digits) => change({ digits })} />
        <CheckBox label="Символы" checked={opts.special} onChange={(special) => change({ special })} />
        <CheckBox label="Заглавные" checked={opts.upper} onChange={(upper) => change({ upper })} />
      </div>
      <div className="generated flex items-center gap-2">
        <code className="grow">{candidate}</code>
        <Tool title="Сгенерировать заново" onClick={() => change({})}>
          <RefreshCw />
        </Tool>
      </div>
      <button type="button" className="button soft w-full" onClick={() => usePassword(candidate)}>
        <Check />
        Использовать пароль
      </button>
    </motion.div>
  )
}
type AddCategory = (name: string) => Promise<string>
export function CategoryDialog({
  add,
  close,
  created,
}: {
  add: AddCategory
  close: () => void
  created: (name: string) => void
}) {
  const [name, setName] = useState('')
  const { busy, error, run } = useSubmit()
  return (
    <Modal
      title="Новая категория"
      icon={<FolderPlus />}
      close={() => {
        if (!busy) close()
      }}
    >
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          void run(async () => created(await add(name)))
        }}
      >
        <div className="field">
          <label htmlFor="category-name">Название категории</label>
          <input
            id="category-name"
            data-focus
            required
            maxLength={categoryMaxLength}
            placeholder="Например, Учёба"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" className="button secondary" disabled={busy} onClick={close}>
            Отмена
          </button>
          <button type="submit" className="button primary" disabled={busy || !name.trim()}>
            Создать категорию
          </button>
        </footer>
      </form>
    </Modal>
  )
}

type EditorProps = {
  editor: Editor
  categories: string[]
  addCategory: AddCategory
  close: (draft?: AccountFields) => void
  save: Actions['save']
}
export function EditDialog({ editor, close, save, categories, addCategory }: EditorProps) {
  const { service, kind } = editor
  const account = kind === 'service' ? undefined : editor.account
  const draft = kind === 'account' && !account ? editor.draft : undefined
  const [creatingCategory, setCreatingCategory] = useState(false)
  const [name, setName] = useState(service?.name ?? '')
  const [category, setCategory] = useState<string | null>(
    kind === 'service' ? (service?.category ?? editor.initialCategory ?? null) : null,
  )
  const [favorite, setFavorite] = useState(service?.favorite ?? false)
  const [label, setLabel] = useState(draft?.label ?? account?.label ?? '')
  const [email, setEmail] = useState(draft?.email ?? account?.email ?? '')
  const [password, setPassword] = useState(
    kind === 'account' ? (draft?.password ?? editor.password ?? '') : '',
  )
  const [notes, setNotes] = useState(draft?.notes ?? account?.notes ?? '')
  const [generator, setGenerator] = useState(false)
  const { busy, error, run } = useSubmit()
  const editing = kind === 'service' ? !!service : !!account
  const pending =
    kind === 'account' && !editing && (label || email || password || notes)
      ? { label, email, password, notes }
      : undefined
  if (creatingCategory)
    return (
      <CategoryDialog
        add={addCategory}
        close={() => setCreatingCategory(false)}
        created={(value) => {
          setCategory(value)
          setCreatingCategory(false)
        }}
      />
    )
  const title =
    kind === 'delete'
      ? account
        ? 'Удалить аккаунт?'
        : 'Удалить сервис?'
      : kind === 'service'
        ? editing
          ? 'Изменить сервис'
          : 'Новый сервис'
        : editing
          ? 'Изменить аккаунт'
          : 'Добавить аккаунт'
  const submit = async () => {
    if (kind === 'delete')
      await save(
        account
          ? { type: 'deleteAccount', id: account.id, service: service.id }
          : { type: 'deleteService', id: service.id },
      )
    else if (kind === 'service')
      await save({ type: 'service', id: service?.id, fields: { name, category, favorite } })
    else
      await save({
        type: 'account',
        service: service.id,
        id: account?.id,
        fields: { label, email, password, notes },
      })
    close()
  }
  return (
    <Modal
      title={title}
      close={() => {
        if (!busy) close(pending)
      }}
      icon={kind === 'delete' ? <Trash2 /> : kind === 'service' ? <AppWindow /> : <UserRound />}
    >
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          void run(submit)
        }}
      >
        {kind === 'delete' ? (
          <p className="description">
            {account
              ? 'Аккаунт «' +
                account.label +
                '» (' +
                account.email +
                ') будет удалён из сервиса «' +
                name +
                '».'
              : 'Сервис «' +
                name +
                '» и все его аккаунты (' +
                service.accounts.length +
                ') будут удалены.'}{' '}
            Отменить это действие нельзя.
          </p>
        ) : kind === 'service' ? (
          <>
            <div className="field">
              <label htmlFor="name">Название сервиса</label>
              <div className="flex items-center gap-3">
                {name.trim() && <Brand name={name} size={40} />}
                <input
                  id="name"
                  data-focus
                  required
                  maxLength={80}
                  value={name}
                  placeholder="Например, Google"
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <div className="flex items-center justify-between">
                <label htmlFor="category">Категория</label>
                <button type="button" className="link" onClick={() => setCreatingCategory(true)}>
                  <Plus /> Новая категория
                </button>
              </div>
              <div className="select-field">
                <select
                  id="category"
                  value={category ?? ''}
                  onChange={(e) => setCategory(e.target.value || null)}
                >
                  <option value="">Без категории</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </div>
            </div>
            <CheckBox label="Добавить в избранное" checked={favorite} onChange={setFavorite} />
          </>
        ) : (
          <>
            <div className="in-service flex items-center gap-2">
              <Brand name={name} size={22} />
              <b className="truncate">{name}</b>
            </div>
            <div className="field">
              <label htmlFor="label">Метка аккаунта</label>
              <input
                id="label"
                data-focus
                required
                maxLength={100}
                placeholder="Например, Основной"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="email">Почта или логин</label>
              <input
                id="email"
                maxLength={512}
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <div className="flex items-center justify-between">
                <label htmlFor="password">Пароль</label>
                <button
                  type="button"
                  className="link"
                  aria-expanded={generator}
                  onClick={() => setGenerator(!generator)}
                >
                  {generator ? <X /> : <Dices />}
                  {generator ? 'Закрыть генератор' : 'Генератор паролей'}
                </button>
              </div>
              <Password
                id="password"
                maxLength={4096}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Введите или создайте пароль"
              />
              {generator && (
                <Generator
                  usePassword={(value) => {
                    setPassword(value)
                    setGenerator(false)
                  }}
                />
              )}
            </div>
            <div className="field">
              <label htmlFor="notes">
                Заметка <span className="muted">· необязательно</span>
              </label>
              <textarea
                id="notes"
                maxLength={10000}
                placeholder="Дополнительная информация"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" className="button secondary" disabled={busy} onClick={() => close()}>
            {pending ? 'Сбросить' : 'Отмена'}
          </button>
          <button
            className={'button ' + (kind === 'delete' ? 'danger' : 'primary')}
            disabled={busy}
            type="submit"
          >
            {kind === 'delete'
              ? 'Удалить'
              : editing
                ? 'Сохранить'
                : kind === 'service'
                  ? 'Создать сервис'
                  : 'Добавить аккаунт'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export function Settings({
  minutes,
  close,
  save,
  opened,
}: Actions & { minutes: Minutes; opened: (value: Snapshot) => void }) {
  const [copy, setCopy] = useState(false)
  const [portable, setPortable] = useState(false)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [importing, setImporting] = useState(false)
  const { busy, error, run } = useSubmit()
  return (
    <Modal
      title={importing ? 'Импорт из копии' : 'Настройки'}
      icon={importing ? <FileUp /> : <Settings2 />}
      close={close}
    >
      {importing ? (
        <>
          <p className="description">
            Выберите файл .enc. После подтверждения все текущие записи будут заменены данными из копии.
          </p>
          <ImportForm done={opened} back={() => setImporting(false)} />
        </>
      ) : (
        <div className="preferences">
          <div className="flex items-center gap-3">
            <Timer />
            <label className="grow" htmlFor="idle">
              Автоблокировка
            </label>
            <div className="select-field">
              <select
                id="idle"
                value={minutes}
                disabled={busy}
                onChange={(e) => {
                  const value = +e.target.value as Minutes
                  void run(() => save({ type: 'minutes', minutes: value }))
                }}
              >
                {intervals.map((n) => (
                  <option key={n} value={n}>
                    {n} мин
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
          </div>
          <p className="description">
            Скрывать записи при бездействии или по Ctrl+L. Открыть их снова можно без пароля. Для блокировки
            Windows нажмите Win+L.
          </p>
          <hr />
          <h3>Резервная копия</h3>
          <p className="description">
            {portable
              ? 'Сохраните пароль отдельно. Он нужен только для восстановления этой копии.'
              : 'Локальную копию можно открыть без пароля только в этом профиле Windows.'}
          </p>
          <CheckBox
            label="Переносимая копия для другого ПК"
            checked={portable}
            onChange={(value) => {
              setPortable(value)
              setCopy(false)
              setPassword('')
              setRepeat('')
            }}
          />
          {portable && (
            <>
              <Password
                aria-label="Пароль копии"
                placeholder="Пароль копии, минимум 12 символов"
                value={password}
                maxLength={1024}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setCopy(false)
                }}
              />
              <Password
                aria-label="Повторите пароль копии"
                placeholder="Повторите пароль копии"
                value={repeat}
                maxLength={1024}
                onChange={(e) => setRepeat(e.target.value)}
              />
            </>
          )}
          <button
            type="button"
            className="button secondary w-full"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                if (portable && password.trim().length < 12)
                  throw new Error('Для переносимой копии нужно не менее 12 символов.')
                if (portable && password !== repeat) throw new Error('Пароли не совпадают.')
                const saved = await unwrap(api.backup(portable ? password : undefined))
                setCopy(saved)
                if (saved) {
                  setPassword('')
                  setRepeat('')
                  setPortable(false)
                }
              })
            }
          >
            {copy ? <Check /> : <Download />}
            {copy ? 'Копия сохранена' : 'Экспортировать копию'}
          </button>
          <button
            type="button"
            className="button secondary w-full"
            disabled={busy}
            onClick={() => setImporting(true)}
          >
            <FileUp />
            Импортировать из копии
          </button>
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </Modal>
  )
}
