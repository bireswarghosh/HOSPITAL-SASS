'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Star, Check } from 'lucide-react'
import { trackProfileTap } from '@/components/public-profile-actions'

const RATING_LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100'
const labelClass = 'mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase'

/** Review popup shared by the hero button and the floating Review pill. */
export function ReviewPopup({
  hospitalName,
  googleReviewUrl,
  slug,
  onClose,
}: {
  hospitalName: string
  googleReviewUrl: string
  slug: string
  onClose: () => void
}) {
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [review, setReview] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState<'thanks' | 'google' | null>(null)

  const submit = async () => {
    if (saving || done) return
    setSaving(true)
    setError(null)
    try {
      const r = await fetch('/api/public/review-social/submit-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, rating, name, phone, review }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Could not submit your review')
      // 1-3 stars stay internal with a thank-you; 4-5 also open Google.
      if (rating >= 4 && googleReviewUrl) {
        setDone('google')
        window.open(googleReviewUrl, '_blank', 'noopener,noreferrer')
      } else {
        setDone('thanks')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit your review')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/60 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {done ? (
          <div className="px-6 py-10 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
              <Check className="h-8 w-8 text-emerald-600" />
            </span>
            <h2 className="mt-4 text-xl font-black text-slate-800">Thank you for your feedback!</h2>
            <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-slate-500">
              {done === 'google'
                ? 'Opening Google Reviews in a new tab — your words are also saved with us.'
                : 'We truly appreciate you taking the time to tell us how we did.'}
            </p>
            <button
              onClick={onClose}
              className="mt-5 w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-black text-white transition hover:bg-slate-700"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <div className="bg-gradient-to-br from-amber-500 to-orange-500 px-6 pb-5 pt-6 text-white">
              <div className="flex items-start justify-between gap-2">
                <p className="text-2xl leading-tight font-black">
                  <span className="mr-1">⭐</span> Loved Our Service?
                </p>
                <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 transition hover:bg-white/20">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mt-1 text-lg font-bold">Leave Us a Review!</p>
              <p className="mt-1 text-[13px] text-white/90">We value your feedback – {hospitalName}</p>
            </div>

            <div className="space-y-3.5 px-6 py-5">
              <div className="text-center">
                <p className="text-sm font-bold text-slate-700">Your Rating</p>
                <div className="mt-1.5 flex items-center justify-center gap-1.5" onMouseLeave={() => setHover(0)}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRating(s)}
                      onMouseEnter={() => setHover(s)}
                      aria-label={`${s} star${s > 1 ? 's' : ''}`}
                      className="p-0.5 transition active:scale-90"
                    >
                      <Star
                        className={`h-9 w-9 transition ${
                          s <= (hover || rating) ? 'fill-amber-400 text-amber-400 drop-shadow' : 'fill-slate-200 text-slate-200'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <p className="mt-1 h-5 text-[13px] font-bold text-amber-600">
                  {(hover || rating) > 0 ? `${hover || rating} — ${RATING_LABELS[hover || rating]}` : 'Tap a star'}
                </p>
              </div>

              {error ? (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-600">{error}</p>
              ) : null}

              <label className="block">
                <span className={labelClass}>Full Name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} placeholder="Your name" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Phone Number</span>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={60} placeholder="+91 9876543210" inputMode="tel" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Your Review</span>
                <textarea
                  value={review}
                  onChange={(e) => setReview(e.target.value)}
                  maxLength={2000}
                  rows={3}
                  placeholder="Share your experience with this business"
                  className={inputClass}
                />
              </label>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={onClose}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  onClick={submit}
                  disabled={saving}
                  className="flex-[2] rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2.5 text-sm font-black text-white shadow transition hover:brightness-110 disabled:opacity-50"
                >
                  {saving ? 'Submitting…' : 'Submit Review'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** Hero "Review us on Google" button — opens the review popup instead of linking out. */
export function ReviewHeroButton({
  hospitalName,
  googleReviewUrl,
  slug,
  className,
  style,
}: {
  hospitalName: string
  googleReviewUrl: string
  slug: string
  className?: string
  style?: React.CSSProperties
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        onClick={() => {
          trackProfileTap(slug, 'review_click')
          setOpen(true)
        }}
        className={className}
        style={style}
      >
        ★ Review us on Google
      </button>
      {open
        ? createPortal(
            <ReviewPopup hospitalName={hospitalName} googleReviewUrl={googleReviewUrl} slug={slug} onClose={() => setOpen(false)} />,
            document.body,
          )
        : null}
    </>
  )
}

/** Floating "Review" pill — opens the review popup instead of linking out. */
export function ReviewFabButton({
  hospitalName,
  googleReviewUrl,
  slug,
  className,
  style,
}: {
  hospitalName: string
  googleReviewUrl: string
  slug: string
  className?: string
  style?: React.CSSProperties
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        onClick={() => {
          trackProfileTap(slug, 'review_click')
          trackProfileTap(slug, 'fab_click')
          setOpen(true)
        }}
        title="Review us on Google"
        aria-label="Review us on Google"
        className={className}
        style={style}
      >
        <Star className="h-4 w-4" />
        <span className="text-xs font-black tracking-wide">Review</span>
      </button>
      {open
        ? createPortal(
            <ReviewPopup hospitalName={hospitalName} googleReviewUrl={googleReviewUrl} slug={slug} onClose={() => setOpen(false)} />,
            document.body,
          )
        : null}
    </>
  )
}
