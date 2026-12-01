import { useEffect, useState } from 'react'
import type { AiRequest, AiResponse } from '../../shared/schemas'

export type AiSource = 'live' | 'demo'
export interface AiOutcome<T> {
  result: T
  source: AiSource
  /** Set when live AI was configured but failed and the demo result is shown instead. */
  warning?: string
}

let liveStatus: boolean | null = null
const listeners = new Set<(v: boolean) => void>()

async function fetchStatus() {
  try {
    const r = await fetch('/api/ai')
    liveStatus = r.ok ? Boolean((await r.json()).live) : false
  } catch {
    liveStatus = false
  }
  listeners.forEach((l) => l(liveStatus!))
}

/** Whether a live AI connection is configured on the server. */
export function useAiLive() {
  const [live, setLive] = useState<boolean | null>(liveStatus)
  useEffect(() => {
    listeners.add(setLive)
    if (liveStatus === null) fetchStatus()
    return () => {
      listeners.delete(setLive)
    }
  }, [])
  return live
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Calls Gemini through the server. If no API key is configured (or the server isn't there,
 * e.g. a static-only deploy), falls back to the built-in demo logic.
 */
export async function runAi<T>(req: AiRequest, demo: () => T): Promise<AiOutcome<T>> {
  try {
    const r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req) })
    const data = (await r.json().catch(() => null)) as AiResponse<T> | null
    if (data?.ok) return { result: data.result, source: 'live' }
    if (!data || data.reason === 'not_configured' || r.status === 404) {
      await pause(700) // small pause so the demo feels like real work
      return { result: demo(), source: 'demo' }
    }
    return { result: demo(), source: 'demo', warning: `Live AI unavailable (${data.error}). Showing the built-in demo result.` }
  } catch {
    await pause(500)
    return { result: demo(), source: 'demo' }
  }
}
