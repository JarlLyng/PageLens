import { GWF_CACHE_TTL_MS } from '@/core/constants'
import type { HostingResult } from '@/core/types'

const GREENCHECK_URL =
  'https://api.thegreenwebfoundation.org/api/v3/greencheck/'

interface GreencheckResponse {
  green: boolean
  hosted_by?: string | null
}

interface CacheEntry {
  status: HostingResult['status']
  hostedBy: string | null
  checkedAt: number
}

const CACHE_PREFIX = 'gwf:'

function cacheKey(hostname: string): string {
  return CACHE_PREFIX + hostname
}

function isFresh(entry: CacheEntry | undefined): entry is CacheEntry {
  return !!entry && Date.now() - entry.checkedAt <= GWF_CACHE_TTL_MS
}

/** The cached results, by key. Every key names a site. */
async function readAll(): Promise<Record<string, CacheEntry | undefined>> {
  const stored = await chrome.storage.local.get(null)
  return Object.fromEntries(
    Object.entries(stored).filter(([key]) => key.startsWith(CACHE_PREFIX)),
  ) as Record<string, CacheEntry | undefined>
}

/** Also deletes every expired entry, so no site's name stays for good. */
async function readCache(hostname: string): Promise<CacheEntry | null> {
  const cache = await readAll()
  const expired = Object.keys(cache).filter((key) => !isFresh(cache[key]))
  if (expired.length > 0) await chrome.storage.local.remove(expired)
  const entry = cache[cacheKey(hostname)]
  return isFresh(entry) ? entry : null
}

/**
 * Forget every cached result. Up to 1.5.0 they were saved from incognito windows
 * too, and an entry doesn't say where it came from.
 */
export async function clearHostingCache(): Promise<void> {
  await chrome.storage.local.remove(Object.keys(await readAll()))
}

async function writeCache(hostname: string, entry: CacheEntry): Promise<void> {
  await chrome.storage.local.set({ [cacheKey(hostname)]: entry })
}

/**
 * Look up green-hosting status for a hostname, cached per host with a TTL.
 * Any network/parse failure degrades gracefully to "unknown". The cache names
 * the site, so nothing is added to it from an incognito window.
 */
export async function checkGreenHosting(
  hostname: string,
  incognito: boolean,
): Promise<HostingResult> {
  const cached = await readCache(hostname)
  if (cached) return { status: cached.status, hostedBy: cached.hostedBy }

  try {
    const res = await fetch(GREENCHECK_URL + encodeURIComponent(hostname))
    if (!res.ok) throw new Error(`GWF responded ${res.status}`)
    const data = (await res.json()) as GreencheckResponse

    const result: HostingResult = {
      status: data.green ? 'green' : 'not-green',
      hostedBy: data.hosted_by ?? null,
    }
    if (!incognito)
      await writeCache(hostname, { ...result, checkedAt: Date.now() })
    return result
  } catch (err) {
    console.warn('[PageLens] greencheck failed:', err)
    return { status: 'unknown', hostedBy: null }
  }
}
