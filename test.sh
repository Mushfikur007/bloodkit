#!/bin/sh
# Builds bugcut, then runs every test against that program. Arguments go to `blood test`.
# BUGCUT=/path/to/bugcut tests a program that is built already.
set -e
cd "$(dirname "$0")"
if [ -z "$BUGCUT" ]; then
    BLOOD_CPU=generic blood build bugcut.main -o bugcut
    BUGCUT="$PWD/bugcut"
fi
# The cases have to work in every plain sqlite3 on this machine.
for s in /usr/bin/sqlite3 /opt/homebrew/opt/sqlite/bin/sqlite3; do [ -x "$s" ] && shells="$shells $s"; done
# The tests call the first of them. An Android SDK on the PATH brings its own sqlite3, without full-text search.
export PATH="/usr/bin:$PATH"
# Under emulation a test takes ten times as long.
export BLOOD_TEST_TIMEOUT_MS="${BLOOD_TEST_TIMEOUT_MS:-180000}"
export BUGCUT BUGCUT_FIXTURES="$PWD/tests/fixtures" BUGCUT_SHELLS="${BUGCUT_SHELLS:-$shells}"
exec blood test "$@"
