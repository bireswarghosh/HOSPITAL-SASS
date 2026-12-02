'use client'

/**
 * Last-resort boundary for failures in the root layout itself (fonts, global
 * providers, instrumentation). It replaces the whole document, so it must
 * render its own <html> and <body> and cannot rely on global app styles.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  const detail = process.env.NODE_ENV === 'production' ? '' : error?.message ?? ''

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f1f5f9',
          color: '#0f172a',
          fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
          padding: '24px',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '520px',
            border: '1px solid #fcd34d',
            background: '#fffbeb',
            borderRadius: '16px',
            padding: '20px 22px',
          }}
        >
          <h1 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
            The application shell could not start
          </h1>
          <p style={{ margin: '8px 0 0', fontSize: '13px', lineHeight: 1.5, color: '#475569' }}>
            The failure happened in the global layout. Retry, or reload the page — your data is
            unaffected.
          </p>
          {detail ? (
            <pre
              style={{
                margin: '12px 0 0',
                maxHeight: '140px',
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                background: '#ffffff',
                border: '1px solid #fde68a',
                borderRadius: '8px',
                padding: '8px 10px',
                fontSize: '11px',
                color: '#92400e',
              }}
            >
              {detail}
            </pre>
          ) : null}
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: '14px',
              border: 0,
              borderRadius: '8px',
              background: '#b45309',
              color: '#ffffff',
              padding: '7px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  )
}
