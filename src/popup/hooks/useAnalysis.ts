import { useCallback, useEffect, useRef, useState } from 'react'
import { sendMessage } from '@/lib/messaging'
import type { AnalysisSnapshot, HistoryState } from '@/core/types'

export type AnalysisState =
  | { status: 'loading'; detail?: string }
  | { status: 'ready'; snapshot: AnalysisSnapshot; history: HistoryState }
  | { status: 'error'; message: string }

const UNSCRIPTABLE =
  /^(chrome|edge|about|chrome-extension|safari-web-extension|view-source|devtools):/

const REQUEST_TYPE = {
  quick: 'ANALYZE',
  deep: 'DEEP_SCAN',
  reload: 'RELOAD_SCAN',
} as const

interface Target {
  tabId: number
  url: string
}

export function useAnalysis() {
  const [state, setState] = useState<AnalysisState>({ status: 'loading' })
  const targetRef = useRef<Target | null>(null)

  const resolveTarget = useCallback(async (): Promise<Target> => {
    if (targetRef.current) return targetRef.current
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id || !tab.url) throw new Error('No active tab to analyze.')
    if (UNSCRIPTABLE.test(tab.url)) {
      throw new Error('This page can’t be analyzed (browser-internal page).')
    }
    const target = { tabId: tab.id, url: tab.url }
    targetRef.current = target
    return target
  }, [])

  const run = useCallback(
    async (mode: 'quick' | 'deep' | 'reload') => {
      setState({
        status: 'loading',
        detail: mode === 'quick' ? undefined : 'Reloading page and measuring…',
      })
      try {
        const target = await resolveTarget()
        const response = await sendMessage({
          type: REQUEST_TYPE[mode],
          tabId: target.tabId,
        })
        if (!response.ok) throw new Error(response.error)
        setState({ status: 'ready', ...response.data })
      } catch (err: unknown) {
        setState({
          status: 'error',
          message: err instanceof Error ? err.message : 'Analysis failed.',
        })
      }
    },
    [resolveTarget],
  )

  useEffect(() => {
    void run('quick')
  }, [run])

  const runDeepScan = useCallback(() => void run('deep'), [run])
  const reloadAndScan = useCallback(() => void run('reload'), [run])

  const setHistory = useCallback(
    async (snapshot: AnalysisSnapshot, on: boolean) => {
      const response = await sendMessage(
        on ? { type: 'HISTORY_ON', snapshot } : { type: 'HISTORY_OFF' },
      )
      if (!response.ok) throw new Error(response.error)
      const history = response.data
      setState((current) =>
        current.status === 'ready' && current.snapshot === snapshot
          ? { ...current, history }
          : current,
      )
    },
    [],
  )

  return { state, runDeepScan, reloadAndScan, setHistory }
}
