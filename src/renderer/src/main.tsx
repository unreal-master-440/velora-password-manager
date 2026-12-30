import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CheckCircle2, CircleAlert, Copy, LockKeyhole, Minus, Settings2, Square, X } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import type { Snapshot } from '../../shared/types'
import { LockScreen } from './LockScreen'
import { Dashboard } from './Dashboard'
import { api, Tool, unwrap, errorText, type Notify } from './ui'
import mark from './art/mark.png'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import './style.css'

function App() {
  const [legacy, setLegacy] = useState<boolean>()
  const [initialError, setInitialError] = useState('')
  const [max, setMax] = useState(false)
  const [data, setData] = useState<Snapshot>()
  const [settings, setSettings] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean; id: number }>()
  const timer = useRef<number>(undefined)
  const [session, setSession] = useState(0)
  const generation = useRef(0)
  const notify: Notify = (text, error = false) => {
    if (generation.current !== session) return
    clearTimeout(timer.current)
    setMessage({ text, error, id: Date.now() })
    timer.current = window.setTimeout(() => setMessage(undefined), 2300)
  }
  const update = (next: Snapshot) => {
    if (generation.current === session) setData(next)
  }
  const opened = (next: Snapshot) => {
    if (generation.current !== session) return
    setSettings(false)
    setData(next)
    setLegacy(false)
    setInitialError('')
    setSession(++generation.current)
  }
  useEffect(() => {
    void api
      .status()
      .then(async (s) => {
        setMax(s.maximized)
        if (generation.current !== session) return
        if (s.legacy) {
          setLegacy(true)
          return
        }
        const vault = await unwrap(api.auth('open'))
        if (vault) opened(vault)
      })
      .catch((e) => {
        if (generation.current !== session) return
        setInitialError(errorText(e))
        setLegacy(false)
      })
    const offLock = api.onLock((value) => {
      setData(undefined)
      setLegacy(value)
      setInitialError('')
      setMessage(undefined)
      setSettings(false)
      setSession(++generation.current)
    })
    const offMax = api.onMaximized(setMax)
    let last = 0
    const active = (e: Event) => {
      if (e.isTrusted && Date.now() - last > 800) {
        last = Date.now()
        api.activity()
      }
    }
    const quickLock = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.code === 'KeyL') {
        e.preventDefault()
        api.lock()
      }
    }
    window.addEventListener('keydown', quickLock)
    const events = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'input']
    events.forEach((type) => window.addEventListener(type, active, { capture: true, passive: true }))
    return () => {
      offLock()
      offMax()
      window.removeEventListener('keydown', quickLock)
      events.forEach((type) => window.removeEventListener(type, active, true))
    }
  }, [])
  return (
    <MotionConfig reducedMotion="user">
      <div className={data ? 'shell open' : 'shell locked'}>
        <header className="titlebar">
          <div className="wordmark">
            <img src={mark} alt="" />
            Velora
          </div>
          <div className="grow" />
          {data && (
            <div className="app-tools flex items-center gap-2">
              <Tool title="Настройки" onClick={() => setSettings(true)}>
                <Settings2 />
              </Tool>
              <button type="button" className="lock-button" title="Заблокировать (Ctrl+L)" onClick={api.lock}>
                <LockKeyhole />
                Заблокировать
              </button>
            </div>
          )}
          <div className="window-buttons">
            <Tool title="Свернуть" onClick={() => api.window('minimize')}>
              <Minus />
            </Tool>
            <Tool title={max ? 'Восстановить' : 'Развернуть'} onClick={() => api.window('maximize')}>
              {max ? <Copy className="rotate-180" /> : <Square />}
            </Tool>
            <Tool className="close" title="Закрыть" onClick={() => api.window('close')}>
              <X />
            </Tool>
          </div>
        </header>
        {data ? (
          <Dashboard
            key={session}
            {...{ data, update, notify, opened, settings }}
            closeSettings={() => setSettings(false)}
          />
        ) : (
          legacy !== undefined && (
            <LockScreen key={session} legacy={legacy} initialError={initialError} done={opened} />
          )
        )}
        <AnimatePresence>
          {message && (
            <motion.div
              className={'toast ' + (message.error ? 'error' : '')}
              role="status"
              key={message.id}
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.17 }}
            >
              {message.error ? <CircleAlert /> : <CheckCircle2 />}
              {message.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
