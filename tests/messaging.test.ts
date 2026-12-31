import { afterEach, describe, expect, it, vi } from 'vitest'
import { sendMessage } from '@/lib/messaging'

function stubBrowser(safari: boolean) {
  const runtimeSend = vi.fn().mockResolvedValue({ ok: true, data: 'worker' })
  const remove = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('__SAFARI_BUILD__', safari)
  vi.stubGlobal('chrome', {
    runtime: { sendMessage: runtimeSend },
    storage: { local: { remove } },
    scripting: {
      executeScript: vi.fn().mockRejectedValue(new Error('No access')),
    },
  })
  return { runtimeSend, remove }
}

afterEach(() => vi.unstubAllGlobals())

describe('sendMessage', () => {
  it('asks the service worker in Chrome', async () => {
    const { runtimeSend, remove } = stubBrowser(false)
    const response = await sendMessage({ type: 'HISTORY_OFF' })
    expect(response).toEqual({ ok: true, data: 'worker' })
    expect(runtimeSend).toHaveBeenCalledWith({ type: 'HISTORY_OFF' })
    expect(remove).not.toHaveBeenCalled()
  })

  // Safari on iPhone doesn't start the background script again after it has
  // been closed, so a message to it is never answered.
  it('does the work in the popup in Safari', async () => {
    const { runtimeSend, remove } = stubBrowser(true)
    const response = await sendMessage({ type: 'HISTORY_OFF' })
    expect(response.ok).toBe(true)
    expect(remove).toHaveBeenCalled()
    expect(runtimeSend).not.toHaveBeenCalled()
  })

  it('answers a failed scan with its error in Safari', async () => {
    stubBrowser(true)
    expect(await sendMessage({ type: 'ANALYZE', tabId: 1 })).toEqual({
      ok: false,
      error: 'No access',
    })
  })
})
