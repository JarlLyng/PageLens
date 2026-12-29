import { describe, expect, it } from 'vitest'
import {
  categorize,
  classifyResource,
  isHidden,
  isThirdParty,
  isUnsized,
  resolveBytes,
} from '@/core/classify'

describe('categorize', () => {
  it('detects by file extension regardless of initiatorType', () => {
    expect(categorize('https://x.com/app.js', 'link')).toBe('js')
    expect(categorize('https://x.com/main.css', 'script')).toBe('css')
    expect(categorize('https://x.com/logo.png', 'other')).toBe('image')
    expect(categorize('https://x.com/font.woff2', 'css')).toBe('font')
    expect(categorize('https://x.com/clip.mp4', 'other')).toBe('video')
  })

  it('handles query strings on the extension', () => {
    expect(categorize('https://x.com/a.js?v=3', 'other')).toBe('js')
  })

  it('falls back to initiatorType when the extension is unknown', () => {
    expect(categorize('https://x.com/api/data', 'script')).toBe('js')
    expect(categorize('https://x.com/track', 'img')).toBe('image')
    expect(categorize('https://x.com/xhr', 'xmlhttprequest')).toBe('other')
  })
})

// The figures below are what Chrome reported for a local test page.
describe('resolveBytes', () => {
  it('counts what came over the network, headers included', () => {
    expect(
      resolveBytes({ transferSize: 200_302, encodedBodySize: 200_002 }),
    ).toBe(200_302)
  })

  it('counts the body of a file read from the cache', () => {
    expect(resolveBytes({ transferSize: 0, encodedBodySize: 200_002 })).toBe(
      200_002,
    )
  })

  it('counts the body of a cached file the server only confirmed', () => {
    expect(resolveBytes({ transferSize: 300, encodedBodySize: 22_149 })).toBe(
      22_149,
    )
  })
})

describe('isHidden', () => {
  const page = 'https://example.com/shop'
  const hidden = {
    url: 'https://cdn.other.com/a.js',
    initiatorType: 'script',
    transferSize: 0,
    encodedBodySize: 0,
    decodedBodySize: 0,
    responseStatus: 0,
  }

  it('finds files another origin hides the size of', () => {
    expect(isHidden(hidden, page)).toBe(true)
    expect(isHidden({ ...hidden, initiatorType: 'iframe' }, page)).toBe(true)
    // With CORS but no Timing-Allow-Origin, only the status shows.
    expect(
      isHidden(
        { ...hidden, initiatorType: 'fetch', responseStatus: 200 },
        page,
      ),
    ).toBe(true)
  })

  it('leaves files with a size alone, cached ones too', () => {
    expect(isHidden({ ...hidden, encodedBodySize: 200_002 }, page)).toBe(false)
  })

  it('leaves the page’s own files and other extensions’ files alone', () => {
    expect(isHidden({ ...hidden, url: 'https://example.com/a.js' }, page)).toBe(
      false,
    )
    expect(
      isHidden({ ...hidden, url: 'chrome-extension://abc/a.js' }, page),
    ).toBe(false)
  })

  it('leaves pings and empty or failed answers alone', () => {
    for (const initiatorType of ['beacon', 'fetch', 'xmlhttprequest'])
      expect(isHidden({ ...hidden, initiatorType }, page)).toBe(false)
    expect(isHidden({ ...hidden, responseStatus: 204 }, page)).toBe(false)
    expect(isHidden({ ...hidden, responseStatus: 404 }, page)).toBe(false)
  })
})

