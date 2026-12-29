import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reportAddress, reportTitle } from '../src/core/report'
import { loadReport, openReport, type Report } from '../src/lib/report'

const collectedAt = new Date(2026, 0, 5, 23, 30).getTime()

describe('reportAddress', () => {
  // A report is made to be passed on.
  it('leaves out the query, the anchor and any login', () => {
    expect(reportAddress('https://u:p@example.com/a?token=1#faq')).toBe(
      'https://example.com/a',
    )
  })

  it('does not show where a local file is', () => {
    expect(reportAddress('file:///Users/me/page.html')).toBe('Local page')
  })
})

describe('reportTitle', () => {
  it('names the site and the local day, for the PDF’s file name', () => {
    expect(
      reportTitle({
        pageUrl: 'https://www.example.com/a?b=c',
        collectedAt,
        incognito: false,
      }),
    ).toBe('PageLens report - www.example.com - 2026-01-05')
  })

  it('does not name a page from an incognito window', () => {
    expect(
      reportTitle({
        pageUrl: 'https://example.com/',
        collectedAt,
        incognito: true,
      }),
    ).toBe('PageLens report')
  })
})

describe('openReport and loadReport', () => {
  let session: Record<string, unknown>
  const create = vi.fn()
  const local = { set: vi.fn() }

  beforeEach(() => {
    session = {}
    create.mockReset()
    local.set.mockReset()
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://id/${path}` },
      storage: {
        local,
        session: {
          set: async (items: Record<string, unknown>) =>
            void Object.assign(session, items),
          get: async (key: string) => ({ [key]: session[key] }),
          remove: async (key: string) => void delete session[key],
        },
      },
      tabs: { create },
    })
  })

  const report = (incognito: boolean) =>
    ({ snapshot: { incognito }, monthlyVisits: 500 }) as unknown as Report

  async function open(incognito: boolean): Promise<string> {
    await openReport(report(incognito))
    return new URL(create.mock.calls[0][0].url).hash.slice(1)
  }

  it('hands the figures over in memory only', async () => {
    const id = await open(false)
    expect(await loadReport(id)).toEqual(report(false))
    // Still there after a reload of the tab.
    expect(await loadReport(id)).toEqual(report(false))
    expect(local.set).not.toHaveBeenCalled()
  })

  it('forgets a report from an incognito window once it is shown', async () => {
    const id = await open(true)
    expect(await loadReport(id)).toEqual(report(true))
    expect(session).toEqual({})
  })

  it('says so when the report is gone', async () => {
    expect(await loadReport('unknown')).toBeNull()
  })
})
