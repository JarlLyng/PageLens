import { defineManifest } from '@crxjs/vite-plugin'
import pkg from './package.json'

// Store build omits `debugger` (and the deep-scan feature) for faster review.
const isStore = process.env.PAGELENS_STORE === '1'
const permissions = ['activeTab', 'scripting', 'storage']
if (!isStore) permissions.push('debugger')

// Safari has no `debugger` API, so its build is always a store build too.
// 16.4 is the first version with module service workers and with
// PerformanceResourceTiming.transferSize, which the quick scan reads.
const isSafari = process.env.PAGELENS_TARGET === 'safari'
if (isSafari && !isStore) {
  throw new Error('Build for Safari with PAGELENS_STORE=1.')
}

export default defineManifest({
  manifest_version: 3,
  name: 'PageLens',
  description: isSafari
    ? 'Estimates the carbon footprint of the current page.'
    : pkg.description,
  version: pkg.version,
  icons: {
    16: 'icons/icon16.png',
    32: 'icons/icon32.png',
    48: 'icons/icon48.png',
    128: 'icons/icon128.png',
  },
  action: {
    default_popup: 'src/popup/index.html',
    default_title: 'PageLens — analyze this page',
    default_icon: {
      16: 'icons/icon16.png',
      32: 'icons/icon32.png',
      48: 'icons/icon48.png',
      128: 'icons/icon128.png',
    },
  },
  background: {
    service_worker: 'src/background/service-worker.ts',
    type: 'module',
  },
  permissions,
  host_permissions: ['https://api.thegreenwebfoundation.org/*'],
  ...(isSafari && {
    browser_specific_settings: { safari: { strict_min_version: '16.4' } },
  }),
})
