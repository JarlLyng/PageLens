# PageLens — Architecture

How the extension is built, as it is in the code today. A Chrome MV3 extension
that estimates the carbon footprint of the current page and turns it into an
A–F Eco Score with recommendations.

Numbers that tune the result (score thresholds, rule limits, cache lifetime)
are not repeated here: they live in
[`src/core/constants.ts`](../src/core/constants.ts), and the grade
distribution they produce is pinned by
[`tests/calibration.test.ts`](../tests/calibration.test.ts).

---

## 1. How bytes are measured: two scans

Everything else (weight, CO₂, score, recommendations) depends on how many bytes
the page transferred. The browser offers three ways to find out:

| Approach                                  | Byte accuracy                                                                         | Permission cost                                                       | Needs reload |
| ----------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------ |
| **PerformanceResourceTiming** (injected)  | Good for same-origin and Timing-Allow-Origin hosts; every size is 0 for other origins | `activeTab` + `scripting`, no banner                                  | No           |
| **`chrome.debugger`** (DevTools Protocol) | Exact: real transferred bytes per response, plus JS and CSS coverage                  | `debugger`, which shows a "PageLens is debugging this browser" banner | Yes          |
| **`chrome.webRequest`**                   | Poor: MV3 gives no reliable encoded sizes                                             | `webRequest` + broad host permissions                                 | No           |

PageLens uses the first two:

- **Quick scan** (default). `chrome.scripting.executeScript` runs
  [`collectPageResources`](../src/content/collector.ts) in the page, which reads
  the resource and navigation timing entries and counts `<video autoplay>`. No
  banner, no reload. A file counts at the larger of `transferSize` and
  `encodedBodySize` (`resolveBytes` in `core/classify.ts`), so one read from
  the cache counts at its real size. Another origin's file without a
  Timing-Allow-Origin header reports 0 for every size: it is missing from the
  total, and the popup says how many such files there are (`isHidden`).
- **Deep scan** (opt-in, full build only).
  [`background/deep-scan.ts`](../src/background/deep-scan.ts) attaches the
  debugger, enables `Network`, `Page`, `Profiler` (precise coverage), `DOM` and
  `CSS` (rule-usage tracking), reloads the tab ignoring the cache, waits for
  the load event plus a short settle, then reads exact bytes per response and
  the JS and CSS coverage, and detaches. This is the only scan that measures
  **unused JS and CSS**.

The published store build leaves the deep scan out entirely: see section 6.

---

## 2. Components

```
┌─────────────┐  ANALYZE / DEEP_SCAN  ┌────────────────────────────┐
│   Popup     │ ────────────────────▶ │  Service worker            │
│ (React app) │ ◀──────────────────── │  - runs core/ pipeline      │
└─────────────┘   AnalysisSnapshot    │  - Green Web Foundation     │
                                      │  - deep scan (full build)   │
                                      └──────┬──────────────┬──────┘
                       chrome.scripting      │              │ fetch (hostname only)
                                             ▼              ▼
                                   ┌─────────────┐  ┌───────────────────────┐
                                   │  Collector  │  │ GWF greencheck API    │
                                   │ (injected)  │  │ (cached per hostname) │
                                   └─────────────┘  └───────────────────────┘
```

**Flow:**

1. The toolbar click opens the popup.
   [`useAnalysis`](../src/popup/hooks/useAnalysis.ts) finds the active tab,
   refuses browser-internal pages, and sends `ANALYZE` (or `DEEP_SCAN`, or
   `RELOAD_SCAN`) to the service worker ([`lib/messaging.ts`](../src/lib/messaging.ts)).
2. The [service worker](../src/background/service-worker.ts) hands the request
   to [`answer`](../src/background/answer.ts), which gets the raw capture from
   the collector or the deep scan.
3. Both feed one pipeline, `buildSnapshot`: classify → aggregate →
   recommendations → green-hosting check → CO₂ → Eco Score.
4. The worker returns an `AnalysisSnapshot` and the popup renders it.

A result lives in the popup until it closes. It is stored only if the user has
turned on **Compare with last time** (section 7).

