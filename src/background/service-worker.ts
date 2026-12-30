// PageLens background service worker (MV3).
//
// Owns the analysis pipeline. Quick scan uses the Performance API via injection;
// deep scan uses the DevTools Protocol (exact bytes + JS coverage). Both feed the
// same snapshot builder.

import { aggregateWeight } from '@/core/aggregate'
import { classifyResources } from '@/core/classify'
import { estimateCarbon } from '@/core/carbon'
import { combineCoverage } from '@/core/coverage'
import {
  bestPracticesScore,
  generateRecommendations,
} from '@/core/recommendations'
import { routeChangedSinceLoad } from '@/core/route'
import { computeEcoScore } from '@/core/score'
import { collectPageResources } from '@/content/collector'
import { checkGreenHosting, clearHostingCache } from '@/lib/greenweb'
import { recordScan, turnOffHistory, turnOnHistory } from '@/lib/history'
import { getMonthlyVisits, migrateSettingsFromSync } from '@/lib/settings'
import type {
  AnalysisSnapshot,
  CoverageSummary,
  RawCollectorResult,
  ScanMode,
} from '@/core/types'
import type {
  PageLensRequest,
  PageLensResponse,
  ScanRequest,
  ScanResult,
} from '@/lib/messaging'

chrome.runtime.onInstalled.addListener((details) => {
  console.info('[PageLens] service worker installed:', details.reason)
  // Runs on install too: another profile on an older version may have put
  // the setting in storage.sync, which Chrome then brings to this one.
  migrateSettingsFromSync().catch((err: unknown) =>
    console.warn('[PageLens] settings migration failed:', err),
  )
  if (details.reason === 'update') {
    clearHostingCache().catch((err: unknown) =>
      console.warn('[PageLens] clearing the hosting cache failed:', err),
    )
  }
})

function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname
  } catch {
    return null
  }
}

/**
 * Shared pipeline: raw capture (+ optional coverage) → full snapshot.
 *
 * `freshLoad` is true when this scan reloaded the page itself (deep scan,
 * reload-and-scan). The figures then cover one load of the current view, even
 * if the app redirected on the client while loading, so there is no route
 * change to report.
 */
async function buildSnapshot(
  tabId: number,
  raw: RawCollectorResult,
  scanMode: ScanMode,
  coverage: CoverageSummary | null,
  freshLoad: boolean,
): Promise<AnalysisSnapshot> {
  // The deep scan sees every size, so a 0 there is a real one.
  const resources = classifyResources(raw).map((resource) =>
    scanMode === 'deep' ? { ...resource, hidden: false } : resource,
  )
  const weight = aggregateWeight(raw)
  const recommendations = generateRecommendations({
    weight,
    resources,
    autoplayVideoCount: raw.autoplayVideoCount,
    coverage,
  })

  const { incognito } = await chrome.tabs.get(tabId)
  const hostname = hostnameOf(raw.pageUrl)
  const hosting = hostname
    ? await checkGreenHosting(hostname, incognito)
    : { status: 'unknown' as const, hostedBy: null }

  const monthlyVisits = await getMonthlyVisits()
  const carbon = estimateCarbon(
    weight.totalBytes,
    hosting.status,
    monthlyVisits,
  )

  const score = computeEcoScore({
    gramsPerView: carbon.gramsPerView,
    totalBytes: weight.totalBytes,
    hosting: hosting.status,
    bestPractices: bestPracticesScore(recommendations),
  })

  return {
    pageUrl: raw.pageUrl,
    collectedAt: raw.collectedAt,
    loadedAt: raw.loadedAt,
    incognito,
    scanMode,
    weight,
    autoplayVideoCount: raw.autoplayVideoCount,
    hosting,
    carbon,
    score,
    recommendations,
    coverage,
    routeChangedFrom:
      !freshLoad && routeChangedSinceLoad(raw.loadedUrl, raw.pageUrl)
        ? raw.loadedUrl
        : null,
    unsizedFiles: freshLoad ? 0 : weight.unsizedCount,
    hiddenFiles: scanMode === 'deep' ? 0 : weight.hiddenCount,
  }
}

