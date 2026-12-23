import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HISTORY_MAX_PAGES, HISTORY_MAX_PER_PAGE } from '../src/core/constants'
import { describeChange, formatBytes } from '../src/core/format'
import {
  addEntry,
  historyPoints,
  pageKey,
  skipReason,
} from '../src/core/history'
import { recordScan, turnOffHistory, turnOnHistory } from '../src/lib/history'
import type { AnalysisSnapshot, History, HistoryEntry } from '../src/core/types'

function entry(over: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    at: 1,
    loadedAt: 1,
    mode: 'quick',
    bytes: 2_000_000,
    hosting: 'green',
    bestPractices: 80,
    ...over,
  }
}

function snapshot(over: Record<string, unknown> = {}): AnalysisSnapshot {
  return {
    pageUrl: 'https://example.com/about?email=me@example.com#team',
    collectedAt: 10,
    loadedAt: 5,
    incognito: false,
    scanMode: 'quick',
    weight: { totalBytes: 2_000_000 },
    hosting: { status: 'green', hostedBy: null },
    score: { subScores: { bestPractices: 80 } },
    routeChangedFrom: null,
    unsizedFiles: 0,
    ...over,
  } as unknown as AnalysisSnapshot
}

describe('pageKey', () => {
  it('leaves out the query, the anchor and any login', () => {
    expect(pageKey('https://u:p@example.com/a/?token=1#faq')).toBe(
      'https://example.com/a',
    )
  })

  it('keeps ports and hash routes apart, without the route’s query', () => {
    expect(pageKey('http://localhost:3000/#/cart?token=1')).toBe(
      'http://localhost:3000/#/cart',
    )
  })

  it('refuses anything but http(s)', () => {
    expect(pageKey('file:///Users/me/page.html')).toBeNull()
    expect(pageKey('not a url')).toBeNull()
  })
})

describe('skipReason', () => {
  it('saves an ordinary scan', () => {
    expect(skipReason(snapshot())).toBeNull()
  })

  it('never saves from an incognito window', () => {
    expect(skipReason(snapshot({ incognito: true }))).toBe('incognito')
  })

  it('skips results that would show a difference the page never had', () => {
    expect(
      skipReason(snapshot({ routeChangedFrom: 'https://example.com/' })),
    ).toBe('several-views')
    expect(skipReason(snapshot({ unsizedFiles: 2 }))).toBe('cached-files')
  })
})

describe('addEntry', () => {
  it('replaces the result from the same load', () => {
    let history: History = addEntry({}, 'a', entry({ at: 1, loadedAt: 1 }))
    history = addEntry(history, 'a', entry({ at: 2, loadedAt: 2, bytes: 5 }))
    history = addEntry(history, 'a', entry({ at: 3, loadedAt: 2, bytes: 6 }))
    expect(history.a.map((e) => e.bytes)).toEqual([2_000_000, 6])
  })

  it('keeps the newest results of a page', () => {
    let history: History = {}
    for (let i = 1; i <= HISTORY_MAX_PER_PAGE + 3; i++)
      history = addEntry(history, 'a', entry({ at: i, loadedAt: i }))
    expect(history.a).toHaveLength(HISTORY_MAX_PER_PAGE)
    expect(history.a[0].at).toBe(4)
  })

  it('drops the page measured longest ago', () => {
    let history: History = {}
    for (let i = 1; i <= HISTORY_MAX_PAGES; i++)
      history = addEntry(history, `p${i}`, entry({ at: i, loadedAt: i }))
    history = addEntry(history, 'p1', entry({ at: 900, loadedAt: 900 }))
    history = addEntry(history, 'new', entry({ at: 901, loadedAt: 901 }))
    expect(Object.keys(history)).toHaveLength(HISTORY_MAX_PAGES)
    expect(history).toHaveProperty('p1')
    expect(history).not.toHaveProperty('p2')
  })
})

