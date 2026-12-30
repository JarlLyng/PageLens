#!/bin/sh
# Xcode Cloud runs this after it clones the repo. The web build and the Xcode project are both
# generated and git-ignored, so they are made here. See docs/RELEASING.md.
set -e

export HOMEBREW_NO_AUTO_UPDATE=1
brew install node@24 xcodegen
PATH="$(brew --prefix node@24)/bin:$PATH"
export PATH

cd "$CI_PRIMARY_REPOSITORY_PATH"
npm ci
npm run package:safari

cd safari
xcodegen generate

# Xcode Cloud never resolves Swift packages itself. After a change to `packages` in project.yml:
#   xcodebuild -resolvePackageDependencies -project PageLens.xcodeproj -scheme PageLens
#   cp PageLens.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved ci_scripts/
SWIFTPM_DIR="PageLens.xcodeproj/project.xcworkspace/xcshareddata/swiftpm"
mkdir -p "$SWIFTPM_DIR"
cp ci_scripts/Package.resolved "$SWIFTPM_DIR/Package.resolved"
