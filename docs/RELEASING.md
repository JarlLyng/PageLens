# Releasing PageLens

How a new version reaches the Chrome Web Store. The **store build** (no
`debugger` permission, no deep scan) is what gets uploaded, to keep review
fast.

## Build the upload package

```bash
npm run package:store
```

This produces `pagelens-store.zip` from `dist-store/` (a `debugger`-free build).
The release workflow below uploads it; by hand, it goes in the Developer
Dashboard.

> The full build (`npm run build` → `dist/`) keeps the deep-scan feature for
> local/unpacked use. Do **not** upload that one — its `debugger` permission
> triggers stricter, slower review.

## Smoke-test the exact build you upload

```bash
npm run build:store   # → dist-store/
```

`chrome://extensions` → Developer mode → **Load unpacked** → select
`dist-store/`, then open the popup on a content-rich page and confirm you get a
score, a weight breakdown and recommendations.

CI builds the extension but never loads it, so a change to the build chain
(Vite, crxjs, a Manifest V3 field) can pass every check and still ship
something Chrome refuses to run.

## The Safari app (not in the App Store yet)

[`safari/`](../safari) wraps the store build (no `debugger`, no deep scan) in an
app for Mac, iPhone and iPad, because the App Store only takes extensions inside
an app (#24). `safari/project.yml` is the source; the Xcode project, the
Info.plist files and the entitlements are generated and git-ignored.

```bash
npm run package:safari            # → dist-safari/ and pagelens-safari.zip
cd safari && xcodegen generate    # → PageLens.xcodeproj
open PageLens.xcodeproj           # choose a simulator or My Mac, then Run
```

- **Version:** `MARKETING_VERSION` in `safari/project.yml` follows
  `package.json`. A test and the build itself fail when they differ.
- **After a change in `src/`,** run `npm run package:safari` before Xcode builds:
  Xcode copies `dist-safari/`, it doesn't make it.
- **Pictures for the App Store:** [`appstore/`](../appstore).
- **Xcode Cloud** makes everything itself with `safari/ci_scripts/`.
- **Try it on iPhone:** open a page in Safari, tap the button at the left of the
  address, **Manage Extensions**, turn on PageLens, then choose it in the same
  menu. Check a scan, **Reload and measure**, and **PDF report**. Then close
  Safari completely, open it again and check a scan once more.
- **Try it on iPad** the same way. In a wide window the extensions are in the
  puzzle piece at the right of the address, in a narrow one at the left.
- **Try it on a Mac** without signing: **Safari → Settings → Advanced** → **Show
  features for web developers**, then **Developer → Add Temporary Extension…** →
  `dist-safari/`. Safari removes it when it quits or after 24 hours.

## Automated publishing (GitHub Actions)

Updates publish automatically via
[`.github/workflows/publish-extension.yml`](../.github/workflows/publish-extension.yml)
using Chrome Web Store API V2 (`scripts/cws.mjs`).

**Authentication is keyless.** GitHub's own OIDC token is exchanged, through
Workload Identity Federation, for a short-lived Google access token for the
service account `cws-publisher@iamjarl.iam.gserviceaccount.com`, which the
Developer Dashboard lists as this publisher's. There is no client secret and no
refresh token, so nothing expires after 7 days and nothing needs rotating. The
same service account publishes JarlLyng/BotLens; Google accepts the token only
from those two repos.

**Setup** is three repository _variables_ — none of them is a credential:

```bash
gh variable set CWS_WIF_PROVIDER     # projects/…/workloadIdentityPools/github/providers/jarllyng
gh variable set CWS_SERVICE_ACCOUNT  # cws-publisher@iamjarl.iam.gserviceaccount.com
gh variable set CWS_PUBLISHER_ID     # same publisher as BotLens
```

The extension ID is public (it is in the store URL) and hardcoded in the
workflow.

**To ship an update:**

```bash
# bump the version in package.json (the manifest reads it), then:
git commit -am "Release vX.Y.Z"
git tag vX.Y.Z
git push --tags
```

The workflow type-checks, tests, builds the debugger-free store zip, and
uploads + submits it for review. The version tag must match `package.json`
(the workflow fails otherwise).

**When the store page or the privacy answers change too**, everything has to go
through one review, or the store can show old answers beside a new version. The
API has no fields for them:

1. Run the workflow by hand on the release branch with `mode: draft`. It uploads
   the package without submitting it.
2. In the Developer Dashboard, change the fields and press **Submit for review**.
3. Run `mode: check`, and see the new version as `PENDING_REVIEW`.
4. When the version is live, merge and push the tag. The workflow sees that the
   store already has the version, and uploads nothing.

**Checking authentication without releasing:** run the workflow manually from
the Actions tab (**workflow_dispatch**). Its `mode` input defaults to `check`,
which only asks the API for the item's status and changes nothing. `draft`
uploads without submitting; `publish` uploads and submits for review.

A `draft` run with `package.json` still on the version that is already live will
be refused — the store only takes a higher version. That refusal comes _after_
Google has accepted the authentication, so it is not a credentials problem.

> **Smoke-test before you push the tag** (below). This path uploads _and
> submits_ with no human in the loop, and nothing in it ever loads the
> extension.

## The store page's icon and pictures

The icon on the store page does **not** come from the zip. A new version changes
the icon in Chrome (toolbar, `chrome://extensions`) and nothing on the store
page. With 1.3.1 the store page kept the old icon until a new one was uploaded
by hand.

In the Developer Dashboard, under **Store listing → Graphic assets**:

- **Store icon:** `public/icons/icon128.png`
- **Screenshots:** `store-assets/screenshot-*-1280x800.png`
- **Promo tiles:** `store-assets/promo-small-440x280.png` and
  `store-assets/promo-marquee-1400x560.png`

Then **Submit for review**. The change goes through review like a version does,
and it needs no new version number. The publish workflow's `check` shows
`PENDING_REVIEW` while it waits, but not which pictures are in it, so look at
the store page afterwards.

## Notes

- Review time varies; the minimal permission set (no `debugger`) should keep it
  on the faster path.
- If you later want the deep-scan feature in the store, expect a longer review
  and a required justification for `debugger` — see issue #3.
