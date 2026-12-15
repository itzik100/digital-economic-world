#!/bin/bash
# Default to the original engine. A 5.8 run always uses an isolated staging directory.
set -euo pipefail
stop() { printf 'COAST STOP: %s\n' "$1" >&2; exit 1; }
mode=${1:---check}
version=5.4
case "$mode" in
  --check|--build-only|--play) ;;
  --check-58|--build-only-58|--play-58) version=5.8; mode=${mode%-58} ;;
  *) echo "Usage: bash LaunchCoast.sh [--check|--build-only|--play] (append -58 for UE 5.8)" >&2; exit 2 ;;
esac
[[ "$(uname -s)" == Darwin ]] || stop 'Needs macOS.'
here=$(cd "$(dirname "$0")" && pwd -P)
project="$here/MyProject.uproject"
ue54="${UE54_ROOT:-/Users/Shared/Epic Games/UE_5.4}"
ue="$ue54"
ubtlog="$HOME/Library/Application Support/Epic/UnrealBuildTool/Log.txt"
show_sdk_log() {
    if [[ -f "$1" ]]; then
        grep -Ei 'Mac (Installed SDK|using SDK)|MinVersion_Sdk|MaxVersion_Sdk|Current_Sdk|Mac.*(invalid SDK|valid SDK|buildable:)|Xcode.*(range|invalid|version|unsupported)|missing.*SDK' "$1" | tail -8 || true
    fi
}
sdk_limits() {
    local cfg
    for cfg in "$1/Engine/Config/Apple/Apple_SDK.json" "$1/Engine/Config/Mac/Mac_SDK.json"; do
        if [[ -r "$cfg" ]]; then
            echo "UE $2 ${cfg##*/} (declared limits)"
            grep -Ei '"(MinVersion|MaxVersion|MainVersion)"[[:space:]]*:' "$cfg" | head -6 | cut -c1-150 || true
        fi
    done
}
if [[ "$version" == 5.8 ]]; then
    # Read the previous UBT diagnostic before the next build rotates Log.txt.
    echo '--- Previous UBT SDK information (if available) ---'
    show_sdk_log "$ubtlog"
    sdk_limits "$ue54" 5.4
    ue="${UE58_ROOT:-/Users/Shared/Epic Games/UE_5.8}"
fi
sdk_limits "$ue" "$version"
editor="$ue/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
build="$ue/Engine/Build/BatchFiles/Mac/Build.sh"
if [[ ! -f "$build" && -f "$ue/Engine/Build/BatchFiles/Build.sh" ]]; then
    build="$ue/Engine/Build/BatchFiles/Build.sh"
fi
[[ -f "$project" && -f "$here/Source/MyProjectEditor.Target.cs" ]] || stop 'Missing C++ project files.'
[[ -x "$editor" ]] || stop "Missing editor at $editor"
[[ -f "$build" ]] || stop "Missing build script at $build"
arch=$(uname -m)
architectures=$(xcrun lipo -archs "$editor") || stop 'Cannot inspect UnrealEditor.'
echo "Mac: $arch | UE $version editor: $architectures"
[[ " $architectures " == *" $arch "* ]] || stop "UE $version editor lacks the $arch slice."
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
work="$here"
if [[ "$version" == 5.8 ]]; then
    # Exclude old Binaries, Intermediate, Saved and generated project files.
    # Work outside the 5.4 project. No asset is linked back to it.
    mkdir -p "$HOME/Library/Caches"
    work=$(mktemp -d "$HOME/Library/Caches/GenesisCoast58.XXXXXXXX")
    echo "Isolated 5.8 project: $work"
    sed -E 's/("EngineAssociation"[[:space:]]*:[[:space:]]*)"5\.4"/\1"5.8"/' "$project" > "$work/MyProject.uproject"
    project="$work/MyProject.uproject"
    grep -Eq '"EngineAssociation"[[:space:]]*:[[:space:]]*"5\.8"' "$project" || stop 'Cannot prepare the UE 5.8 descriptor.'
    cp -R "$here/Source" "$work/"
    for target in MyProject.Target.cs MyProjectEditor.Target.cs; do
        sed 's/BuildSettingsVersion\.V5;/BuildSettingsVersion.Latest;/' "$here/Source/$target" > "$work/Source/$target"
    done
    cp -R "$here/Config" "$work/"
    # Use conventional shadow maps and screen-space lighting on Intel for this trial.
    if [[ "$arch" == x86_64 && -f "$here/Config/DefaultEngine.ini" ]]; then
        sed -e 's/^r\.Shadow\.Virtual\.Enable=.*/r.Shadow.Virtual.Enable=0/' \
            -e 's/^r\.DynamicGlobalIlluminationMethod=.*/r.DynamicGlobalIlluminationMethod=2/' \
            -e 's/^r\.ReflectionMethod=.*/r.ReflectionMethod=2/' \
            "$here/Config/DefaultEngine.ini" > "$work/Config/DefaultEngine.ini"
    fi
    mkdir -p "$work/Content"
fi
mkdir -p "$work/Saved/Logs"
log=$(mktemp "$work/Saved/Logs/CoastBuild.XXXXXXXX")
echo "Building MyProjectEditor for Mac (UE $version). Log: $log"
if ! /bin/bash "$build" MyProjectEditor Mac Development "-Project=$project" -WaitMutex -NoHotReloadFromIDE -MaxParallelActions=2 2>&1 | tee "$log"; then
    echo '--- Build diagnostics ---' >&2
    show_sdk_log "$ubtlog" >&2
    grep -Ei 'error|invalid|unsupported|not supported|not a valid|exception|failed|not found|incompatible' "$log" | head -12 >&2 || true
    stop "UE $version build failed. No editor launched."
fi
echo "COAST BUILD OK (UE $version)"
if [[ "$mode" == --play ]]; then
    if [[ "$version" == 5.8 ]]; then
        echo 'Copying local content for 5.8...'
        cp -R "$here/Content/." "$work/Content/" || stop 'Could not copy game content.'
    fi
    echo "COAST START (UE $version)"
    "$editor" "$project" '/Engine/Maps/Entry?game=/Script/MyProject.CoastMode' -game -windowed -ResX=1280 -ResY=720 -log || stop "Editor exited with an error. See $work/Saved/Logs"
fi
