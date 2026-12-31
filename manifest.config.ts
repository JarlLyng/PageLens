import { defineManifest } from '@crxjs/vite-plugin'
import pkg from './package.json'

// Store build omits `debugger` (and the deep-scan feature) for faster review.
const isStore = process.env.PAGELENS_STORE === '1'
const permissions = ['activeTab', 'scripting', 'storage']
if (!isStore) permissions.push('debugger')

// Safari has no `debugger` API, so its build is always a store build too.
// 16.4 is the first version with PerformanceResourceTiming.transferSize, which
// the quick scan reads.
const isSafari = process.env.PAGELENS_TARGET === 'safari'
if (isSafari && !isStore) {
  throw new Error('Build for Safari with PAGELENS_STORE=1.')
}

const icon = {
  16: 'icons/icon16.png',
  32: 'icons/icon32.png',
  48: 'icons/icon48.png',
  128: 'icons/icon128.png',
}

// Safari draws the toolbar icon in one colour, from its outline. The app icon
// has a filled background, so it would turn into a black square there.
const safariToolbarIcon = {
  16: 'safari/toolbar/toolbar-16.png',
  19: 'safari/toolbar/toolbar-19.png',
  32: 'safari/toolbar/toolbar-32.png',
  38: 'safari/toolbar/toolbar-38.png',
  48: 'safari/toolbar/toolbar-48.png',
  96: 'safari/toolbar/toolbar-96.png',
}

export default defineManifest({
  manifest_version: 3,
  name: 'PageLens',
  description: isSafari
    ? 'Estimates the carbon footprint of the current page.'
    : pkg.description,
  version: pkg.version,
  icons: icon,
  action: {
    default_popup: 'src/popup/index.html',
    default_title: 'PageLens — analyze this page',
    default_icon: isSafari ? safariToolbarIcon : icon,
  },
  // Safari doesn't reliably start a background script, so its popup does the
  // work (see src/lib/messaging.ts).
  ...(!isSafari && {
    background: {
      service_worker: 'src/background/service-worker.ts',
      type: 'module' as const,
    },
  }),
  permissions,
  host_permissions: ['https://api.thegreenwebfoundation.org/*'],
  ...(isSafari && {
    browser_specific_settings: { safari: { strict_min_version: '16.4' } },
  }),
})
