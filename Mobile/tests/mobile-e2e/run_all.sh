#!/bin/zsh
# Runs every phone browser check once. Usage:
#   tests/mobile-e2e/run_all.sh <test-url> <dev-url> [out-dir]
#   test-url: a build WITH the debug hooks (npm run dev, or a dev-mode build), e.g. http://localhost:5174
#   dev-url:  the dev server (npm run dev), used by solo_deep.py to compare the game config
# The online checks also need the game server (npm run server) on its usual port.
HERE=${0:A:h}
TEST=${1:?test url}; DEV=${2:-$1}; OUT=${3:-$HERE/out}; mkdir -p $OUT
SUM=$OUT/summary.txt; : > $SUM
note() { echo "$1" | tee -a $SUM; }
run() {  # name script [extra args]
  local name=$1 script=$2; shift 2
  if [ $script = solo_deep.py ]; then python3 -I $HERE/run_suite.py $HERE/$script $TEST "$@" > $OUT/$name.txt 2>&1
  else python3 -I $HERE/run_suite.py $HERE/$script $TEST $OUT "$@" > $OUT/$name.txt 2>&1; fi; local rc=$?
  local tally=$(grep -E 'checks passed|problem\(s\)' $OUT/$name.txt | tail -1)
  if [ $rc = 0 ] && ! grep -q '^FAIL' $OUT/$name.txt && [ -n "$tally" ] && ! echo "$tally" | grep -qE '^[1-9][0-9]* problem'
  then note "PASS $name: $tally"; else note "FAIL $name: rc=$rc $tally"; fi
}
run wording      wording_e2e.py
run rotate_full  rotate_full.py
run rotate_repro rotate_repro2.py
run ctxloss      ctxloss2.py
run rotate_pause rotate_pause.py
run solo_deep    solo_deep.py $DEV
run shots        shots.py
run touch        touch_e2e.py
run roll_button  roll_button_e2e.py
run crabking     crabking.py
run rooms        rooms_e2e.py
run reconnect    reconnect_e2e.py
note "$(grep -c '^PASS' $SUM) pass, $(grep -c '^FAIL' $SUM) fail"
