'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'

/**
 * Renders a private MRD file into canvases instead of exposing a blob/object
 * URL in the DOM. PDFs are drawn page-by-page with PDF.js, images through
 * createImageBitmap, and the hospital watermark is painted into the canvas.
 */
export default function MrdSecurePreview({
  blob,
  mime,
  name,
  zoom,
  watermarkText,
}: {
  blob: Blob
  mime: string
  name: string
  zoom: number
  watermarkText: string
}) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const [rendering, setRendering] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const host = hostRef.current
    if (!host) return
    host.innerHTML = ''
    setRendering(true)
    setError('')

    const paintWatermark = (canvas: HTMLCanvasElement) => {
      if (!watermarkText) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.save()
      ctx.globalAlpha = 0.14
      ctx.fillStyle = '#1e293b'
      ctx.font = `${Math.max(14, Math.round(canvas.width / 34))}px sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.translate(canvas.width / 2, canvas.height / 2)
      ctx.rotate(-Math.PI / 6)
      const gapX = Math.max(360, canvas.width / 1.6)
      const gapY = Math.max(180, canvas.height / 5)
      for (let y = -canvas.height; y < canvas.height; y += gapY) {
        for (let x = -canvas.width; x < canvas.width; x += gapX) {
          ctx.fillText(watermarkText, x, y)
        }
      }
      ctx.restore()
    }

    const render = async () => {
      try {
        const isPdf = mime === 'application/pdf' || name.toLowerCase().endsWith('.pdf')
        if (isPdf) {
          const pdfjs = await import('pdfjs-dist')
          pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'
          const data = new Uint8Array(await blob.arrayBuffer())
          const pdf = await pdfjs.getDocument({ data }).promise
          for (let pageNo = 1; pageNo <= pdf.numPages; pageNo += 1) {
            if (cancelled) break
            const page = await pdf.getPage(pageNo)
            const viewport = page.getViewport({ scale: 1.35 * zoom })
            const canvas = document.createElement('canvas')
            canvas.width = Math.max(1, Math.floor(viewport.width))
            canvas.height = Math.max(1, Math.floor(viewport.height))
            canvas.className = 'mx-auto mb-4 block rounded-lg bg-white shadow-2xl'
            const context = canvas.getContext('2d')
            if (!context) throw new Error('Could not create the preview canvas')
            await page.render({ canvas, viewport }).promise
            if (cancelled) break
            paintWatermark(canvas)
            host.appendChild(canvas)
          }
          await (pdf as unknown as { destroy?: () => Promise<void> }).destroy?.()
        } else {
          const bitmap = await createImageBitmap(blob)
          const scale = Math.min(1, 2200 / Math.max(bitmap.width, 1))
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(bitmap.width * scale))
          canvas.height = Math.max(1, Math.round(bitmap.height * scale))
          canvas.className = 'mx-auto block max-w-full rounded-lg bg-white shadow-2xl'
          canvas.style.width = `${Math.round(zoom * 100)}%`
          const context = canvas.getContext('2d')
          if (!context) throw new Error('Could not create the preview canvas')
          context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
          bitmap.close()
          paintWatermark(canvas)
          host.appendChild(canvas)
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not render this file')
      } finally {
        if (!cancelled) setRendering(false)
      }
    }

    void render()
    return () => {
      cancelled = true
      host.innerHTML = ''
    }
  }, [blob, mime, name, zoom, watermarkText])

  return (
    <div className="relative h-full overflow-auto bg-slate-900/40 p-2 sm:p-4">
      {rendering ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-2 bg-slate-950/60 text-sm font-semibold text-slate-200">
          <Loader2 className="h-5 w-5 animate-spin" /> Rendering secure preview…
        </div>
      ) : null}
      {error ? (
        <div className="flex h-full items-center justify-center">
          <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-200">
            {error}
          </p>
        </div>
      ) : null}
      <div ref={hostRef} className="min-h-full" />
    </div>
  )
}
