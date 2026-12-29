// Shared, framework-free domain types for PageLens.
// Everything in core/ is pure and unit-testable — no chrome.* or DOM access.

export type ResourceCategory =
  'html' | 'css' | 'js' | 'image' | 'font' | 'video' | 'other'

export const RESOURCE_CATEGORIES: ResourceCategory[] = [
  'html',
  'css',
  'js',
  'image',
  'font',
  'video',
  'other',
]

/** A single resource as reported by PerformanceResourceTiming, pre-classification. */
export interface RawResourceEntry {
  url: string
  initiatorType: string
  transferSize: number
  encodedBodySize: number
  decodedBodySize: number
  /** HTTP status; 0 or absent when the server hides it from the page. */
  responseStatus?: number
}

/** Bytes for the main HTML document, from PerformanceNavigationTiming. */
export interface RawNavigationEntry {
  transferSize: number
  encodedBodySize: number
  decodedBodySize: number
}

/** Raw payload returned by the injected page collector — must be JSON-serializable. */
export interface RawCollectorResult {
  pageUrl: string
  /**
   * The URL the document was loaded with (the navigation entry). It differs
   * from pageUrl once a single-page app has changed route (#8).
   */
  loadedUrl: string | null
  navigation: RawNavigationEntry | null
  resources: RawResourceEntry[]
  autoplayVideoCount: number
  collectedAt: number
  /** When this document started loading; the same for every scan of one load. */
  loadedAt: number
}

export interface ClassifiedResource {
  url: string
  category: ResourceCategory
  bytes: number
  thirdParty: boolean
  /** From another origin that hides its size, so `bytes` is 0 (#140). */
  hidden?: boolean
}

export interface CategoryWeight {
  bytes: number
  count: number
}

/** Aggregated page weight, the output of the capture+classify stage. */
export interface WeightBreakdown {
  totalBytes: number
  resourceCount: number
  byCategory: Record<ResourceCategory, CategoryWeight>
  thirdParty: CategoryWeight
  /** Files from other origins that don't show their size; they count as 0. */
  hiddenCount: number
  /** Files reused from the browser's cache whose size it does not report. */
  unsizedCount: number
}

export type HostingStatus = 'green' | 'unknown' | 'not-green'

export interface HostingResult {
  status: HostingStatus
  /** Provider name from the Green Web Foundation, when known. */
  hostedBy: string | null
}

export interface CarbonEstimate {
  gramsPerView: number
  gramsPerYear: number
  monthlyVisits: number
  /** Model identifier, e.g. "swd" (Sustainable Web Design). */
  model: string
}

export type EcoGrade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F'

export interface SubScores {
  carbon: number
  weight: number
  hosting: number
  bestPractices: number
}

export interface EcoScore {
  /** Overall 0–100 Eco Score. */
  score: number
  grade: EcoGrade
  subScores: SubScores
}

export type ScanMode = 'quick' | 'deep'

/** JS + CSS coverage summary, only available from a deep (CDP) scan. */
export interface CoverageSummary {
  unusedJsBytes: number
  totalJsBytes: number
  /** unusedJsBytes / totalJsBytes, 0–1. */
  unusedRatio: number
  unusedCssBytes: number
  totalCssBytes: number
  /** unusedCssBytes / totalCssBytes, 0–1. */
  cssUnusedRatio: number
}

export type RecommendationImpact = 'high' | 'medium' | 'low'

export interface Recommendation {
  id: string
  title: string
  detail: string
  impact: RecommendationImpact
  category: ResourceCategory | 'general'
  /** Rough bytes that could be saved, when estimable — used for sorting. */
  savingBytes?: number
}

/** The snapshot produced for one analysis run. */
export interface AnalysisSnapshot {
  pageUrl: string
  collectedAt: number
  loadedAt: number
  /** The tab is in an incognito window; nothing about it may be stored. */
  incognito: boolean
  scanMode: ScanMode
  weight: WeightBreakdown
  autoplayVideoCount: number
  hosting: HostingResult
  carbon: CarbonEstimate
  score: EcoScore
  recommendations: Recommendation[]
  /** Present only for deep scans. */
  coverage: CoverageSummary | null
  /**
   * The URL the page loaded with, when a single-page app has changed route
   * since: the figures then cover every view since that load (#8). Null when
   * the page is still on the route it loaded, or was just reloaded.
   */
  routeChangedFrom: string | null
  /**
   * Files the browser reused from an earlier visit without saying how large
   * they are, so the page looks lighter than it is. 0 after a scan that
   * reloaded the page past the cache.
   */
  unsizedFiles: number
  /**
   * Files from other servers that hide their size and are missing from the
   * weight. 0 for a deep scan, which sees them all.
   */
  hiddenFiles: number
}

/**
 * One saved result. It holds what was measured, not the score or the CO₂:
 * those are worked out again when shown, so an update to the carbon model or
 * the thresholds never looks like a change in the page.
 */
export interface HistoryEntry {
  at: number
  loadedAt: number
  mode: ScanMode
  bytes: number
  hosting: HostingStatus
  bestPractices: number
}

/** Saved results per page (see pageKey), oldest first. */
export type History = Record<string, HistoryEntry[]>

/** A saved result with the figures the popup shows. */
export interface HistoryPoint {
  at: number
  bytes: number
  gramsPerView: number
  score: number
  hosting: HostingStatus
}

/** Why a scan is not saved, although history is on. */
export type HistorySkipReason =
  | 'incognito'
  | 'several-views'
  | 'cached-files'
  | 'unsupported-address'
  | 'failed'

export type HistoryState =
  | { status: 'off' }
  | { status: 'skipped'; reason: HistorySkipReason }
  /** This scan is the last point; the one before it is the previous result. */
  | { status: 'saved'; points: HistoryPoint[] }
