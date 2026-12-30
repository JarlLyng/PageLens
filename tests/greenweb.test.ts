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
        onInstalled: { addListener: () => {} },
        onMessage: { addListener: (added: Listener) => (listener = added) },
      },
      tabs: { get: async () => ({ incognito }) },
      scripting: { executeScript: async () => [{ result: raw }] },
      storage: {
        local: {
          get: async (key: string) => ({ [key]: data[key] }),
          set: async (items: object) => void Object.assign(data, items),
        },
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
})
