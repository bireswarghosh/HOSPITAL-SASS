'use client'

import { useState } from 'react'

/**
 * Signed-in admin's avatar for the shell (sidebar footer, topbar button and
 * account dropdown). Renders the uploaded profile picture with the initials
 * gradient behind it: when the account has no picture the endpoint 404s,
 * onError hides the <img> and the initials remain - the same fallback the
 * /profile screen uses.
 */
export default function UserAvatar({
  initial,
  wrapperClassName,
  textClassName,
}: {
  initial: string
  wrapperClassName: string
  textClassName: string
}) {
  const [imgOk, setImgOk] = useState(true)
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-indigo-500 to-cyan-400 font-semibold text-white shadow-md shadow-indigo-500/30 ${wrapperClassName} ${textClassName}`}
    >
      {initial}
      {imgOk && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/api/auth/profile/avatar"
          alt=""
          aria-hidden
          onError={() => setImgOk(false)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </span>
  )
}