describe('isUnsized', () => {
  // Measured in Chrome: a script confirmed with a 304 on reload.
  const confirmed = {
    url: 'https://x.com/app.js',
    initiatorType: 'script',
    transferSize: 300,
    encodedBodySize: 0,
    decodedBodySize: 0,
    responseStatus: 200,
  }

  it('finds a cached file that hides its size', () => {
    expect(isUnsized(confirmed)).toBe(true)
  })

  it('leaves files with a size alone', () => {
    expect(isUnsized({ ...confirmed, encodedBodySize: 400_002 })).toBe(false)
  })

  // Another origin's files show their sizes with Timing-Allow-Origin, but not
  // their status.
  it('finds scripts from another origin, but not its tracking pixels', () => {
    expect(isUnsized({ ...confirmed, responseStatus: 0 })).toBe(true)
    expect(
      isUnsized({ ...confirmed, initiatorType: 'img', responseStatus: 0 }),
    ).toBe(false)
  })

  it('leaves cross-origin files that hide everything alone', () => {
    expect(
      isUnsized({ ...confirmed, transferSize: 0, responseStatus: 0 }),
    ).toBe(false)
  })

  it('leaves empty answers alone: beacons, fetch() and 204', () => {
    expect(isUnsized({ ...confirmed, initiatorType: 'beacon' })).toBe(false)
    expect(isUnsized({ ...confirmed, initiatorType: 'fetch' })).toBe(false)
    expect(isUnsized({ ...confirmed, responseStatus: 204 })).toBe(false)
  })
})

describe('isThirdParty', () => {
  const page = 'https://www.example.com/page'

  it('treats subdomains of the same registrable domain as first-party', () => {
    expect(isThirdParty('https://cdn.example.com/a.js', page)).toBe(false)
  })

  it('treats a different registrable domain as third-party', () => {
    expect(isThirdParty('https://googletagmanager.com/gtm.js', page)).toBe(true)
  })

  it('handles multi-part public suffixes correctly', () => {
    expect(isThirdParty('https://foo.co.uk/a.js', 'https://bar.co.uk/p')).toBe(
      true,
    )
    expect(
      isThirdParty('https://a.foo.co.uk/x.js', 'https://foo.co.uk/p'),
    ).toBe(false)
  })

  it('treats data URLs as first-party', () => {
    expect(isThirdParty('data:image/png;base64,AAAA', page)).toBe(false)
  })

  // Hosting platforms are on the private half of the public suffix list. If
  // that half is ignored, every site on github.io collapses into one domain
  // and a stranger's tracker counts as the page's own — which only ever
  // flatters the score.
  describe('platform-hosted pages', () => {
    it('treats another account on the same platform as third-party', () => {
      const ownPage = 'https://myproject.github.io/app/'
      expect(
        isThirdParty('https://otherperson.github.io/tracker.js', ownPage),
      ).toBe(true)
      expect(
        isThirdParty(
          'https://shop-b.vercel.app/a.js',
          'https://shop-a.vercel.app/',
        ),
      ).toBe(true)
      expect(
        isThirdParty('https://b.netlify.app/a.js', 'https://a.netlify.app/'),
      ).toBe(true)
    })

    it('still treats the page platform-host as its own first-party', () => {
      const ownPage = 'https://myproject.github.io/app/'
      expect(isThirdParty('https://myproject.github.io/app.js', ownPage)).toBe(
        false,
      )
    })

    it('treats a real CDN as third-party from a platform-hosted page', () => {
      expect(
        isThirdParty(
          'https://cdn.jsdelivr.net/lib.js',
          'https://myproject.github.io/app/',
        ),
      ).toBe(true)
    })
  })

  // Regression guard: honouring private suffixes must not reclassify ordinary
  // sites, which is where almost every scan actually happens.
  describe('ordinary domains are unaffected', () => {
    it('keeps subdomains of one company first-party', () => {
      expect(isThirdParty('https://api.example.com/a', page)).toBe(false)
      expect(isThirdParty('https://www.example.com/a', page)).toBe(false)
    })

    it('keeps multi-part ICANN suffixes intact', () => {
      expect(
        isThirdParty('https://sub.example.com.au/a', 'https://example.com.au/'),
      ).toBe(false)
      expect(
        isThirdParty('https://www.google.co.uk/a', 'https://google.co.uk/'),
      ).toBe(false)
    })
  })
})

describe('classifyResource', () => {
  it('combines category, bytes and third-party detection', () => {
    const result = classifyResource(
      {
        url: 'https://cdn.other.com/lib.js',
        initiatorType: 'script',
        transferSize: 5000,
        encodedBodySize: 4800,
        decodedBodySize: 12000,
      },
      'https://example.com/',
    )
    expect(result).toEqual({
      url: 'https://cdn.other.com/lib.js',
      category: 'js',
      bytes: 5000,
      thirdParty: true,
      hidden: false,
    })
  })
})
