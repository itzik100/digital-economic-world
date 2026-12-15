#!/bin/bash
# Real background processes, temporary git checkout and local fakes for Codex and UE.
set -euo pipefail
cd "$(dirname "$0")/.."
node --check game-client-unreal/CoastAgent.cjs
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME="$tmp/Mac Home" PATH="$tmp/bin:$PATH"
mkdir -p "$HOME" "$tmp/bin" "$tmp/My Game/game-client-unreal"
cp game-client-unreal/CoastAgent.cjs "$tmp/My Game/game-client-unreal"
cd "$tmp/My Game"
cat > "$tmp/bin/caffeinate" <<'FAKE'
#!/bin/sh
test "$1" = -i && test "$2" = -w || exit 1
touch "$HOME/awake"
FAKE
cat > "$tmp/bin/codex" <<'FAKE'
#!/bin/bash
set -eu
case "$*" in
    'login status')
        if [[ -e "$HOME/key" ]]; then echo 'Logged in using an API key' >&2; exit 0; fi
        echo 'Logged in using ChatGPT' >&2; exit 0 ;;
    '-a never exec --help') echo '--sandbox --output-last-message --ignore-user-config'; exit 0 ;;
esac
test "$1 $2 $3 $4 $5 $6" = '-a never exec --ignore-user-config --sandbox workspace-write'
test -z "$(printenv OPENAI_API_KEY || true)"
while [[ "$1" != -o ]]; do shift; done
test -s "$(dirname "$2")/build.log"
test -f "$HOME/awake"
case "$3" in *Tests/run.sh*build.log) ;; *) exit 12 ;; esac
if [[ -e "$HOME/failed" ]]; then exit 14; fi
if [[ -e "$HOME/wait" ]]; then exec sleep 30; fi
echo 'Mock report received' > "$2"
FAKE
chmod +x "$tmp/bin/codex" "$tmp/bin/caffeinate"
cat > game-client-unreal/LaunchCoast.sh <<'FAKE'
set -eu
test "$1" = --build-only-58
echo "fixture: architecture check"
sleep 0.3
if test -e "$HOME/badbuild"; then exit 6; fi
FAKE
git init -q -b prototype/coast-500m
git add game-client-unreal
git -c user.name=Test -c user.email=test@example.invalid commit -qm fixture
export OPENAI_API_KEY=fixture
agent() { node game-client-unreal/CoastAgent.cjs "$@" </dev/null; }
state="$HOME/Library/Logs/GenesisCoast"
wait_done() {
    for i in {1..120}; do
        if [[ ! -d "$state/active" ]]; then agent status; return; fi
        sleep 0.1
    done
    echo 'Background process failed to exit.' >&2
    exit 1
}
touch "$HOME/key"
if agent start; then exit 1; fi
rm "$HOME/key"
touch "$HOME/badbuild"
agent start
wait_done
grep 'Build exit: 6' "$state"/run-*/agent.log
agent status | grep 'Mock report received'
rm "$HOME/badbuild"
touch "$HOME/wait"
agent start
if agent start; then exit 1; fi
for i in {1..60}; do
    if agent status | grep -q 'CODEX WORKING'; then break; fi
    sleep 0.1
done
agent status | grep 'CODEX WORKING'
agent stop
wait_done
agent status | grep 'STOPPED'
rm "$HOME/wait"
touch "$HOME/failed"
agent start
wait_done
agent status | grep 'CODEX FAILED | exit: 14'
rm "$HOME/failed"
agent start
wait_done
agent status | grep 'REPORT READY'
echo '# user edit' >> game-client-unreal/LaunchCoast.sh
if agent start; then exit 1; fi
grep 'user edit' game-client-unreal/LaunchCoast.sh
echo 'COAST AGENT TESTS OK'