**PDF report** (#6) opens [`src/report/`](../src/report/) in a new tab with the
popup's result, always in light colours. It is not in the manifest, so
`vite.config.ts` names it as an input. The address leaves out the query
(`pageKey`), because a report is made to be passed on.

**Why the worker owns the work:** the popup can close at any moment, which
would kill an in-flight `fetch` or a deep scan, and the debugger is driven from
the background. The analysis itself is framework-free, so it is unit-tested
without a browser.

**Except in Safari:** there `sendMessage` calls `answer` in the popup, and the
build has no background script. Safari on iPhone doesn't start one again after
Safari has been closed, so the popup waited forever. Without deep scan, the popup
can call every API the scan needs. A scan stops if the popup closes.

---

## 3. Directory layout

```
manifest.config.ts         MV3 manifest (via @crxjs/vite-plugin)
vite.config.ts             build; __STORE_BUILD__ flag
src/
  core/                    pure, framework-free, unit-tested
    types.ts               raw capture, classified resources, snapshot
    classify.ts            category, first/third party, byte fallback
    aggregate.ts           bytes and counts per category, third-party share
    carbon.ts              CO2.js (SWD model)
    score.ts               sub-scores → 0–100 → A–F
    recommendations.ts     rule engine + best-practices sub-score
    coverage.ts            JS and CSS coverage → unused bytes (deep scan)
    route.ts               single-page app route change since load
    history.ts             saved results: page key, limits, comparison
    report.ts              the report's address and title
    constants.ts           thresholds, weights, limits
    format.ts              bytes, grams, percentages
  background/
    service-worker.ts      message and update handlers (Chrome)
    answer.ts              runs a request; the shared scan pipeline
    deep-scan.ts           chrome.debugger / DevTools Protocol scan
  content/collector.ts     injected Performance-timing harvest
  lib/
    messaging.ts           typed popup ↔ worker protocol
    greenweb.ts            Green Web Foundation client + cache
    settings.ts            monthly visits, in storage.local
    history.ts             saved results, in storage.local, off by default
    report.ts              hands a result to the report page, in memory
    format.ts              re-export of core/format for the UI
  popup/                   React UI (index.html, App.tsx, components/, hooks/)
  report/                  the PDF report's page, built from popup/components/
tests/                     vitest suites
scripts/
  cws.mjs                  Chrome Web Store API publishing (used by CI)
site/                      marketing site, its own npm project
```

---

## 4. Classification and weight

- **Category** ([`core/classify.ts`](../src/core/classify.ts)): from the file
  extension first, then `initiatorType`: `html | css | js | image | font |
video | other`. The deep scan maps DevTools resource types to the same
  initiator names, so one classifier serves both scans.
- **First vs third party:** each resource's registrable domain against the
  page's, with **`tldts`** and the public suffix list's private section on
  (`allowPrivateDomains`), so two accounts on `github.io` or `vercel.app` count
  as different sites.
- **Weight** ([`core/aggregate.ts`](../src/core/aggregate.ts)): the main
  document comes from the navigation entry and counts as `html`; third-party
  bytes and count are tracked across categories (a script can be both `js` and
  third party); files that hide their size are counted separately.

---

## 5. Carbon, score and recommendations

- **Carbon** ([`core/carbon.ts`](../src/core/carbon.ts)): CO2.js, Sustainable
  Web Design model, per byte, on the total transferred bytes. Only a confirmed
  green host takes the green path; unknown counts as not green. Yearly =
  grams per view × monthly visits × 12, where monthly visits is the user's
  setting.
- **Eco Score** ([`core/score.ts`](../src/core/score.ts)): a weighted sum of
  four sub-scores, each 0–100:

  | Sub-score      | Weight | How                                                            |
  | -------------- | ------ | -------------------------------------------------------------- |
  | Carbon / view  | 40%    | log scale between `CARBON_BEST_G` and `CARBON_WORST_G`         |
  | Page weight    | 30%    | log scale between `WEIGHT_BEST_BYTES` and `WEIGHT_WORST_BYTES` |
  | Green hosting  | 15%    | green 100 · unknown 50 · not green 0                           |
  | Best practices | 15%    | 100 minus a deduction per recommendation, by impact            |

  **Grade:** A ≥ 90 · B ≥ 80 · C ≥ 70 · D ≥ 60 · E ≥ 50 · F below.

- **Recommendations**
  ([`core/recommendations.ts`](../src/core/recommendations.ts)): one rule per
  finding, each returning a recommendation or nothing, sorted by impact and
  then by bytes saved:

  | Rule                    | Scan      |
  | ----------------------- | --------- |
  | `oversized-images`      | both      |
  | `animated-gif`          | both      |
  | `large-js`              | both      |
  | `excessive-third-party` | both      |
  | `large-fonts`           | both      |
  | `autoplay-video`        | both      |
  | `large-css`             | both      |
  | `unused-js`             | deep only |
  | `unused-css`            | deep only |

**Honesty rule:** what a scan cannot measure is not shown as if it could. The
quick scan never reports unused JS or CSS, and it says how
many files are missing from the weight. From `HIDDEN_FILES_WARNING`
files and `HIDDEN_SHARE_WARNING` of them on, the score card says that the score is probably too high. The score
itself is not adjusted, because there is nothing to adjust it by.

---

## 6. Manifest and builds

- MV3, an `action` popup, a module service worker (not in the Safari build)
  ([`manifest.config.ts`](../manifest.config.ts)).
- **Permissions:** `activeTab`, `scripting`, `storage`, plus `debugger` in the
  full build only.
- **Host permission:** `https://api.thegreenwebfoundation.org/*`, for the
  greencheck. It is the only request that leaves the device, and it sends the
  hostname only.
- **Two builds** from one source, switched by `PAGELENS_STORE=1`:
  - `npm run build` → `dist/`: the full extension, deep scan included.
  - `npm run package:store` → `dist-store/` and `pagelens-store.zip`: no
    `debugger` permission, and `__STORE_BUILD__` makes the deep-scan import
    unreachable, so the bundler drops that code.

---

## 7. Storage

In `chrome.storage.local`, on the device:

- `monthlyVisits`, the setting for the yearly projection
  ([`lib/settings.ts`](../src/lib/settings.ts)). Never `storage.sync`: with
  Chrome sync on, that is copied to the user's Google account. Up to 1.2.0 it
  was in `storage.sync`; the worker moves it on install and update.
- `gwf:<hostname>`, the greencheck result, for `GWF_CACHE_TTL_MS`
  ([`lib/greenweb.ts`](../src/lib/greenweb.ts)). A failed lookup is
  "unknown" and is not cached, and neither is one from an incognito window.
  Each scan deletes the expired ones. An update of the extension deletes them
  all, because up to 1.5.0 incognito windows were cached too.
- `historyEnabled` and `history`, the saved results
  ([`lib/history.ts`](../src/lib/history.ts), #5). Written only after the user
  turns it on; turning it off deletes both. Only the worker (in Safari, the
  popup) writes them, one change at a time.
  - **Key:** origin, path and hash route (`pageKey`). The query is left out
    because it can hold personal data, so pages that differ only in the query
    share their results.
  - **Value:** what was measured (bytes, hosting, best practices), not the
    score or the CO₂. Those are worked out when shown, so a new carbon model or
    threshold never looks like a change in the page.
  - **Not saved:** incognito windows, scans that cover several views of a
    single-page app, and scans where cached files hide their size. Opening the
    popup again on the same load replaces that load's result. Quick and deep
    scans are never compared with each other.

In `chrome.storage.session`, in memory until the browser closes:

- `report:<id>`, a result opened as a PDF report
  ([`lib/report.ts`](../src/lib/report.ts)). One from an incognito window is
  removed as soon as the report has read it.

---

## 8. Limits

- **Files from other origins in the quick scan** are missing from the weight
  when the server sends no Timing-Allow-Origin header, CORS or not (#140).
  Chrome reports a failed or blocked file the same way, so the popup's count
  can include those. The deep scan measures them exactly.
- **Cached files.** A file the browser only checks with the server (a 304)
  reports a `transferSize` of 300, whatever its size. `resolveBytes` then uses
  the body size. Chrome sometimes reports that as 0 too (seen for scripts
  reused on a reload); `isUnsized` finds those, and the popup offers a reload.
- **One load, one snapshot.** Resource Timing keeps everything since the
  document loaded, so after a single-page app changes route the quick scan
  covers every view since then. The worker compares the document's URL (the
  navigation entry) with the current one (`core/route.ts`: path, or a hash
  route; not an anchor or a query) and the popup says so, with **Reload and
  measure this view**: `RELOAD_SCAN` reloads the tab past the cache, waits for the load and a
  short settle, and quick-scans. The activeTab grant survives the reload, so
  it needs no new permission. A scan that reloaded the page itself (this one,
  or the deep scan) reports no route change, even if the app redirects on the
  client while loading (#8).
- **The report is a page, not a file.** The browser's print window makes the
  PDF, so PageLens carries no PDF library. The user has to choose "Save as
  PDF" there.
