#!/usr/bin/env bash
# Takes the README screenshots from a running emulator with the mock app installed.
# Usage: scripts/screenshots.sh [output folder]   (default: docs/screenshots)
# Tap coordinates are for a Pixel 9 Pro XL emulator (1344x2992); adjust them for other devices.
set -u
export MSYS_NO_PATHCONV=1
ADB="${ANDROID_HOME:-$LOCALAPPDATA/Android/Sdk}/platform-tools/adb"
OUT="${1:-docs/screenshots}"
PKG=it.biblioteca.bookshelf.mock
mkdir -p "$OUT"

shot() { "$ADB" exec-out screencap -p > "$OUT/$1.png"; }
tap() { "$ADB" shell input tap "$1" "$2"; }
type_text() { "$ADB" shell input text "$1"; }
back() { "$ADB" shell input keyevent 4; }
# Taps the first element whose text (or content description) matches, using the accessibility tree.
tap_attr() {
  "$ADB" shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  local n
  n=($("$ADB" exec-out cat /sdcard/ui.xml \
    | grep -oE "$1=\"$2\"[^>]*bounds=\"[^\"]+\"" \
    | grep -oE 'bounds="[^"]+"' | head -1 | grep -oE '[0-9]+'))
  if [ ${#n[@]} -lt 4 ]; then echo "not found: $2" >&2; return 1; fi
  tap $(( (n[0] + n[2]) / 2 )) $(( (n[1] + n[3]) / 2 ))
}
tap_text() { tap_attr text "$1"; }
tap_desc() { tap_attr content-desc "$1"; }
demo() { "$ADB" shell am broadcast -a com.android.systemui.demo -e command "$@" >/dev/null; }

# A clean status bar: fixed time, full battery and signal, no notifications.
"$ADB" shell settings put global sysui_demo_allowed 1
demo enter
demo clock -e hhmm 0930
demo battery -e level 100 -e plugged false
demo network -e wifi show -e level 4 -e fully true
demo network -e mobile hide
demo notifications -e visible false
"$ADB" shell pm grant $PKG android.permission.CAMERA

"$ADB" shell am force-stop $PKG; sleep 1
"$ADB" shell am start -W -n $PKG/it.biblioteca.bookshelf.MainActivity >/dev/null; sleep 3
shot 01-lista

# The A–Z bar appears under a finger resting on the right edge.
"$ADB" shell input swipe 1325 1150 1325 1700 3000 &
sleep 2.2; shot 02-lettere; wait; sleep 1.5

tap_text "Genere"; sleep 1.5
tap 600 864; sleep 2.5; shot 03-sezioni
tap_text "Tutti"; sleep 1.5

tap 600 290; sleep 1; type_text "calvino"; sleep 2; back; sleep 1.5; shot 04-ricerca
tap_desc "Cancella la ricerca"; sleep 1

tap 600 290; sleep 1; type_text "gattopardo"; sleep 2; back; sleep 1.5
tap_text "Il Gattopardo"; sleep 2; shot 05-scheda
back; sleep 1.5
tap_desc "Cancella la ricerca"; sleep 1.5

# With the camera open the accessibility tree is not available: fixed coordinates from here on.
tap 671 2738; sleep 2.5; shot 06-scansione
tap 1050 290; sleep 2; shot 07-conferma
tap 671 2556; sleep 1.2; shot 08-salvataggio
sleep 3; shot 09-registrato

tap 671 2556; sleep 1.5
tap 671 2772; sleep 2.5; shot 10-frontespizio
tap 1050 290; sleep 3; shot 11-scegli

demo exit
echo "Screenshots in $OUT"
