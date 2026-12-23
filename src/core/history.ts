// Saved results per page, and what changed since the last one (#5).

import { estimateCarbon } from './carbon'
import { HISTORY_MAX_PAGES, HISTORY_MAX_PER_PAGE } from './constants'
import { hashRoute, normalizePath } from './route'
import { computeEcoScore } from './score'
import type {
  AnalysisSnapshot,
  History,
  HistoryEntry,
  HistoryPoint,
  HistorySkipReason,
  ScanMode,
} from './types'

/**
 * The address a page's results are saved under: origin and path, plus a hash
 * route. The query is left out, because it can hold a search, an e-mail
 * address or a login token. Null for anything but http(s).
 */
export function pageKey(pageUrl: string): string | null {
  let url: URL
  try {
    url = new URL(pageUrl)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  const route = hashRoute(url.hash).split('?')[0]
  return url.origin + normalizePath(url.pathname) + route
}

/**
 * Why this scan can't be saved, or null when it can. A result that covers
 * several views, or misses the size of cached files, would show a difference
 * the page never had.
 */
export function skipReason(
  snapshot: Pick<
    AnalysisSnapshot,
    'pageUrl' | 'incognito' | 'routeChangedFrom' | 'unsizedFiles'
  >,
): HistorySkipReason | null {
  if (snapshot.incognito) return 'incognito'
  if (!pageKey(snapshot.pageUrl)) return 'unsupported-address'
  if (snapshot.routeChangedFrom) return 'several-views'
  if (snapshot.unsizedFiles > 0) return 'cached-files'
  return null
}

export function toEntry(snapshot: AnalysisSnapshot): HistoryEntry {
  return {
    at: snapshot.collectedAt,
    loadedAt: snapshot.loadedAt,
    mode: snapshot.scanMode,
    bytes: snapshot.weight.totalBytes,
    hosting: snapshot.hosting.status,
    bestPractices: snapshot.score.subScores.bestPractices,
  }
}

/**
 * Add a result. Opening the popup again on the same load replaces the result
 * from that load, so "last time" is always an earlier load of the page.
 */
export function addEntry(
  history: History,
  key: string,
  entry: HistoryEntry,
): History {
  const earlier = (history[key] ?? []).filter(
    (e) => e.loadedAt !== entry.loadedAt || e.mode !== entry.mode,
  )
  const next = {
    ...history,
    [key]: [...earlier, entry].slice(-HISTORY_MAX_PER_PAGE),
  }
  const lastSeen = (page: string) => next[page][next[page].length - 1].at
  const kept = Object.keys(next)
    .sort((a, b) => lastSeen(b) - lastSeen(a))
    .slice(0, HISTORY_MAX_PAGES)
  return Object.fromEntries(kept.map((page) => [page, next[page]]))
}

/**
 * The results to show, oldest first. Only one kind of scan at a time: the
 * deep scan counts bytes the quick scan can't see.
 */
export function historyPoints(
  entries: HistoryEntry[],
  mode: ScanMode,
): HistoryPoint[] {
  return entries
    .filter((entry) => entry.mode === mode)
    .map(({ at, bytes, hosting, bestPractices }) => {
      const { gramsPerView } = estimateCarbon(bytes, hosting, 1)
      const { score } = computeEcoScore({
        gramsPerView,
        totalBytes: bytes,
        hosting,
        bestPractices,
      })
      return { at, bytes, gramsPerView, score, hosting }
    })
}