describe('historyPoints', () => {
  it('compares only results from the same kind of scan', () => {
    const points = historyPoints(
      [entry({ at: 1 }), entry({ at: 2, mode: 'deep' }), entry({ at: 3 })],
      'quick',
    )
    expect(points.map((p) => p.at)).toEqual([1, 3])
  })

  it('works out a higher score and less CO₂ for a lighter page', () => {
    const [heavy, light] = historyPoints(
      [entry({ bytes: 6_000_000 }), entry({ bytes: 1_500_000 })],
      'quick',
    )
    expect(light.score).toBeGreaterThan(heavy.score)
    expect(light.gramsPerView).toBeLessThan(heavy.gramsPerView)
  })
})

describe('describeChange', () => {
  it('gives the size and direction of a change', () => {
    expect(describeChange(3 * 1024 ** 2, 1024 ** 2, formatBytes)).toEqual({
      before: '3.0 MB',
      after: '1.0 MB',
      amount: '2.0 MB',
      direction: 'down',
    })
  })

  it('calls figures that read the same the same', () => {
    expect(describeChange(2_000_000, 2_000_400, formatBytes).direction).toBe(
      'same',
    )
  })
})

// The privacy promise: nothing is saved until the user turns history on, it
// stays in storage.local, and turning it off deletes it.
describe('saved history', () => {
  let data: Record<string, unknown>
  let sync: { get: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> }
  let set: ReturnType<typeof vi.fn>

  beforeEach(() => {
    data = {}
    sync = { get: vi.fn(), set: vi.fn() }
    set = vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(data, structuredClone(items))
    })
    vi.stubGlobal('chrome', {
      storage: {
        sync,
        local: {
          get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
          set,
          remove: async (keys: string[]) => {
            for (const key of keys) delete data[key]
          },
        },
      },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('saves nothing while it is off', async () => {
    expect(await recordScan(snapshot())).toEqual({ status: 'off' })
    expect(set).not.toHaveBeenCalled()
  })

  it('saves the current result when turned on, then compares', async () => {
    const first = await turnOnHistory(snapshot())
    expect(first).toMatchObject({ status: 'saved', points: [{ at: 10 }] })
    const second = await recordScan(snapshot({ collectedAt: 20, loadedAt: 15 }))
    expect(second).toMatchObject({
      status: 'saved',
      points: [{ at: 10 }, { at: 20 }],
    })
    expect(sync.set).not.toHaveBeenCalled()
  })

  it('stores no query, and nothing from incognito', async () => {
    await turnOnHistory(snapshot())
    expect(JSON.stringify(data)).not.toContain('email')
    expect(Object.keys(data.history as History)).toEqual([
      'https://example.com/about',
    ])
    await recordScan(
      snapshot({ incognito: true, pageUrl: 'https://secret.example/' }),
    )
    expect(JSON.stringify(data)).not.toContain('secret')
  })

  it('deletes everything when turned off, even with a scan under way', async () => {
    await turnOnHistory(snapshot())
    const off = turnOffHistory()
    const late = recordScan(snapshot({ collectedAt: 30, loadedAt: 30 }))
    expect(await off).toEqual({ status: 'off' })
    expect(await late).toEqual({ status: 'off' })
    expect(data).toEqual({})
  })

  it('loses no result when two scans finish together', async () => {
    await turnOnHistory(snapshot())
    await Promise.all([
      recordScan(snapshot({ pageUrl: 'https://a.example/' })),
      recordScan(snapshot({ pageUrl: 'https://b.example/' })),
    ])
    expect(Object.keys(data.history as History)).toHaveLength(3)
  })

  it('keeps the scan when saving fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await turnOnHistory(snapshot())
    set.mockRejectedValueOnce(new Error('QUOTA_BYTES quota exceeded'))
    expect(await recordScan(snapshot())).toEqual({
      status: 'skipped',
      reason: 'failed',
    })
  })
})
