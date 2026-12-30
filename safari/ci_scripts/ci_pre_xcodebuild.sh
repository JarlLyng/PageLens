#!/bin/sh
# Gives every TestFlight build Xcode Cloud's own number. Does nothing anywhere else.
set -e

if [ -n "$CI_BUILD_NUMBER" ] && [ -n "$CI_PRIMARY_REPOSITORY_PATH" ]; then
  cd "$CI_PRIMARY_REPOSITORY_PATH/safari"
  agvtool new-version -all "$CI_BUILD_NUMBER"
fi
