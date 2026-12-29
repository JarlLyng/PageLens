import { getDomain } from 'tldts'
import type {
  ClassifiedResource,
  RawCollectorResult,
  RawResourceEntry,
  ResourceCategory,
} from './types'

// Extension-based detection is more reliable than initiatorType (e.g. fonts and
// images pulled in by CSS both report initiatorType "css"), so we try it first.
const EXTENSION_CATEGORY: Array<[RegExp, ResourceCategory]> = [
  [/\.(?:css)(?:$|\?)/i, 'css'],
  [/\.(?:m?js|cjs)(?:$|\?)/i, 'js'],
  [/\.(?:jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?)(?:$|\?)/i, 'image'],
  [/\.(?:woff2?|ttf|otf|eot)(?:$|\?)/i, 'font'],
  [/\.(?:mp4|webm|ogg|ogv|mov|m4v|avi|mkv|m4s|ts)(?:$|\?)/i, 'video'],
]

const INITIATOR_CATEGORY: Record<string, ResourceCategory> = {
  script: 'js',
  css: 'css',
  link: 'css',
  img: 'image',
  image: 'image',
  imageset: 'image',
  input: 'image',
  video: 'video',
  audio: 'video',
  track: 'video',
  font: 'font',
}

/**
 * The bytes a first-time visitor downloads for this file, as far as the
 * browser tells. transferSize is what came over the network now: 0 for a file
 * read from the cache, and 300 for one the browser only checked with the
 * server (a 304). The body size is then the real figure.
 */
export function resolveBytes(
  entry: Pick<RawResourceEntry, 'transferSize' | 'encodedBodySize'>,
): number {
  return Math.max(entry.transferSize, entry.encodedBodySize)
}

function hasNoBody(entry: RawResourceEntry): boolean {
  return entry.encodedBodySize === 0 && entry.decodedBodySize === 0
}

/**
 * Whether the browser reused this file from an earlier visit without telling
 * its size. After checking a file with the server, Chrome sometimes reports
 * the 300 bytes of headers and a body of 0; the file then counts as almost
 * nothing.
 *
 * Only for what a page loads as a file: an empty answer to fetch() or a beacon
 * is ordinary. Chrome shows no status for another origin's files, and an empty
 * image from there is usually a tracking pixel, so those are left out.
 */
export function isUnsized(entry: RawResourceEntry): boolean {
  if (entry.transferSize === 0 || !hasNoBody(entry)) return false
  const isImage = ['img', 'image'].includes(entry.initiatorType)
  if (entry.responseStatus === 200)
    return isImage || CODE_INITIATORS.has(entry.initiatorType)
  return !entry.responseStatus && CODE_INITIATORS.has(entry.initiatorType)
}

const CODE_INITIATORS = new Set(['script', 'link', 'css'])
const REQUEST_INITIATORS = new Set(['fetch', 'xmlhttprequest', 'beacon'])

/**
 * Whether this file comes from another origin that doesn't show its size: no
 * Timing-Allow-Origin header, so every size is 0 (#140). Chrome reports a file
 * that failed or was blocked the same way, so the count can include those.
 */
export function isHidden(entry: RawResourceEntry, pageUrl: string): boolean {
  if (entry.transferSize > 0 || !hasNoBody(entry)) return false
  let url: URL
  try {
    url = new URL(entry.url)
    if (url.origin === new URL(pageUrl).origin) return false
  } catch {
    return false
  }
  // Not what other extensions add to the page.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  // With CORS the status is visible: count what was answered with a body.
  if (entry.responseStatus)
    return entry.responseStatus >= 200 && entry.responseStatus < 204
  // Without one, a request from a script is mostly a tracking ping.
  return !REQUEST_INITIATORS.has(entry.initiatorType)
}

export function categorize(
  url: string,
  initiatorType: string,
): ResourceCategory {
  let pathname = url
  try {
    pathname = new URL(url).pathname
  } catch {
    /* data: / blob: / malformed — fall through to initiatorType */
  }
  for (const [pattern, category] of EXTENSION_CATEGORY) {
    if (pattern.test(pathname)) return category
  }
  return INITIATOR_CATEGORY[initiatorType] ?? 'other'
}

// The public suffix list has an ICANN section (com, co.uk, com.au) and a
// private one (github.io, vercel.app, netlify.app, pages.dev, blogspot.com,
// s3.amazonaws.com …). tldts ignores the private section by default, which
// collapses every site on a hosting platform into one domain: a tracker on a
// stranger's github.io then counts as the page's own.
//
// Honouring it costs something too — an organisation split across
// foo.github.io and foo-assets.github.io now sees them as separate parties.
// That is what eTLD+1 actually means, and undercounting a stranger's tracker
// as first-party is the worse error of the two: it only ever flatters the
// score, and it does so on exactly the kind of page this extension gets run
// on.
const DOMAIN_OPTIONS = { allowPrivateDomains: true } as const

/** Third-party = different registrable domain (eTLD+1) than the page. */
export function isThirdParty(resourceUrl: string, pageUrl: string): boolean {
  const pageDomain = getDomain(pageUrl, DOMAIN_OPTIONS)
  const resourceDomain = getDomain(resourceUrl, DOMAIN_OPTIONS)
  // Data/blob URLs (no domain) are inlined into the page → first-party.
  if (!resourceDomain) return false
  if (!pageDomain) return false
  return resourceDomain !== pageDomain
}

export function classifyResource(
  entry: RawResourceEntry,
  pageUrl: string,
): ClassifiedResource {
  return {
    url: entry.url,
    category: categorize(entry.url, entry.initiatorType),
    bytes: resolveBytes(entry),
    thirdParty: isThirdParty(entry.url, pageUrl),
    hidden: isHidden(entry, pageUrl),
  }
}

/** Classify every fetched resource (excludes the main HTML document). */
export function classifyResources(
  raw: RawCollectorResult,
): ClassifiedResource[] {
  return raw.resources.map((entry) => classifyResource(entry, raw.pageUrl))
}
