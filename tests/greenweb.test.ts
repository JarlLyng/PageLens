import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RawCollectorResult } from '@/core/types'
import type { PageLensRequest } from '@/lib/messaging'

type Listener = (
  request: PageLensRequest,
  sender: unknown,
  sendResponse: (response: unknown) => void,
) => unknown

const raw: RawCollectorResult = {
  pageUrl: 'https://secret.example/',
  loadedUrl: 'https://secret.example/',
  navigation: { transferSize: 1, encodedBodySize: 1, decodedBodySize: 1 },
  resources: [],
  autoplayVideoCount: 0,
  collectedAt: 10,
  loadedAt: 5,
}

describe('the green-hosting result of a scan', () => {
  let data: Record<string, unknown>
  let incognito: boolean
  let listener: Listener
  let installed: (details: { reason: string }) => void
  const greencheck = vi.fn()

  const scan = () =>
    new Promise((resolve) =>
      listener({ type: 'ANALYZE', tabId: 1 }, null, resolve),
    )

  beforeEach(async () => {
    data = {}
    greencheck.mockReset().mockResolvedValue({
      ok: true,
      json: async () => ({ green: true, hosted_by: 'Example Host' }),
    })
    vi.stubGlobal('fetch', greencheck)
    vi.stubGlobal('chrome', {
      runtime: {
        onInstalled: {
          addListener: (added: typeof installed) => (installed = added),
        },
        onMessage: { addListener: (added: Listener) => (listener = added) },
      },
      tabs: { get: async () => ({ incognito }) },
      scripting: { executeScript: async () => [{ result: raw }] },
      storage: {
        local: {
          get: async (key: string | null) =>
            key === null ? { ...data } : { [key]: data[key] },
          remove: async (keys: string | string[]) => {
            for (const key of [keys].flat()) delete data[key]
          },
          set: async (items: object) => void Object.assign(data, items),
        },
        sync: { get: async () => ({}) },
      },
    })
    vi.resetModules()
    await import('@/background/service-worker')
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is kept for the next scan', async () => {
    incognito = false
    await scan()
    await scan()
    expect(Object.keys(data)).toEqual(['gwf:secret.example'])
    expect(greencheck).toHaveBeenCalledTimes(1)
  })

  it('is not kept from an incognito window', async () => {
    incognito = true
    expect(await scan()).toMatchObject({
      ok: true,
      data: { snapshot: { hosting: { status: 'green' } } },
    })
    expect(data).toEqual({})
  })
  const saved = (daysAgo: number) => ({
    status: 'green',
    hostedBy: null,
    checkedAt: Date.now() - daysAgo * 24 * 60 * 60 * 1000,
  })

  it.each([false, true])(
    'deletes the expired results of other sites (incognito: %s)',
    async (inIncognito) => {
      incognito = inIncognito
      data = {
        'gwf:old.example': saved(8),
        'gwf:recent.example': saved(6),
        monthlyVisits: 500,
      }
      await scan()
      expect(data).not.toHaveProperty(['gwf:old.example'])
      expect(data).toHaveProperty(['gwf:recent.example'])
      expect(data.monthlyVisits).toBe(500)
    },
  )

  it('asks again when the result has expired', async () => {
    incognito = false
    data = { 'gwf:secret.example': saved(8) }
    await scan()
    expect(greencheck).toHaveBeenCalledTimes(1)
    expect(data['gwf:secret.example']).toMatchObject({
      hostedBy: 'Example Host',
    })
  })

  it.each([
    ['update', ['historyEnabled', 'monthlyVisits']],
    ['chrome_update', ['gwf:a.example', 'historyEnabled', 'monthlyVisits']],
  ])('after %s keeps %j', async (reason, kept) => {
    data = {
      'gwf:a.example': saved(1),
      historyEnabled: true,
      monthlyVisits: 500,
    }
    installed({ reason })
    await new Promise((resolve) => setTimeout(resolve))
    expect(Object.keys(data).sort()).toEqual(kept)
  })
})
