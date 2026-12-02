'use client'

import { useCallback, useEffect, useState, useSyncExternalStore, type CSSProperties } from 'react'
import {
  EMPTY_THEME,
  readAdminTheme,
  THEME_EVENT,
  THEME_STORAGE_KEY,
} from './admin-theme-store'

/**
 * Topbar clock. Always visible, with no box border and no glow.
 *
 * It used to be a `glass shine` pill: `.glass` draws both a `1px` border and a
 * matching `0 0 0 1px` ring, and `.shine` forces `overflow: hidden`, so the
 * digits sat inside a bordered, clipping box. It is now a plain, borderless
 * strip that is always shown and never clips or truncates: the width is driven
 * by the content (`shrink-0` + `whitespace-nowrap`, no fixed width and no
 * `overflow-hidden`), and the date is rendered at every breakpoint rather than
 * only from `sm` up.
 *
 * The accent bloom behind the digits and the `box-shadow` glow were then removed
 * as well, so nothing radiates light out of the clock any more. In their place a
 * single neon streak travels around the clock's whole perimeter - along the
 * bottom, up the right, back along the top and down the left - so the light flows
 * the whole way round rather than only along the bottom edge. The streak *is* the
 * outline: there is no static line underneath it, so nothing is left behind as it
 * passes. It is a conic gradient clipped to a thin ring by a mask rather than a
 * real border, which keeps the corners following the clock's radius and stops the
 * light spreading off the line. It lives in `.neon-flow` in `globals.css`, next to
 * the other keyframes, and the accent picked in Theme Studio is passed in as
 * `--neon-accent`. The pulse dot is kept because it is what marks the time as
 * live.
 *
 * The digits and the date then got a very slow breath of their own: they fade
 * from dim to lit and back over a long cycle, so the content glows and dims
 * gently. That glow is a `text-shadow` on `.clock-content` (see `globals.css`),
 * not a shadow on the clock box, and the pulse dot is left out of it so its own
 * animation stays readable.
 */
export default function LiveClock() {
  const [now, setNow] = useState<Date | null>(null)

  const theme = useSyncExternalStore(
    useCallback((onStoreChange: () => void) => {
      window.addEventListener('storage', onStoreChange)
      window.addEventListener(THEME_EVENT, onStoreChange)
      return () => {
        window.removeEventListener('storage', onStoreChange)
        window.removeEventListener(THEME_EVENT, onStoreChange)
      }
    }, []),
    useCallback(() => readAdminTheme(THEME_STORAGE_KEY), []),
    () => EMPTY_THEME
  )

  // A clock has no server-renderable value: seeding state in a lazy
  // initializer would make the first client render disagree with the SSR HTML.
  // The placeholder renders on the server, then the real time lands after mount.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const time = now
    ? now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      })
    : '--:--:--'
  const date = now
    ? now.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—'

  const accent = theme.colors.accent

  return (
    <div
      title={`${time} — ${date}`}
      data-testid="live-clock"
      className="relative flex h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl bg-white/5 px-3 text-right"
    >
      <span className="relative flex items-center gap-2.5">
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          <span
            className="pulse-ring absolute inline-flex h-1.5 w-1.5 rounded-full"
            style={{ background: accent, color: accent }}
          />
          <span
            className="relative inline-flex h-1.5 w-1.5 rounded-full"
            style={{ background: accent }}
          />
        </span>
        <span
          className="clock-content text-sm font-semibold tabular-nums tracking-wide text-white sm:text-base"
          style={{ '--neon-accent': accent } as CSSProperties}
        >
          {time}
        </span>
        <span
          className="clock-content text-[10px] uppercase tracking-[0.18em] text-slate-400"
          style={{ '--neon-accent': accent } as CSSProperties}
        >
          {date}
        </span>
      </span>

      {/* Single neon streak: the outline itself, flowing around all four sides. */}
      <span
        aria-hidden
        className="neon-flow rounded-xl"
        style={{ '--neon-accent': accent } as CSSProperties}
      />
    </div>
  )
}
