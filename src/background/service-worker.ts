// PageLens background service worker (MV3).
//
// Chrome only: the Safari build has no background script.

import { answer } from '@/background/answer'
import { clearHostingCache } from '@/lib/greenweb'
import { migrateSettingsFromSync } from '@/lib/settings'
import type { PageLensRequest } from '@/lib/messaging'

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

chrome.runtime.onMessage.addListener(
  (request: PageLensRequest, _sender, sendResponse) => {
    const response = answer(request)
    if (!response) return undefined
    void response.then(sendResponse)
    // Keep the message channel open for the async response.
    return true
  },
)
