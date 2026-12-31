# Changelog

All notable changes to PageLens are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/), and this project adheres to
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Internal

- The Safari build measures in the popup and has no background script. Safari on
  iPhone doesn't start one again after Safari has been closed, so the popup kept
  loading until PageLens was turned off and on (#24). Chrome is unchanged.

## [1.5.1] - 2026-12-31

### Fixed

- **The name of a site measured in an incognito window was saved.** It was in
  the green-hosting result, which PageLens keeps for a week so it doesn't have
  to ask again. Results from incognito windows are no longer saved, and the
  update deletes the ones saved before.
- Expired green-hosting results are deleted at the next scan. They used to stay
  on the device.

### Changed

- "Compare with last time" says that results stay on this **device**, not this
  computer.

### Internal

- An app for Safari on Mac, iPhone and iPad in `safari/` (#24). It holds the
  same extension as Chrome, without deep scan, and shows whether PageLens is on
  in Safari and how to use it. Not in the App Store yet.
- In Safari, the report's text at the bottom is no longer split between two
  pages, and the report says where that browser saves a PDF.

## [1.5.0] - 2026-12-30

### Added

- **PDF report:** a button in the popup opens the result as a report in a new
  tab, ready to save as a PDF and pass on (#6). It has the Eco Score, the CO₂
  estimate, green hosting, page weight and every recommendation, and says what
  is missing from the figures. The page's address is written without anything
  after a "?". PageLens keeps the report in memory until the browser closes,
  and one from an incognito window only until it has been shown.

### Fixed

- **A good grade for a page that was hardly measured.** When ten files or
  more, and at least a quarter of the page's, hide their size, PageLens now
  says next to the grade that the score is probably too high, and how many
  files are missing. The score itself is worked out as before.
- The recommendations said "0 B" about files that hide their size. They now say
  "size unknown", or how many are missing from the size.

### Internal

- `npm run package:safari` builds an experimental Safari package from the
  debugger-free store build (#24). Nothing is published from it yet.

## [1.4.0] - 2026-12-24

### Added

- **Compare with last time:** PageLens can save your results and show what
  changed in Eco Score, page weight and CO₂ since you last measured the same
  page, with a small line of the score over time (#5). It is off until you
  turn it on. The results stay on your computer, without anything after a "?"
  in the address, and nothing is saved from incognito windows. Turning it off
  deletes them all.

### Fixed

- **Pages looked lighter after a reload.** A file the browser already had, and
  only checked with the server, counted as 300 bytes. PageLens now counts its
  real size. When the browser doesn't report the size at all, the popup says so
  and offers **Reload and measure everything**.
- **Files from other servers that hide their size** were left out of the page
  weight without a word, while the popup called some bytes "estimated" (#140).
  It now says how many files are not counted, and no longer calls the page's
  own cached files estimated.
- "Reload and measure this view" now reloads past the browser's cache, so every
  file is counted.

## [1.3.1] - 2026-12-22

### Changed

- **A new icon:** a page under a magnifier, a lime line on black, in the same
  family as the other IAMJARL apps. The 128 px icon now has the transparent
  padding Chrome asks for, so it no longer looks larger than other extensions.
  The popup shows the icon in its header, where a purple "P" tile used to be.

### Internal

- `npm run icons`, which drew the old icon in code, is gone; the icons come
  from the design system. `npm run package:store` now fails if the store build
  asks for the `debugger` permission or an icon is not as Chrome asks.
- Dependency housekeeping: tldts 7.6.6 and newer build and test tooling.

## [1.3.0] - 2026-12-04

### Added

- **Single-page apps:** when a page has changed address since it loaded, as
  React, Vue and similar apps do when you click around, the popup now says that
  the figures cover everything loaded since then, not only the current view,
  and offers **Reload and measure this view**. No new permission: it uses the
  access you give PageLens when you click its icon.

### Fixed

- The "monthly visits" field counted only 1, 1,001, 2,001 … as valid, so even
  the default 10,000 was announced as invalid by screen readers. Every whole
  number is valid now; the arrow keys still move it by a thousand.

### Internal

- Dependency housekeeping: tldts 7.6.1 (a newer public suffix list for
  first/third-party detection), Tailwind CSS 4.3.5, Vite 7.3.8, and newer build
  and test tooling. Clears the open Dependabot alerts, all of them in build and
  test tooling (`minimatch`, `cross-spawn`).

## [1.2.1] - 2026-10-22

### Fixed

- The "monthly visits" setting is now stored on your device only, as the
  privacy policy says. Up to 1.2.0 it was kept in `chrome.storage.sync`, so with
  Chrome sync on, Chrome copied that one number to your Google account. The
  update moves your value to local storage and deletes the synced copy. If you
  use PageLens in several Chrome profiles, each one now keeps its own value.

### Internal

- Dependency housekeeping: design system 1.32.1, tldts 7.4.18,
  `@crxjs/vite-plugin` 3.0.0, Vite 7.3.7, and newer build and test tooling.

## [1.2.0] - 2026-10-08

### Added

- **Send feedback** at the bottom of the popup, on every screen including
  errors. It opens an email to support@iamjarl.com with the version prefilled in
  the subject — and nothing else: no page URL, nothing from the page you were
  on.

### Fixed

- Third-party detection now recognises hosting platforms. Resources from a
  different account on the same platform (`github.io`, `vercel.app`,
  `netlify.app`, `pages.dev`, `blogspot.com`, `s3.amazonaws.com` …) were
  counted as first-party, which under-reported the third-party share and
  flattered the score. **Pages hosted on those platforms may score slightly
  lower**, and more accurately; ordinary domains are unaffected.

### Internal

- Dependency housekeeping: Vite 7 for the extension build, vitest 5, design
  system v1.18.1, tldts 7.4.14, `@types/chrome` 0.3.0, eslint 10.10.0. Clears
  every open Dependabot alert; all of them were in build and test tooling.
- Publish workflow moved to Chrome Web Store API V2 ahead of Google retiring V1
  on 15 October 2026, and to keyless authentication: GitHub's OIDC token through
  Workload Identity Federation, so there is no refresh token to expire.

## [1.1.0] - 2026-07-18

### Changed

- Updated to CO2.js 0.19 (newer Sustainable Web Design model). Carbon estimates
  are now lower and more accurate — a median page is ~0.34 g (was ~0.88 g).
- Recalibrated the carbon thresholds so the **A–F grade distribution is
  unchanged**; only the displayed CO₂ figure moves.

### Internal

- Dependency & tooling housekeeping (`@types/chrome`, `eslint-plugin-react-hooks`,
  GitHub Actions, Pages deploy actions).

## [1.0.0] - 2026-07-06

First public release on the Chrome Web Store.

### Added

- Deep scan (opt-in): exact transferred bytes plus real unused JavaScript & CSS
  via the DevTools Protocol (V8 precise coverage + CSS rule-usage tracking).
- Marketing site at [pagelens.iamjarl.com](https://pagelens.iamjarl.com) with a
  sustainable web design guide.

### Changed

- Recalibrated the Eco Score thresholds against real-world data (HTTP Archive
  page-weight medians + actual CO2.js SWD output) so a typical page lands
  mid-scale (C/D) rather than failing. Green hosting is the deciding factor at
  the median.

## [0.1.0] - 2026-07-05

Initial MVP (unlisted).

### Added

- Eco Score (0–100, graded A–F) blending carbon, page weight, green hosting and
  best practices.
- CO₂ estimate per view + configurable yearly projection (CO2.js, SWD model).
- Green-hosting check via The Green Web Foundation, cached per domain.
- Page-weight breakdown by resource type with third-party share.
- Prioritized recommendations and a methodology explainer.
