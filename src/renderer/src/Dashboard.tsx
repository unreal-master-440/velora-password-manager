import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import {
  ChevronDown,
  Copy,
  Ellipsis,
  Eye,
  EyeOff,
  Folder,
  KeyRound,
  LayoutGrid,
  LockKeyhole,
  Mail,
  Pencil,
  Plus,
  Search,
  SearchX,
  ShieldCheck,
  Star,
  StickyNote,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import {
  type AccountFields,
  type Change,
  type PublicAccount,
  type PublicService,
  type Snapshot,
} from '../../shared/types'
import { Brand } from './brands'
import { CategoryDialog, EditDialog, Settings, type Editor } from './Forms'
import { api, errorText, type Notify, Tool, unwrap } from './ui'

const hues = ['#a792ff', '#68c6eb', '#edaa64', '#6fce9f', '#e58bbc', '#838fff', '#99a3b6']
const accountWord = (n: number) =>
  n % 100 >= 11 && n % 100 <= 14
    ? 'аккаунтов'
    : n % 10 === 1
      ? 'аккаунт'
      : n % 10 >= 2 && n % 10 <= 4
        ? 'аккаунта'
        : 'аккаунтов'
const fmt = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', year: 'numeric' })
const date = (iso: string) => fmt.format(new Date(iso)).replace(' г.', '')
const normalized = (s: string) => s.toLowerCase().replaceAll('ё', 'е')
const match = (a: PublicAccount, q: string) => [a.email, a.label].some((s) => normalized(s).includes(q))

function Actions({ entity, edit, remove }: { entity: string; edit: () => void; remove: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const handle = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', handle)
    document.addEventListener('focusin', handle)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', handle)
      document.removeEventListener('focusin', handle)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div className="relative" ref={ref}>
      <Tool title={'Действия: ' + entity} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Ellipsis />
      </Tool>
      {open && (
        <motion.div
          className="popover"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12 }}
        >
          <button
            onClick={() => {
              setOpen(false)
              edit()
            }}
          >
            <Pencil />
            Изменить
          </button>
          <button
            className="remove"
            onClick={() => {
              setOpen(false)
              remove()
            }}
          >
            <Trash2 />
            Удалить
          </button>
        </motion.div>
      )}
    </div>
  )
}

function Card({
  account: a,
  service,
  index,
  notify,
  edit,
}: {
  account: PublicAccount
  service: PublicService
  index: number
  notify: Notify
  edit: (e: Editor) => void
}) {
  const [visible, reveal] = useState('')
  const [expanded, expand] = useState(false)
  useEffect(() => {
    if (!visible) return
    const hide = () => reveal('')
    const timer = window.setTimeout(hide, 15000)
    window.addEventListener('blur', hide)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('blur', hide)
    }
  }, [visible])
  const perform = async (fn: () => Promise<void>) => {
    try {
      await fn()
    } catch (e) {
      notify(errorText(e), true)
    }
  }
  function copy(field: 'email' | 'password') {
    void perform(async () => {
      await unwrap(api.copy(a.id, field))
      notify(field === 'password' ? 'Пароль скопирован' : 'Логин скопирован')
    })
  }
  const color = hues[index % hues.length]
  return (
    <article className="account">
      <header className="flex items-center gap-3">
        <div className="avatar" style={{ backgroundColor: color + '1c', color }}>
          <UserRound />
        </div>
        <h3 className="truncate grow" title={a.label}>
          {a.label}
        </h3>
        <Actions
          entity={a.label}
          edit={() =>
            void perform(async () => {
              reveal('')
              edit({ kind: 'account', service, account: a, password: await unwrap(api.reveal(a.id)) })
            })
          }
          remove={() => edit({ kind: 'delete', service, account: a })}
        />
      </header>
      <div className="credentials">
        <div>
          <Mail />
          <span className="truncate grow" title={a.email}>
            {a.email}
          </span>
          <Tool title="Скопировать логин" onClick={() => copy('email')}>
            <Copy />
          </Tool>
        </div>
        <div>
          <KeyRound />
          <span className={'grow ' + (visible ? 'plain' : 'dots')}>{visible || '••••••••••••'}</span>
          <Tool
            title={visible ? 'Скрыть пароль' : 'Показать пароль'}
            onClick={() =>
              visible ? reveal('') : void perform(async () => reveal(await unwrap(api.reveal(a.id))))
            }
          >
            {visible ? <EyeOff /> : <Eye />}
          </Tool>
          <Tool title="Скопировать пароль" onClick={() => copy('password')}>
            <Copy />
          </Tool>
        </div>
      </div>
      <footer className="flex items-center justify-between">
        <span title={'Создан: ' + date(a.createdAt) + ' · Изменён: ' + date(a.updatedAt)}>
          {a.createdAt === a.updatedAt ? 'Создан ' : 'Изменён '}
          {date(a.updatedAt)}
        </span>
        {a.notes && (
          <button
            type="button"
            className="note-button"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            <StickyNote />
            Заметка
            <ChevronDown size={13} className={expanded ? 'rotate-180' : ''} />
          </button>
        )}
      </footer>
      {expanded && a.notes && <p className="note">{a.notes}</p>}
    </article>
  )
}

