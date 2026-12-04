interface Props {
  /** The URL the page loaded with, before the app changed route. */
  loadedUrl: string
  /** The URL the tab is on now. */
  currentUrl: string
  onReload: () => void
}

/** Path plus hash route, as the visitor would recognise it. */
function routeOf(url: string): string {
  try {
    const { pathname, hash } = new URL(url)
    return pathname + (/^#!?\//.test(hash) ? hash : '')
  } catch {
    return url
  }
}

/**
 * Shown when a single-page app has changed route since the page loaded (#8).
 * The quick scan reads every resource since that load, so the figures cover
 * all the views in between, not only this one. A fresh load measures this
 * view on its own.
 */
export function RouteChangeNotice({ loadedUrl, currentUrl, onReload }: Props) {
  return (
    <div className="flex flex-col gap-2 rounded-ij-sm border border-ij-warning px-2.5 py-2 text-xs text-ij-text-secondary">
      <p>
        This page changed address after it loaded, from{' '}
        <code className="text-ij-text [overflow-wrap:anywhere]">
          {routeOf(loadedUrl)}
        </code>{' '}
        to{' '}
        <code className="text-ij-text [overflow-wrap:anywhere]">
          {routeOf(currentUrl)}
        </code>
        , as single-page apps do. These figures cover everything loaded since
        then, not only this view.
      </p>
      <button
        type="button"
        onClick={onReload}
        className="self-start rounded-ij-sm border border-ij-border px-2 py-1 font-medium text-ij-primary transition-colors hover:border-ij-primary"
      >
        Reload and measure this view ↻
      </button>
    </div>
  )
}
