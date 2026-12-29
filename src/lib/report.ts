import type { AnalysisSnapshot } from '@/core/types'

/** What the popup hands to the report page (#6). */
export interface Report {
  snapshot: AnalysisSnapshot
  /** As the popup shows it: the user may have changed it since the scan. */
  monthlyVisits: number
}

const keyOf = (id: string) => `report:${id}`

/**
 * Open the report in a new tab. The figures go through storage.session, which
 * is kept in memory, never on disk, and is emptied when the browser closes.
 */
export async function openReport(report: Report): Promise<void> {
  const id = crypto.randomUUID()
  await chrome.storage.session.set({ [keyOf(id)]: report })
  await chrome.tabs.create({
    url: chrome.runtime.getURL(`src/report/index.html#${id}`),
  })
}

/**
 * The report with this id, or null when the browser has closed since. One from
 * an incognito window can be read once: nothing about it stays behind.
 */
export async function loadReport(id: string): Promise<Report | null> {
  const key = keyOf(id)
  const stored = await chrome.storage.session.get(key)
  const report = (stored[key] as Report | undefined) ?? null
  if (report?.snapshot.incognito) await chrome.storage.session.remove(key)
  return report
}
