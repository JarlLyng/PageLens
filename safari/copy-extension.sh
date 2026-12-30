#!/bin/sh
# Copies the web build into the Safari extension (a build phase in project.yml).
set -e

FROM="$SRCROOT/../dist-safari"
TO="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH"

if [ ! -f "$FROM/manifest.json" ]; then
  echo "error: dist-safari/ is missing. Run 'npm run build:safari' in the repo's root first."
  exit 1
fi

VERSION=$(plutil -extract version raw -o - "$FROM/manifest.json")
if [ "$VERSION" != "$MARKETING_VERSION" ]; then
  echo "error: dist-safari/ is version $VERSION, but the app is $MARKETING_VERSION. Build it again, and check safari/project.yml."
  exit 1
fi

mkdir -p "$TO"
# Files from an earlier build have other names, so the old folders go first.
for ITEM in "$FROM"/*; do
  NAME=$(basename "$ITEM")
  rm -rf "${TO:?}/$NAME"
  cp -R "$ITEM" "$TO/$NAME"
done
