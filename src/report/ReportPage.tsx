import { reportAddress } from '@/core/report'
import { formatGrams } from '@/lib/format'
import type { Report } from '@/lib/report'
import { EcoScoreCard } from '@/popup/components/EcoScoreCard'
import { HostingBadge } from '@/popup/components/HostingBadge'
import { Recommendations } from '@/popup/components/Recommendations'
import { ScanModeBar } from '@/popup/components/ScanModeBar'
import { WeightBreakdownView } from '@/popup/components/WeightBreakdown'
import type { AnalysisSnapshot } from '@/core/types'

const WEBSITE = 'https://pagelens.iamjarl.com'

/** What makes the figures differ from one visit to this page, if anything. */
function Caveats({ snapshot }: { snapshot: AnalysisSnapshot }) {
  const { routeChangedFrom, unsizedFiles } = snapshot
  if (!routeChangedFrom && unsizedFiles === 0) return null
  return (
    <div className="flex flex-col gap-2 rounded-ij-sm border border-ij-warning px-2.5 py-2 text-xs text-ij-text-secondary">
      {routeChangedFrom && (
        <p>
          The page changed address after it loaded, as single-page apps do.
          These figures cover everything loaded since then, not only this view.
        </p>
      )}
      {unsizedFiles > 0 && (
        <p>
          The browser reused{' '}
          {unsizedFiles === 1 ? '1 file' : `${unsizedFiles} files`} from an
          earlier visit without reporting the size, so the page looks lighter
          than it is.
        </p>
      )}
    </div>
  )
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-1 flex-col rounded-ij-md border border-ij-border p-3">
      <span className="text-xl font-semibold tabular-nums">{value}</span>
      <span className="text-xs text-ij-text-secondary">{label}</span>
    </div>
  )
}

/** Where the print window keeps "save as PDF", which differs by browser. */
function SaveHint() {
  if (!__SAFARI_BUILD__) {
    return (
      <p>
        In the print window, choose <strong>Save as PDF</strong> as the
        destination.
      </p>
    )
  }
  // Safari on iPad says it is a Mac, but no Mac has a touch screen.
  return navigator.maxTouchPoints > 0 ? (
    <p>
      In the print window, tap the <strong>share button</strong>, then{' '}
      <strong>Save to Files</strong>.
    </p>
  ) : (
    <p>
      In the print window, open the <strong>PDF</strong> menu and choose{' '}
      <strong>Save as PDF</strong>.
    </p>
  )
}

export function ReportPage({ report }: { report: Report | null }) {
  if (!report) {
    return (
      <main className="mx-auto max-w-2xl p-8 text-sm text-ij-text">
        <h1 className="mb-2 text-xl font-semibold">
          This report is no longer here
        </h1>
        <p className="text-ij-text-secondary">
          PageLens keeps a report only until the browser closes. Open PageLens
          on the page and choose PDF report to make a new one.
        </p>
      </main>
    )
  }

  const { snapshot, monthlyVisits } = report
  const { gramsPerView } = snapshot.carbon

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 bg-ij-bg p-8 font-sans text-ij-text print:max-w-none print:p-0">
      <div className="flex items-center justify-between gap-4 rounded-ij-md bg-ij-muted p-3 text-xs text-ij-text-secondary print:hidden">
        <SaveHint />
        <button
          type="button"
          onClick={() => window.print()}
          className="shrink-0 rounded-ij-sm bg-ij-primary px-3 py-1.5 text-sm font-medium text-ij-on-primary transition-colors hover:bg-ij-primary-hover"
        >
          Save as PDF
        </button>
      </div>

      <header className="flex items-start gap-3">
        {/* Sharp in print. The margin takes back the padding the store asks for. */}
        <img
          src="/icons/icon128.png"
          alt=""
          width={56}
          height={56}
          className="-m-[7px] mr-0"
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="text-xl font-semibold">PageLens report</h1>
          <p className="text-sm [overflow-wrap:anywhere]">
            {reportAddress(snapshot.pageUrl)}
          </p>
          <p className="text-xs text-ij-text-secondary">
            Measured{' '}
            {new Date(snapshot.collectedAt).toLocaleString('en', {
              dateStyle: 'long',
              timeStyle: 'short',
            })}
          </p>
        </div>
      </header>

      <ScanModeBar
        scanMode={snapshot.scanMode}
        coverage={snapshot.coverage}
        hiddenFiles={snapshot.hiddenFiles}
      />
      <Caveats snapshot={snapshot} />
      <EcoScoreCard
        score={snapshot.score}
        hiddenFiles={snapshot.hiddenFiles}
        fileCount={snapshot.weight.resourceCount}
      />

      <section className="flex gap-3">
        <Figure value={formatGrams(gramsPerView)} label="CO₂ per view" />
        <Figure
          value={formatGrams(gramsPerView * monthlyVisits * 12)}
          label={`CO₂ per year, at ${monthlyVisits.toLocaleString('en')} visits a month`}
        />
      </section>

      <HostingBadge hosting={snapshot.hosting} />
      <WeightBreakdownView
        weight={snapshot.weight}
        hiddenFiles={snapshot.hiddenFiles}
      />
      <Recommendations items={snapshot.recommendations} expanded />

      <footer className="flex flex-col gap-2 border-t border-ij-border pt-3 text-xs leading-relaxed text-ij-text-secondary">
        <p>
          These figures are estimates, not exact measurements. CO₂ comes from
          CO2.js and the Sustainable Web Design model, applied to the bytes the
          browser loaded. Green hosting is looked up at The Green Web
          Foundation. The Eco Score blends carbon (40%), page weight (30%),
          green hosting (15%) and best practices (15%).
        </p>
        <p>
          Made with PageLens {chrome.runtime.getManifest().version} ·{' '}
          <a href={WEBSITE} className="text-ij-primary">
            pagelens.iamjarl.com
          </a>
        </p>
      </footer>
    </main>
  )
}
