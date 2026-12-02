'use client'

import { useState, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { fieldClass } from '@/components/auth/auth-shell'

/**
 * Password box with the reveal toggle every secret field in this app uses.
 *
 * Lives here rather than in the hospital login page because the platform login
 * at `/saas-admin/login` needs the same control, and the two sign-in screens
 * must not drift apart visually.
 */
export default function PasswordInput({
  value,
  onChange,
  placeholder = 'Password',
  autoComplete = 'current-password',
  label = 'Password',
  className,
  id,
  icon,
  fieldClassName = fieldClass,
  toggleClassName = 'text-accent/70 transition-colors hover:text-accent',
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  autoComplete?: string
  /** Used for the accessible name of the reveal button. */
  label?: string
  className?: string
  id?: string
  /** Optional leading icon, rendered inside the field on the left. */
  icon?: ReactNode
  /** Override the input styling (the login screen uses its own light field). */
  fieldClassName?: string
  /** Override the reveal button colour. */
  toggleClassName?: string
}) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative w-full">
      {icon ? (
        <span className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400">
          {icon}
        </span>
      ) : null}
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required
        className={`${fieldClassName} pe-11${icon ? ' ps-10' : ''}${className ? ' ' + className : ''}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        className={`absolute end-3 top-1/2 -translate-y-1/2 ${toggleClassName}`}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  )
}
