// The report page's texts (#6). A report is made to be passed on, so it names
// the page the way saved results do: never with the query.

import { pageKey } from './history'
import type { AnalysisSnapshot } from './types'

/** The page's address as the report shows it. */
export function reportAddress(pageUrl: string): string {
  return pageKey(pageUrl) ?? 'Local page'
}

/**
 * The report's title, which the browser suggests as the PDF's file name. It
 * also ends up in the browser's history, so a page from an incognito window
 * is not named.
 */
export function reportTitle({
  pageUrl,
  collectedAt,
  incognito,
}: Pick<AnalysisSnapshot, 'pageUrl' | 'collectedAt' | 'incognito'>): string {
  const page = pageKey(pageUrl)
  if (incognito || !page) return 'PageLens report'
  const date = new Date(collectedAt)
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-')
  return `PageLens report - ${new URL(page).hostname} - ${day}`
}
