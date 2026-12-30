import { useEffect, useRef, useState, type ReactNode, type ComponentProps } from 'react'
import { Check, Eye, EyeOff, X } from 'lucide-react'
import { motion } from 'framer-motion'
import type { Bridge, Reply } from '../../shared/types'

declare global {
  interface Window {
    velora: Bridge
  }
}
export const api = window.velora
export async function unwrap<T>(request: Promise<Reply<T>>) {
  const result = await request
  if (!result.ok) throw new Error(result.error)
  return result.value
}
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Не удалось выполнить операцию.')
export type Notify = (text: string, error?: boolean) => void
export function Tool({
  title,
  children,
  className = '',
  ...rest
}: ComponentProps<'button'> & { title: string }) {
  return (
    <button type="button" className={'tool ' + className} title={title} aria-label={title} {...rest}>
      {children}
    </button>
  )
}
export function Password({ className = '', children, ...props }: ComponentProps<'input'>) {
  const [shown, show] = useState(false)
  return (
    <div className={'password-field ' + className}>
      {children}
      <input autoComplete="new-password" {...props} type={shown ? 'text' : 'password'} />
      <Tool onClick={() => show(!shown)} title={shown ? 'Скрыть пароль' : 'Показать пароль'}>
        {shown ? <EyeOff /> : <Eye />}
      </Tool>
    </div>
  )
}
export function CheckBox({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{checked && <Check size={13} strokeWidth={3} />}</span>
      {label}
    </label>
  )
}
export function Modal({
  title,
  close,
  children,
  icon,
}: {
  title: string
  close: () => void
  children: ReactNode
  icon: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-focus]')?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <motion.section
        initial={{ opacity: 0, scale: 0.98, y: 9 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.17 }}
        className="modal"
      >
        <header className="flex items-center gap-3">
          <div className="dialog-icon">{icon}</div>
          <h2 className="flex-1">{title}</h2>
          <Tool title="Закрыть" onClick={close}>
            <X />
          </Tool>
        </header>
        {children}
      </motion.section>
    </dialog>
  )
}
export function useSubmit() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return {
    error,
    busy,
    setError,
    run: async (task: () => Promise<void>) => {
      if (busy) return
      setBusy(true)
      setError('')
      try {
        await task()
      } catch (e) {
        setError(errorText(e))
      } finally {
        setBusy(false)
      }
    },
  }
}
