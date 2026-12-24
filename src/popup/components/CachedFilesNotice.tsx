interface Props {
  /** How many files the browser reused without reporting their size. */
  count: number
  onReload: () => void
}

/**
 * Shown when the browser reused files from an earlier visit and does not say
 * how large they are. They count as almost nothing, so the page looks lighter
 * than it is to someone who visits for the first time.
 */
export function CachedFilesNotice({ count, onReload }: Props) {
  return (
    <div className="flex flex-col gap-2 rounded-ij-sm border border-ij-warning px-2.5 py-2 text-xs text-ij-text-secondary">
      <p>
        Your browser reused {count === 1 ? '1 file' : `${count} files`} from an
        earlier visit and doesn&rsquo;t report the size, so this page looks
        lighter than it is.
      </p>
      <button
        type="button"
        onClick={onReload}
        className="self-start rounded-ij-sm border border-ij-border px-2 py-1 font-medium text-ij-primary transition-colors hover:border-ij-primary"
      >
        Reload and measure everything ↻
      </button>
    </div>
  )
}
