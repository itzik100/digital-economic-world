#!/bin/bash
# Run inside a separate checkout, with the installed UE 5.4 editor.
# No installs, sudo, global Xcode changes, or project upgrades.
set -euo pipefail
mode=${1:---check}
case "$mode" in
  --check|--build-only|--play) ;;
  *) echo "Usage: bash LaunchCoast.sh [--check|--build-only|--play]" >&2; exit 2 ;;
esac
stop() { printf 'COAST STOP: %s\n' "$1" >&2; exit 1; }
[[ "$(uname -s)" == Darwin ]] || stop 'Needs macOS.'
here=$(cd "$(dirname "$0")" && pwd -P)
project="$here/MyProject.uproject"
ue="${UE54_ROOT:-/Users/Shared/Epic Games/UE_5.4}"
editor="$ue/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
build="$ue/Engine/Build/BatchFiles/Mac/Build.sh"
[[ -f "$project" && -f "$here/Source/MyProjectEditor.Target.cs" ]] || stop 'Missing C++ project files.'
[[ -x "$editor" ]] || stop "Missing editor at $editor"
[[ -f "$build" ]] || stop "Missing build script at $build"
arch=$(uname -m)
architectures=$(xcrun lipo -archs "$editor") || stop 'Cannot inspect UnrealEditor.'
echo "Mac: $arch | UE 5.4 editor: $architectures"
[[ " $architectures " == *" $arch "* ]] || stop 'Editor architecture mismatch.'
xcodebuild -version || stop 'Check Xcode selection and setup.'
sdk=$(xcrun --sdk macosx --show-sdk-version) || stop 'macOS SDK unavailable.'
echo "macOS SDK: $sdk"
temp=$(mktemp -d "${TMPDIR:-/tmp}/genesis.XXXXXXXX")
trap 'rm -f "$temp/probe.metal" "$temp/probe.air" "$temp/drive"; rmdir "$temp" || true' EXIT
cat > "$temp/probe.metal" <<'METAL'
#include <metal_stdlib>
using namespace metal;
kernel void genesis_probe(device uint *v [[buffer(0)]], uint i [[thread_position_in_grid]]) { v[i]=i; }
METAL
xcrun --sdk macosx metal -c "$temp/probe.metal" -o "$temp/probe.air" || stop 'Metal shader compiler failed.'
[[ -s "$temp/probe.air" ]] || stop 'Metal compiler returned no shader.'
echo 'Metal compile OK'
xcrun --sdk macosx clang++ -std=c++17 "$here/../Tests/drive.cpp" -o "$temp/drive" || stop 'C++ compiler failed.'
"$temp/drive" || stop 'Driving tests failed.'
echo 'COAST CHECK OK'
if [[ "$mode" == --check ]]; then exit 0; fi
if [[ "$mode" == --play ]]; then
    [[ -s "$here/Content/ThirdPerson/Blueprints/BP_ThirdPersonCharacter.uasset" ]] || stop 'Missing character asset. Use a full checkout.'
fi
mkdir -p "$here/Saved/Logs"
log=$(mktemp "$here/Saved/Logs/CoastBuild.XXXXXXXX")
echo "Building MyProjectEditor for Mac. Log: $log"
if ! /bin/bash "$build" MyProjectEditor Mac Development "-Project=$project" -WaitMutex -NoHotReloadFromIDE -MaxParallelActions=2 2>&1 | tee "$log"; then
    echo '--- Build diagnostics ---' >&2
    grep -Ei 'error|invalid|unsupported|not supported|not a valid|exception|failed' "$log" | head -12 >&2 || true
    stop 'UE 5.4 build failed. No editor launched.'
fi
echo 'COAST BUILD OK'
if [[ "$mode" == --play ]]; then
    "$editor" "$project" '/Engine/Maps/Entry?game=/Script/MyProject.CoastMode' -game -windowed -ResX=1280 -ResY=720 -log
fi
