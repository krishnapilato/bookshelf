#!/usr/bin/env bash
# Records the Baseline Profile and measures the app on the connected device, then writes docs/prestazioni.md.
# Usage: scripts/benchmark.sh [profile|measure|report]   (default: all three)
# A real phone, charged and cool, gives numbers that count; an emulator only compares one run with another.
set -eu
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
ARG=-Pandroid.testInstrumentationRunnerArguments
PKG=it.biblioteca.bookshelf.benchmark
OUT=benchmark/build/outputs/connected_android_test_additional_output
STEP="${1:-all}"

if [ "$STEP" = all ] || [ "$STEP" = profile ]; then
  ./gradlew :benchmark:connectedMockProfileAndroidTest "$ARG.class=$PKG.ProfileGenerator" \
    "$ARG.androidx.benchmark.suppressErrors=EMULATOR" --console=plain
  node scripts/baseline-profile.mjs "$OUT/mockProfile"
fi

if [ "$STEP" = all ] || [ "$STEP" = measure ]; then
  STARTED=$(mktemp)
  ./gradlew :benchmark:connectedMockPreviewAndroidTest "$ARG.class=$PKG.LibraryBenchmark" \
    "$ARG.androidx.benchmark.suppressErrors=EMULATOR" --console=plain
  # Gradle calls it a success even when the phone refuses the install: only fresh results count.
  if [ -z "$(find "$OUT/mockPreview" -name "*benchmarkData.json" -newer "$STARTED" 2>/dev/null)" ]; then
    echo "Nessuna misura eseguita: il telefono ha rifiutato l'installazione o i test non sono partiti" >&2
    exit 1
  fi
  # Leaves the device as it was.
  ADB="${ANDROID_HOME:-$LOCALAPPDATA/Android/Sdk}/platform-tools/adb"
  "$ADB" shell settings put global animator_duration_scale 1
  "$ADB" shell setprop log.tag.Bookshelf100k INFO
fi

if [ "$STEP" = all ] || [ "$STEP" = report ]; then
  node scripts/benchmark-report.mjs "$OUT/mockPreview"
fi
