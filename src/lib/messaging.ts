import type { AnalysisSnapshot, HistoryState } from '@/core/types'

/** Popup → service worker request. */
export interface AnalyzeRequest {
  type: 'ANALYZE'
  tabId: number
}

/** Deep scan: attach the debugger, reload, and measure exact bytes + JS coverage. */
export interface DeepScanRequest {
  type: 'DEEP_SCAN'
  tabId: number
}

/** Reload the tab, then quick-scan the fresh load (#8). */
export interface ReloadScanRequest {
  type: 'RELOAD_SCAN'
  tabId: number
}

export type ScanRequest = AnalyzeRequest | DeepScanRequest | ReloadScanRequest

/** Turn history on, and save the result the popup is showing (#5). */
export interface HistoryOnRequest {
  type: 'HISTORY_ON'
  snapshot: AnalysisSnapshot
}

/** Turn history off and delete everything it saved (#5). */
export interface HistoryOffRequest {
  type: 'HISTORY_OFF'
}

export type HistoryRequest = HistoryOnRequest | HistoryOffRequest

export type PageLensRequest = ScanRequest | HistoryRequest

export interface ScanResult {
  snapshot: AnalysisSnapshot
  history: HistoryState
}

export type PageLensResponse<T> =
  { ok: true; data: T } | { ok: false; error: string }

/**
 * Popup → pipeline. In Chrome the service worker answers, so a scan survives
 * the popup closing. In Safari on iPhone the background script isn't started
 * again after Safari has been closed, and the message is never answered. The
 * popup can call every API a quick scan needs, so there it does the work itself.
 */
export async function sendMessage<R extends PageLensRequest>(
  request: R,
): Promise<
  PageLensResponse<R extends HistoryRequest ? HistoryState : ScanResult>
> {
  if (__SAFARI_BUILD__) {
    const { answer } = await import('@/background/answer')
    return answer(request) as ReturnType<typeof sendMessage<R>>
  }
  return chrome.runtime.sendMessage(request)
}
