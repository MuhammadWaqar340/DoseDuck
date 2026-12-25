#!/usr/bin/env bash
# Runs on the emulator (Play demo workflow). The app is a demo build whose Supabase client
# is replaced by demo/fake-supabase.ts, so it opens straight into one fictional person's
# medicines. This script fixes the clock and status bar, then captures raw screenshots.
set -u
APP=com.doseduck.app
ROOT=$(pwd)
mkdir -p out/raw out/debug shots
LOG=out/debug/run.log
: > "$LOG"

adb root >/dev/null 2>&1 || true
sleep 3
adb wait-for-device
adb shell settings put global hide_error_dialogs 1 || true
adb shell settings put global auto_time 0 || true
adb shell settings put global auto_time_zone 0 || true
adb shell setprop persist.sys.timezone UTC || true
adb shell settings put system screen_off_timeout 1800000 || true
adb shell svc power stayon true || true
adb shell settings put system time_12_24 12 || true

demo_bar() {
  adb shell settings put global sysui_demo_allowed 1
  adb shell am broadcast -a com.android.systemui.demo -e command enter >/dev/null
  adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm "$1" >/dev/null
  adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false >/dev/null
  adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4 -e fully true >/dev/null
  adb shell am broadcast -a com.android.systemui.demo -e command network -e mobile show -e datatype none -e level 4 -e fully true >/dev/null
  adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false >/dev/null
}

set_date() {
  adb shell "date $1" >/dev/null 2>&1 || adb shell "su 0 date $1" >/dev/null 2>&1 || true
  adb shell am broadcast -a android.intent.action.TIME_SET >/dev/null 2>&1 || true
  echo "clock: $(adb shell date)" | tee -a "$LOG"
}

FAILS=0
run_flow() {
  local f=$1 name
  shift
  name=$(basename "$f" .yaml)
  echo "::group::$name $*"
  if (cd shots && maestro test --no-ansi "$@" "$ROOT/$f"); then
    echo "PASS $name $*" | tee -a "$LOG"
  else
    echo "FAIL $name $*" | tee -a "$LOG"
    FAILS=$((FAILS+1))
    adb exec-out screencap -p > "out/debug/fail-$name-$FAILS.png" 2>/dev/null || true
    maestro hierarchy > "out/debug/fail-$name-$FAILS-hierarchy.json" 2>/dev/null || true
  fi
  echo "::endgroup::"
}

sleep 20
adb shell cmd uimode night no || true
# Wednesday 23 December 2026, 13:04 (UTC on the emulator): two morning doses taken,
# the 1 PM dose due now, the evening ones still to come.
set_date 122313042026.00
demo_bar 0104
adb install -r demo.apk
adb shell pm grant $APP android.permission.POST_NOTIFICATIONS || true
adb shell appops set $APP SCHEDULE_EXACT_ALARM allow || true
adb shell appops set $APP USE_FULL_SCREEN_INTENT allow || true
adb shell dumpsys deviceidle whitelist +$APP || true

adb logcat -c
adb logcat -v time ReactNativeJS:V AndroidRuntime:E '*:S' > out/debug/logcat-app.txt &
LOGPID=$!

# First launch once and give the JS bundle time to settle.
adb shell monkey -p $APP -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
sleep 25
adb exec-out screencap -p > out/debug/first-launch.png || true

LINK="doseduck://reminder?medicineId=00000000-0000-4000-9000-000000000006&scheduleId=00000000-0000-4000-9000-000000000007&scheduledFor=2026-12-23T13:00:00.000Z"

set_date 122313042026.00
demo_bar 0104
run_flow demo/flows/10-light.yaml
set_date 122313052026.00
run_flow demo/flows/20-reminder.yaml -e REMINDER_LINK="$LINK" -e P=L

adb shell cmd uimode night yes || true
sleep 3
set_date 122313042026.00
demo_bar 0104
run_flow demo/flows/30-dark.yaml
set_date 122313052026.00
run_flow demo/flows/20-reminder.yaml -e REMINDER_LINK="$LINK" -e P=D
adb shell cmd uimode night no || true

adb logcat -d > out/debug/logcat.txt || true
kill $LOGPID 2>/dev/null || true
find shots "$HOME/.maestro/tests" -name '*.png' -exec cp -f {} out/raw/ \; 2>/dev/null || true
(cd "$HOME/.maestro/tests" 2>/dev/null && zip -qr "$ROOT/out/debug/maestro-debug.zip" .) || true
ls -la out out/raw out/debug
exit 0
