#!/usr/bin/env bash
# Drive the Android emulator the way a session drives the iOS Simulator (docs/ANDROID_EMULATOR.md).
# Every act is one adb call a person could type. Nothing here downloads or installs: the tools and the
# system image are put in place once, on the owner's own yes, as the doc says.
#
#   scripts/android-emulator.sh make-avd            make the device (once)
#   scripts/android-emulator.sh boot | stop | info
#   scripts/android-emulator.sh open <address>      open a page in Chrome
#   scripts/android-emulator.sh shot <file.png>     a screenshot, and a half-size copy to read
#   scripts/android-emulator.sh front               which app is in front (check before every tap)
#   scripts/android-emulator.sh tap <x> <y> | text '<words>' | key <NAME> | swipe <x1> <y1> <x2> <y2>
#   scripts/android-emulator.sh rotate portrait|landscape | dark on|off | net slow|full
#   scripts/android-emulator.sh bars buttons|swipes  the bottom bar, and the punch-hole cut-out
#   scripts/android-emulator.sh cdp <tabs|eval|text|console> ...   the page itself (scripts/android-cdp.py)
#   scripts/android-emulator.sh signin [/path]      one dev sign-in link, handed over and never printed
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AVD="${ANDROID_AVD:-ZZ_walk_S23_Plus}"
IMAGE="${ANDROID_IMAGE:-system-images;android-37.0;google_apis_playstore;arm64-v8a}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
if [ -z "${JAVA_HOME:-}" ]; then
  for j in "$HOME"/Library/Android/jdk/*/Contents/Home; do [ -x "$j/bin/java" ] && export JAVA_HOME="$j"; done
fi
PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:${JAVA_HOME:+$JAVA_HOME/bin:}$PATH"

die() { echo "android-emulator: $*" >&2; exit 1; }
[ -x "$ANDROID_HOME/platform-tools/adb" ] || die "no adb under $ANDROID_HOME. See docs/ANDROID_EMULATOR.md, What to install."
booted() { [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; }
need_boot() { booted || die "the emulator is not up. Run: scripts/android-emulator.sh boot"; }

cmd="${1:-}"; [ $# -gt 0 ] && shift
case "$cmd" in
  make-avd)
    cfg="$HOME/.android/avd/$AVD.avd/config.ini"
    [ -f "$cfg" ] && die "the device $AVD exists already ($cfg)"
    echo no | avdmanager create avd -n "$AVD" -k "$IMAGE" -d pixel_7 >/dev/null
    # The Galaxy S23+ screen: 1080 by 2340 at density 450, which is 384 by 832 to a page.
    set_key() { sed -i '' -E "s|^$1=.*|$1=$2|" "$cfg"; }
    set_key hw.lcd.width 1080; set_key hw.lcd.height 2340; set_key hw.lcd.density 450
    set_key hw.ramSize 4096; set_key hw.gpu.enabled yes; set_key hw.keyboard yes
    set_key PlayStore.enabled yes; set_key showDeviceFrame no; set_key hw.camera.front emulated
    echo "avd.ini.displayname=${AVD//_/ }" >> "$cfg"
    echo "made $AVD. Next: boot, then bars buttons" ;;
  boot)
    booted && { echo "already up"; exit 0; }
    load="$(sysctl -n vm.loadavg 2>/dev/null | awk '{print $2}')"
    if [ -z "${ANDROID_BOOT_ANYWAY:-}" ] && awk -v l="${load:-0}" 'BEGIN{exit !(l>20)}'; then
      die "this Mac's 1-minute load is $load. A boot is a heavy job: wait until it is under 20 (or set ANDROID_BOOT_ANYWAY=1)."
    fi
    log="${TMPDIR:-/tmp}/android-emulator-$AVD.log"
    nohup emulator -avd "$AVD" -no-metrics -no-boot-anim -no-snapshot-load >"$log" 2>&1 &
    disown || true
    adb wait-for-device
    for _ in $(seq 1 120); do booted && break; adb shell 'sleep 2' >/dev/null 2>&1 || true; done
    booted || die "no boot after four minutes. Read $log"
    adb forward tcp:9222 localabstract:chrome_devtools_remote >/dev/null
    echo "up: $(adb devices | sed -n 2p | cut -f1), log $log" ;;
  stop)
    adb emu kill >/dev/null 2>&1 || true
    # The emulator saves its state as it leaves. Wait for it to be gone, so a boot right after starts a new one.
    for _ in $(seq 1 30); do adb get-state >/dev/null 2>&1 || break; adb shell 'sleep 2' >/dev/null 2>&1 || break; done
    if adb get-state >/dev/null 2>&1; then die "the emulator is still up after a minute"; fi
    echo "stopped" ;;
  info)
    need_boot
    echo "Android $(adb shell getprop ro.build.version.release | tr -d '\r'), API $(adb shell getprop ro.build.version.sdk_full | tr -d '\r')"
    adb shell wm size; adb shell wm density
    adb shell dumpsys package com.android.chrome | grep -m1 versionName | sed 's/^ */Chrome /' ;;
  open) need_boot; [ $# -eq 1 ] || die "open <address>"; adb shell "am start -a android.intent.action.VIEW -d '$1'" >/dev/null ;;
  shot)
    need_boot; out="${1:-}"; [ -n "$out" ] || die "shot <file.png>"
    adb exec-out screencap -p > "$out"
    if command -v sips >/dev/null; then
      small="${out%.png}-small.png"; sips -Z 1170 "$out" --out "$small" >/dev/null
      echo "$out, and $small to read: a point in the small picture times 2 is the tap point"
    else echo "$out"; fi ;;
  front) need_boot; adb shell dumpsys activity activities | grep -m1 topResumedActivity | sed -E 's/.* u0 ([^ ]+) .*/\1/' ;;
  tap) need_boot; [ $# -eq 2 ] || die "tap <x> <y>"; adb shell input tap "$1" "$2" ;;
  swipe) need_boot; [ $# -eq 4 ] || die "swipe <x1> <y1> <x2> <y2>"; adb shell input swipe "$1" "$2" "$3" "$4" 300 ;;
  text) need_boot; [ $# -eq 1 ] || die "text '<words>'"; adb shell input text "'${1// /%s}'" ;;
  key) need_boot; [ $# -ge 1 ] || die "key <NAME> (BACK, HOME, DEL, ENTER, MOVE_END ...)"; for k in "$@"; do adb shell input keyevent "KEYCODE_${k#KEYCODE_}"; done ;;
  rotate)
    need_boot; adb shell settings put system accelerometer_rotation 0
    case "${1:-}" in landscape) adb shell settings put system user_rotation 1 ;; portrait) adb shell settings put system user_rotation 0 ;; *) die "rotate portrait|landscape" ;; esac ;;
  dark) need_boot; case "${1:-}" in on) adb shell cmd uimode night yes ;; off) adb shell cmd uimode night no ;; *) die "dark on|off" ;; esac ;;
  net)
    need_boot
    case "${1:-}" in
      slow) adb emu network speed lte >/dev/null; adb emu network delay umts >/dev/null ;;
      full) adb emu network speed full >/dev/null; adb emu network delay none >/dev/null ;;
      *) die "net slow|full" ;;
    esac
    adb emu network status | sed -n 2,4p ;;
  bars)
    need_boot
    adb shell cmd overlay enable com.android.internal.display.cutout.emulation.hole
    case "${1:-}" in
      buttons) adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton ;;
      swipes) adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural ;;
      *) die "bars buttons|swipes" ;;
    esac
    echo "set. The system bars restart and the app in front may go to the back: run front before the next tap." ;;
  cdp)
    need_boot; adb forward tcp:9222 localabstract:chrome_devtools_remote >/dev/null
    exec python3 -I "$HERE/android-cdp.py" "$@" ;;
  signin)
    # One single-use link for a real account on prod. It is minted only on the owner's own typed yes in the
    # session that acts (AGENTS.md, Logging in as an agent). It lives in one variable and is never printed.
    need_boot; path="${1:-/settings}"
    LINK="$(node "$HERE/dev-pane-login.mjs" "$path" 2>/dev/null || true)"
    case "$LINK" in https://*) ;; *) unset LINK; die "no link came back from dev-pane-login" ;; esac
    rc=0; adb shell "am start -a android.intent.action.VIEW -d '$LINK'" >/dev/null 2>&1 || rc=$?
    unset LINK
    [ "$rc" -eq 0 ] || die "the emulator did not take the link (adb answered $rc). It is single-use and runs out by itself."
    echo "handed to the emulator, landing on $path. Never printed." ;;
  *) sed -n '2,16p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; [ -z "$cmd" ] || exit 1 ;;
esac