function Empty({
  icon,
  title,
  text,
  children,
}: {
  icon: ReactNode
  title: string
  text: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  )
}

type Props = {
  data: Snapshot
  update: (s: Snapshot) => void
  opened: (s: Snapshot) => void
  notify: Notify
  settings: boolean
  closeSettings: () => void
}
export function Dashboard({ data, update, opened, notify, settings, closeSettings }: Props) {
  const [selected, select] = useState(data.services[0]?.id)
  const [query, search] = useState('')
  const [favorite, fav] = useState(false)
  const [category, filter] = useState<string | null>()
  const [creatingCategory, setCreatingCategory] = useState(false)
  const { categories } = data
  const drafts = useRef(new Map<string, AccountFields>())
  const [editor, edit] = useState<Editor>()
  const input = useRef<HTMLInputElement>(null)
  const q = normalized(query.trim())
  const visible = data.services.filter(
    (s) =>
      (!favorite || s.favorite) &&
      (category === undefined || s.category === category) &&
      (normalized(s.name).includes(q) || s.accounts.some((a) => match(a, q))),
  )
  const current = visible.find((s) => s.id === selected) ?? visible[0]
  const accounts = current?.accounts.filter((a) => normalized(current.name).includes(q) || match(a, q)) ?? []
  const reset = () => {
    search('')
    fav(false)
    filter(undefined)
  }
  const newService = () => edit({ kind: 'service', initialCategory: category })
  const addCategory = async (name: string) => {
    const next = await unwrap(api.change({ type: 'addCategory', name }))
    update(next)
    return next.categories.at(-1)!
  }
  const closeEditor = (draft?: AccountFields) => {
    if (editor?.kind === 'account' && !editor.account) {
      const id = editor.service.id
      if (draft) {
        drafts.current.set(id, draft)
        notify('Черновик сохранён до блокировки')
      } else drafts.current.delete(id)
    }
    edit(undefined)
  }
  const save = async (change: Change) => {
    const next = await unwrap(api.change(change))
    update(next)
    if (change.type === 'minutes' || change.type === 'addCategory') return
    if (change.type === 'deleteService') drafts.current.delete(change.id)
    if (change.type === 'service' || change.type === 'account') {
      const id = change.type === 'service' ? (change.id ?? next.services.at(-1)!.id) : change.service
      if (editor || !change.id) reset()
      select(id)
    }
    if (editor)
      notify(
        change.type === 'deleteAccount'
          ? 'Аккаунт удалён'
          : change.type === 'deleteService'
            ? 'Сервис удалён'
            : change.id
              ? 'Изменения сохранены'
              : change.type === 'service'
                ? 'Сервис создан'
                : 'Аккаунт добавлен',
      )
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (editor || settings || creatingCategory) return
      if (e.ctrlKey && e.code === 'KeyK') {
        e.preventDefault()
        input.current?.select()
      }
      if (e.key === 'Escape') {
        search('')
        input.current?.blur()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [editor, settings, creatingCategory])
  return (
    <div className="workspace">
      <aside>
        <div className="searchbox">
          <Search />
          <input
            ref={input}
            type="text"
            aria-label="Поиск"
            autoComplete="off"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Поиск"
          />
          {query ? (
            <Tool title="Очистить поиск" onClick={() => search('')}>
              <X />
            </Tool>
          ) : (
            <kbd>Ctrl K</kbd>
          )}
        </div>
        <nav>
          <button className={!favorite && category === undefined ? 'picked' : ''} onClick={reset}>
            <LayoutGrid />
            Все сервисы<span>{data.services.length}</span>
          </button>
          <button className={favorite ? 'picked' : ''} onClick={() => fav(!favorite)}>
            <Star className="star" />
            Избранное<span>{data.services.filter((s) => s.favorite).length}</span>
          </button>
          <div className="flex items-center gap-1">
            <div className={'category-select ' + (category !== undefined ? 'picked' : '')}>
              <Folder />
              <select
                aria-label="Фильтр по категории"
                title={category === undefined ? 'Все категории' : (category ?? 'Без категории')}
                value={category === null ? 'Без категории' : (category ?? '')}
                onChange={(e) => {
                  const value = e.target.value
                  filter(value === 'Без категории' ? null : value || undefined)
                }}
              >
                <option value="">Все категории</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option>Без категории</option>
              </select>
              <ChevronDown />
            </div>
            <Tool title="Новая категория" onClick={() => setCreatingCategory(true)}>
              <Plus />
            </Tool>
          </div>
        </nav>
        <div className="sidebar-heading">{q ? 'Результаты' : 'Сервисы'}</div>
        <div className="service-list">
          {visible.map((s) => (
            <button
              key={s.id}
              onClick={() => select(s.id)}
              className={s.id === current?.id ? 'active' : ''}
              aria-pressed={s.id === current?.id}
            >
              <Brand name={s.name} size={28} />
              <span className="truncate">{s.name}</span>
              {s.favorite && <Star className="star" fill="currentColor" />}
              <b>{s.accounts.length}</b>
            </button>
          ))}
          {!visible.length && <p>{data.services.length ? 'Ничего не найдено' : 'Пока нет сервисов'}</p>}
        </div>
        <div className="sidebar-add">
          <button className="button soft w-full" onClick={newService}>
            <Plus />
            Новый сервис
          </button>
        </div>
      </aside>
      <main className="content" key={current?.id ?? 'empty'}>
        <div className="content-inner">
          {current ? (
            <>
              <section className="banner">
                <Brand name={current.name} size={66} />
                <div className="min-w-0">
                  <h1 className="truncate" title={current.name}>
                    {current.name}
                  </h1>
                  <div className="meta flex items-center gap-3">
                    {current.category && (
                      <span className="min-w-0" title={current.category}>
                        <i style={{ background: hues[categories.indexOf(current.category) % hues.length] }} />
                        <span className="truncate">{current.category}</span>
                      </span>
                    )}
                    {current.accounts.length} {accountWord(current.accounts.length)}
                  </div>
                </div>
                <div className="banner-actions">
                  <Tool
                    className={current.favorite ? 'star' : ''}
                    title={current.favorite ? 'Убрать из избранного' : 'В избранное'}
                    onClick={() =>
                      void save({
                        type: 'service',
                        id: current.id,
                        fields: {
                          name: current.name,
                          category: current.category,
                          favorite: !current.favorite,
                        },
                      }).catch((e) => notify(errorText(e), true))
                    }
                  >
                    <Star fill={current.favorite ? 'currentColor' : 'none'} />
                  </Tool>
                  <Actions
                    entity={current.name}
                    edit={() => edit({ kind: 'service', service: current })}
                    remove={() => edit({ kind: 'delete', service: current })}
                  />
                </div>
              </section>
              <div className="section-head flex items-center justify-between">
                <h2>
                  Аккаунты <span>{accounts.length}</span>
                </h2>
                <button
                  className="button primary"
                  onClick={() =>
                    edit({ kind: 'account', service: current, draft: drafts.current.get(current.id) })
                  }
                >
                  <Plus />
                  Добавить аккаунт
                </button>
              </div>
              {accounts.length ? (
                <div className="cards">
                  {accounts.map((a, i) => (
                    <Card
                      key={a.id + a.updatedAt}
                      account={a}
                      service={current}
                      index={i}
                      notify={notify}
                      edit={edit}
                    />
                  ))}
                </div>
              ) : (
                <Empty
                  icon={<UserRound />}
                  title="Пока нет аккаунтов"
                  text="Нажмите «Добавить аккаунт», чтобы сохранить первый логин и пароль."
                />
              )}
            </>
          ) : data.services.length ? (
            <Empty icon={<SearchX />} title="Сервисы не найдены" text="Измените запрос или сбросьте фильтры.">
              <button className="button secondary" onClick={reset}>
                Сбросить фильтры
              </button>
            </Empty>
          ) : (
            <div className="welcome">
              <Empty
                icon={<LockKeyhole />}
                title="Ваше хранилище готово"
                text="Создайте первый сервис, чтобы хранить все его аккаунты вместе."
              >
                <button className="button primary" onClick={newService}>
                  <Plus />
                  Новый сервис
                </button>
              </Empty>
              <div className="local-note">
                <ShieldCheck />
                Данные зашифрованы на этом устройстве
              </div>
            </div>
          )}
        </div>
      </main>
      {creatingCategory && (
        <CategoryDialog
          add={addCategory}
          close={() => setCreatingCategory(false)}
          created={() => {
            setCreatingCategory(false)
            notify('Категория создана')
          }}
        />
      )}
      {editor && <EditDialog {...{ editor, categories, addCategory, save }} close={closeEditor} />}
      {settings && <Settings minutes={data.minutes} close={closeSettings} save={save} opened={opened} />}
    </div>
  )
}
