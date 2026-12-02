/** Fire-and-forget client logger for per-user voice usage history. */

export type VoiceHistoryEntry = {
  original: string
  translated: string
  lang: string
  confidence: string
  resultTitle?: string | null
  success?: boolean
}

export function logVoiceHistory(entry: VoiceHistoryEntry): void {
  try {
    void fetch('/api/ai/voice-history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        original: entry.original.slice(0, 500),
        translated: entry.translated.slice(0, 500),
        lang: entry.lang.slice(0, 50),
        confidence: entry.confidence.slice(0, 20),
        resultTitle: (entry.resultTitle ?? '').slice(0, 255),
        success: entry.success === false ? 0 : 1,
      }),
    }).catch(() => {})
  } catch {
    /* logging must never break commands */
  }
}