async function quickScan(
  tabId: number,
  freshLoad = false,
): Promise<AnalysisSnapshot> {
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    func: collectPageResources,
  })
  const raw = injection?.result
  if (!raw) throw new Error('Collector returned no data for this tab.')
  return buildSnapshot(tabId, raw, 'quick', null, freshLoad)
}

const RELOAD_TIMEOUT_MS = 15_000
const RELOAD_SETTLE_MS = 1_500

/** Resolves once the tab has finished loading, or rejects on timeout. */
function waitForLoad(tabId: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener)
      reject(new Error('The page took too long to reload.'))
    }, RELOAD_TIMEOUT_MS)
    function listener(id: number, info: { status?: string }) {
      if (id !== tabId || info.status !== 'complete') return
      clearTimeout(timer)
      chrome.tabs.onUpdated.removeListener(listener)
      resolve()
    }
    chrome.tabs.onUpdated.addListener(listener)
  })
}

/**
 * Reload the tab and quick-scan the fresh load, so a single-page app's current
 * view is measured on its own (#8). It goes past the cache, as the deep scan
 * does: a plain reload reuses files the browser has, and those can report 300
 * bytes instead of their size. The activeTab grant from the toolbar click
 * survives the reload; no further permission is needed.
 */
async function reloadAndScan(tabId: number): Promise<AnalysisSnapshot> {
  const loaded = waitForLoad(tabId)
  await chrome.tabs.reload(tabId, { bypassCache: true })
  await loaded
  // Let late and lazy resources land, as the deep scan does.
  await new Promise((resolve) => setTimeout(resolve, RELOAD_SETTLE_MS))
  return quickScan(tabId, true)
}

async function deepScan(tabId: number): Promise<AnalysisSnapshot> {
  // Guarding the dynamic import with the compile-time flag makes the import()
  // unreachable in the store build, so Rollup drops the deep-scan chunk (and all
  // chrome.debugger code) entirely.
  if (__STORE_BUILD__)
    throw new Error('Deep scan is not available in this build.')
  const { runDeepScan } = await import('./deep-scan')
  const { raw, scripts, cssRules, cssSheets } = await runDeepScan(tabId)
  return buildSnapshot(
    tabId,
    raw,
    'deep',
    combineCoverage(scripts, cssRules, cssSheets),
    true,
  )
}

function runScan(request: ScanRequest): Promise<AnalysisSnapshot> {
  switch (request.type) {
    case 'ANALYZE':
      return quickScan(request.tabId)
    case 'RELOAD_SCAN':
      return reloadAndScan(request.tabId)
    case 'DEEP_SCAN':
      return deepScan(request.tabId)
  }
}

async function scan(request: ScanRequest): Promise<ScanResult> {
  const snapshot = await runScan(request)
  return { snapshot, history: await recordScan(snapshot) }
}

function handle(request: PageLensRequest): Promise<unknown> | null {
  switch (request.type) {
    case 'ANALYZE':
    case 'RELOAD_SCAN':
    case 'DEEP_SCAN':
      return scan(request)
    case 'HISTORY_ON':
      return turnOnHistory(request.snapshot)
    case 'HISTORY_OFF':
      return turnOffHistory()
    default:
      return null
  }
}

chrome.runtime.onMessage.addListener(
  (request: PageLensRequest, _sender, sendResponse) => {
    const work = handle(request)
    if (!work) return undefined

    work
      .then((data) =>
        sendResponse({ ok: true, data } satisfies PageLensResponse<unknown>),
      )
      .catch((err: unknown) =>
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Analysis failed.',
        } satisfies PageLensResponse<unknown>),
      )

    // Keep the message channel open for the async response.
    return true
  },
)
