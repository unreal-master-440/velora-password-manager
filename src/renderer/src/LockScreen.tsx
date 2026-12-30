import { useState } from 'react'
import { ArrowLeft, ArrowRight, FileUp, KeyRound, LoaderCircle, LockKeyhole, ShieldCheck } from 'lucide-react'
import { motion } from 'framer-motion'
import type { Snapshot } from '../../shared/types'
import { api, Password, unwrap, useSubmit } from './ui'

export function ImportForm({ done, back }: { done: (data: Snapshot) => void; back: () => void }) {
  const [password, setPassword] = useState('')
  const { busy, error, run } = useSubmit()
  return (
    <form
      className="master-form"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault()
        void run(async () => {
          const data = await unwrap(api.auth('import', password))
          if (data) done(data)
        })
      }}
    >
      <div className="field">
        <label htmlFor="backup-password">Пароль переносимой копии</label>
        <Password
          id="backup-password"
          data-focus
          maxLength={1024}
          placeholder="Для локальной копии оставьте пустым"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        >
          <KeyRound />
        </Password>
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="button primary w-full" disabled={busy} type="submit">
        <FileUp />
        Выбрать файл копии
      </button>
      <button type="button" className="text-btn" disabled={busy} onClick={back}>
        <ArrowLeft />
        Назад
      </button>
    </form>
  )
}
export function LockScreen({
  legacy,
  done,
  initialError,
}: {
  legacy: boolean
  done: (data: Snapshot) => void
  initialError: string
}) {
  const [importing, setImporting] = useState(false)
  const [password, setPassword] = useState('')
  const { busy, error, run } = useSubmit()
  return (
    <main className="lock-screen">
      <motion.section
        className="lock-card"
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.2 }}
      >
        <div className="lock-emblem">{importing ? <FileUp /> : <LockKeyhole />}</div>
        <h1>
          {importing
            ? 'Импорт хранилища'
            : legacy
              ? 'Включить автовход'
              : initialError
                ? 'Не удалось открыть'
                : 'Хранилище закрыто'}
        </h1>
        <p className="subtitle">
          {importing
            ? 'Восстановите данные из файла .enc.'
            : legacy
              ? 'Введите старый мастер-пароль один раз. Затем хранилище будет открываться автоматически в вашей учётной записи Windows.'
              : initialError || 'Продолжите в текущем профиле Windows.'}
        </p>
        {importing ? (
          <ImportForm done={done} back={() => setImporting(false)} />
        ) : (
          <form
            className="master-form"
            onSubmit={(e) => {
              e.preventDefault()
              void run(async () => {
                const data = await unwrap(api.auth('open', password))
                if (data) done(data)
              })
            }}
          >
            {legacy && (
              <div className="field">
                <label htmlFor="old-password">Старый мастер-пароль</label>
                <Password
                  id="old-password"
                  autoFocus
                  maxLength={1024}
                  required
                  placeholder="Введите старый пароль"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                >
                  <KeyRound />
                </Password>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="button primary w-full" disabled={busy} type="submit">
              {busy ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <>
                  {legacy ? 'Включить автовход' : initialError ? 'Повторить' : 'Открыть хранилище'}
                  <ArrowRight />
                </>
              )}
            </button>
            <button type="button" className="text-btn" disabled={busy} onClick={() => setImporting(true)}>
              <FileUp />
              Импортировать из копии
            </button>
          </form>
        )}
      </motion.section>
      <div className="local-note">
        <ShieldCheck />
        Локальное шифрование AES-256-GCM
      </div>
    </main>
  )
}
