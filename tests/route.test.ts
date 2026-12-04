import { describe, expect, it } from 'vitest'
import { routeChangedSinceLoad } from '../src/core/route'

describe('routeChangedSinceLoad', () => {
  it('is false when nothing moved', () => {
    expect(
      routeChangedSinceLoad('https://app.test/docs', 'https://app.test/docs'),
    ).toBe(false)
  })

  it('is true when the path changed (history.pushState)', () => {
    expect(
      routeChangedSinceLoad('https://app.test/', 'https://app.test/pricing'),
    ).toBe(true)
  })

  it('is true when a hash router changed route', () => {
    expect(
      routeChangedSinceLoad(
        'https://app.test/#/inbox',
        'https://app.test/#/settings',
      ),
    ).toBe(true)
    expect(
      routeChangedSinceLoad('https://app.test/', 'https://app.test/#!/about'),
    ).toBe(true)
  })

  it('ignores a plain anchor', () => {
    expect(
      routeChangedSinceLoad('https://app.test/', 'https://app.test/#faq'),
    ).toBe(false)
  })

  it('ignores a query rewritten in place', () => {
    expect(
      routeChangedSinceLoad(
        'https://app.test/post?utm_source=feed',
        'https://app.test/post',
      ),
    ).toBe(false)
  })

  it('ignores a trailing slash', () => {
    expect(
      routeChangedSinceLoad(
        'https://app.test/about/',
        'https://app.test/about',
      ),
    ).toBe(false)
  })

  it('is false without a loaded URL or with a malformed one', () => {
    expect(routeChangedSinceLoad(null, 'https://app.test/x')).toBe(false)
    expect(routeChangedSinceLoad('not a url', 'https://app.test/x')).toBe(false)
  })
})
