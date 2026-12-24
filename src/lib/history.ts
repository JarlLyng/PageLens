import {
  addEntry,
  historyPoints,
  pageKey,
  skipReason,
  toEntry,
} from '@/core/history'
import type { AnalysisSnapshot, History, HistoryState } from '@/core/types'

// Saved results, kept on this device in storage.local, never storage.sync (see
// settings.ts). They say which pages the user measured, so nothing is saved
// until the user turns history on, and turning it off deletes all of it.
const ENABLED_KEY = 'historyEnabled'
const HISTORY_KEY = 'history'

// Every change reads the whole history and writes it back. Only the service
// worker does that, one change at a time, so none is lost.
let queue: Promise<unknown> = Promise.resolve()

function oneAtATime<T>(change: () => Promise<T>): Promise<T> {
  const result = queue.then(change)
  queue = result.catch(() => undefined)
  return result
}

async function save(snapshot: AnalysisSnapshot): Promise<HistoryState> {
  const reason = skipReason(snapshot)
  const key = pageKey(snapshot.pageUrl)
  if (reason || !key)
    return { status: 'skipped', reason: reason ?? 'unsupported-address' }

  const stored = await chrome.storage.local.get(HISTORY_KEY)
  const history = addEntry(
    (stored[HISTORY_KEY] as History | undefined) ?? {},
    key,
    toEntry(snapshot),
  )
  await chrome.storage.local.set({ [HISTORY_KEY]: history })
  return {
    status: 'saved',
    points: historyPoints(history[key], snapshot.scanMode),
  }
}

/** Save a scan if history is on. Never throws: the scan itself still counts. */
export function recordScan(snapshot: AnalysisSnapshot): Promise<HistoryState> {
  return oneAtATime(async () => {
    const stored = await chrome.storage.local.get(ENABLED_KEY)
    if (stored[ENABLED_KEY] !== true) return { status: 'off' } as const
    return save(snapshot)
  }).catch((err: unknown) => {
    console.warn('[PageLens] saving the result failed:', err)
    return { status: 'skipped', reason: 'failed' } as const
  })
}

export function turnOnHistory(
  snapshot: AnalysisSnapshot,
): Promise<HistoryState> {
  return oneAtATime(async () => {
    await chrome.storage.local.set({ [ENABLED_KEY]: true })
    return save(snapshot)
  })
}

export function turnOffHistory(): Promise<HistoryState> {
  return oneAtATime(async () => {
    await chrome.storage.local.remove([ENABLED_KEY, HISTORY_KEY])
    return { status: 'off' } as const
  })
}
