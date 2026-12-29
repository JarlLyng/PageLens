import { useEffect, useState } from 'react'
import { useAnalysis } from './hooks/useAnalysis'
import { EcoScoreCard } from './components/EcoScoreCard'
import { CarbonEstimateCard } from './components/CarbonEstimateCard'
import { HostingBadge } from './components/HostingBadge'
import { WeightBreakdownView } from './components/WeightBreakdown'
import { Recommendations } from './components/Recommendations'
import { Methodology } from './components/Methodology'
import { ScanModeBar } from './components/ScanModeBar'
import { RouteChangeNotice } from './components/RouteChangeNotice'
import { CachedFilesNotice } from './components/CachedFilesNotice'
import { HistoryCard } from './components/HistoryCard'
import { FeedbackLink } from './components/FeedbackLink'
import { openReport } from '@/lib/report'
import { setMonthlyVisits } from '@/lib/settings'

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

function LoadingSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-4">
      <div className="h-20 rounded-ij-md bg-ij-muted" />
      <div className="h-16 rounded-ij-md bg-ij-muted" />
      <div className="h-24 rounded-ij-md bg-ij-muted" />
    </div>
  )
}

export function App() {
  const { state, runDeepScan, reloadAndScan, setHistory } = useAnalysis()
  const [visits, setVisits] = useState<number | null>(null)

  // Seed the visits control from the analyzed snapshot once it arrives.
  useEffect(() => {
    if (state.status === 'ready') setVisits(state.snapshot.carbon.monthlyVisits)
  }, [state])

  function handleVisitsChange(next: number) {
    setVisits(next)
    void setMonthlyVisits(next)
  }

  return (
    <main className="flex flex-col gap-4 bg-ij-bg p-4 font-sans text-ij-text">
      <header className="flex items-center gap-2">
        {/* The extension's own icon, as BotLens shows its own (#137). The
            48 px file is the full-size one, without the store's padding. */}
        <img src="/icons/icon48.png" alt="" width={28} height={28} />
        <h1 className="text-base font-semibold">PageLens</h1>
        {state.status === 'ready' && (
          <button
            type="button"
            title="Opens the result in a new tab, where you can save it as a PDF."
            onClick={() =>
              void openReport({
                snapshot: state.snapshot,
                monthlyVisits: visits ?? state.snapshot.carbon.monthlyVisits,
              })
            }
            className="ml-auto rounded-ij-sm border border-ij-border px-2 py-1 text-xs font-medium text-ij-primary transition-colors hover:border-ij-primary"
          >
            PDF report
          </button>
        )}
      </header>

      {state.status === 'loading' && (
        <>
          {state.detail && (
            <p className="text-center text-xs text-ij-text-secondary">
              {state.detail}
            </p>
          )}
          <LoadingSkeleton />
        </>
      )}

      {state.status === 'error' && (
        <p className="rounded-ij-md border border-ij-border bg-ij-card p-3 text-sm text-ij-error">
          {state.message}
        </p>
      )}

      {state.status === 'ready' && (
        <>
          <p
            className="truncate text-xs text-ij-text-secondary"
            title={state.snapshot.pageUrl}
          >
            {hostnameOf(state.snapshot.pageUrl)}
          </p>
          <ScanModeBar
            scanMode={state.snapshot.scanMode}
            coverage={state.snapshot.coverage}
            hiddenFiles={state.snapshot.hiddenFiles}
            onDeepScan={__STORE_BUILD__ ? undefined : runDeepScan}
          />
          {/* One notice at a time: the reload in either one settles both. */}
          {state.snapshot.routeChangedFrom ? (
            <RouteChangeNotice
              loadedUrl={state.snapshot.routeChangedFrom}
              currentUrl={state.snapshot.pageUrl}
              onReload={reloadAndScan}
            />
          ) : (
            state.snapshot.unsizedFiles > 0 && (
              <CachedFilesNotice
                count={state.snapshot.unsizedFiles}
                onReload={reloadAndScan}
              />
            )
          )}
          <EcoScoreCard
            score={state.snapshot.score}
            hiddenFiles={state.snapshot.hiddenFiles}
            fileCount={state.snapshot.weight.resourceCount}
          />
          <HistoryCard
            history={state.history}
            onTurnOn={() => setHistory(state.snapshot, true)}
            onTurnOff={() => setHistory(state.snapshot, false)}
          />
          <CarbonEstimateCard
            gramsPerView={state.snapshot.carbon.gramsPerView}
            monthlyVisits={visits ?? state.snapshot.carbon.monthlyVisits}
            onVisitsChange={handleVisitsChange}
          />
          <HostingBadge hosting={state.snapshot.hosting} />
          <WeightBreakdownView
            weight={state.snapshot.weight}
            hiddenFiles={state.snapshot.hiddenFiles}
          />
          <Recommendations items={state.snapshot.recommendations} />
          <Methodology />
        </>
      )}

      <FeedbackLink />
    </main>
  )
}
