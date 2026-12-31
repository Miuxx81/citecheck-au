#!/usr/bin/env bash
# Claude Code runs this when it is about to stop. Failing tests send it back to work
# (exit 2, with the failures on stderr). After five tries in a row it lets go, so a
# broken test cannot trap a session, and says so.
set -u
cd "$(dirname "$0")/.." || exit 0
input=$(cat 2>/dev/null || true)
session=$(printf '%s' "$input" | sed -n 's/.*"session_id"[: ]*"\([A-Za-z0-9_-]*\)".*/\1/p' | head -1)
tries="${TMPDIR:-/tmp}/citecheck-stop-${session:-none}"
output=$(node --test "tests/*.test.mjs" 2>&1)
if [ $? -eq 0 ]; then
  rm -f "$tries"
  exit 0
fi
count=$(( $(cat "$tries" 2>/dev/null || echo 0) + 1 ))
echo "$count" > "$tries"
if [ "$count" -gt 5 ]; then
  rm -f "$tries"
  echo "CiteCheck tests still fail after 5 tries. Stopping anyway: tell the user which tests fail." >&2
  exit 1
fi
# Claude Code treats exit 2 as a missing script, and lets go, when stdout is empty and
# stderr says "No such file". A failing test can say that, so stdout is never empty here.
echo "CiteCheck tests failed."
{
  echo "CiteCheck tests failed (try $count of 5). Fix the code, not the test, unless the test is wrong. Then finish."
  printf '%s\n' "$output" | grep -E "^not ok|error:|expected:|actual:|^# (pass|fail)" | head -40
} >&2
exit 2
