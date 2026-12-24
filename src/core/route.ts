// Single-page apps change the address without loading a new document (#8).
// The Resource Timing buffer keeps everything since the document loaded, so a
// quick scan after a few client-side route changes measures all of those
// views together. Detecting it lets the popup say so and offer a fresh load.

/** A hash that a router uses for its routes (#/about, #!/about), not an anchor. */
export function hashRoute(hash: string): string {
  return /^#!?\//.test(hash) ? hash : ''
}

/** "/about/" and "/about" are the same route; "/" stays "/". */
export function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
}

/**
 * Whether the page has moved to another route since its document loaded.
 *
 * A different path counts, and so does a different hash route. A plain
 * anchor (#faq) and a different query do not: an anchor loads nothing, and
 * a query is often rewritten in place (tracking parameters stripped on
 * load), which would flag pages nobody navigated.
 */
export function routeChangedSinceLoad(
  loadedUrl: string | null,
  currentUrl: string,
): boolean {
  if (!loadedUrl) return false
  let loaded: URL
  let current: URL
  try {
    loaded = new URL(loadedUrl)
    current = new URL(currentUrl)
  } catch {
    return false
  }
  if (loaded.origin !== current.origin) return false
  if (normalizePath(loaded.pathname) !== normalizePath(current.pathname)) {
    return true
  }
  return hashRoute(loaded.hash) !== hashRoute(current.hash)
}
