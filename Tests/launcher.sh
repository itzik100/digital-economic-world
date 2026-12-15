#!/bin/bash
# Contract test for the launcher, without pretending a hosted runner has Unreal.
set -eu
cd "$(dirname "$0")/.."
bash -n game-client-unreal/LaunchCoast.sh
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME="$tmp/Mac Home" UE58_ROOT="$tmp/Epic Games/UE_5.8"
export TMPDIR="$tmp" UE54_ROOT="$tmp/Epic Games/UE_5.4" PATH="$tmp:$PATH"
project="$tmp/My Checkout/game-client-unreal"
editor="$UE54_ROOT/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS"
build="$UE54_ROOT/Engine/Build/BatchFiles/Mac"
mkdir -p "$editor" "$build" "$project/Source" "$project/Content/ThirdPerson/Blueprints"
cp game-client-unreal/LaunchCoast.sh "$project/"
touch "$project/MyProject.uproject" "$project/Source/MyProjectEditor.Target.cs"
echo asset > "$project/Content/ThirdPerson/Blueprints/BP_ThirdPersonCharacter.uasset"
printf '#!/bin/bash\ncase "$1" in -s) echo Darwin;; -m) echo x86_64;; esac\n' > "$tmp/uname"
printf '#!/bin/bash\necho Xcode fixture\n' > "$tmp/xcodebuild"
cat > "$tmp/xcrun" <<'MOCK'
#!/bin/bash
case "$*" in
  lipo*) echo "${MOCK_ARCH:-arm64 x86_64}" ;;
  *--show-sdk-version) echo fixture ;;
  *" metal "*) [[ -z "${FAIL_METAL:-}" ]] || exit 1; echo shader > "${!#}" ;;
  *" clang++ "*) printf '#!/bin/bash\nexit 0\n' > "${!#}"; chmod +x "${!#}" ;;
  *) exit 2 ;;
esac
MOCK
cat > "$build/Build.sh" <<'MOCK'
set -e
test "$1 $2 $3" = "MyProjectEditor Mac Development"
test -f "${4#-Project=}"
touch "$TMPDIR/built"
exit "${BUILD_RESULT:-0}"
MOCK
cat > "$editor/UnrealEditor" <<'MOCK'
#!/bin/bash
set -e
test -f "$1"
test "$2" = '/Engine/Maps/Entry?game=/Script/MyProject.CoastMode'
touch "$TMPDIR/played"
MOCK
chmod +x "$tmp/uname" "$tmp/xcodebuild" "$tmp/xcrun" "$editor/UnrealEditor"
launch="$project/LaunchCoast.sh"
bash "$launch" --check
if MOCK_ARCH=arm64 bash "$launch" --play; then exit 1; fi
if FAIL_METAL=1 bash "$launch" --play; then exit 1; fi
test ! -e "$tmp/built"
if BUILD_RESULT=6 bash "$launch" --play; then exit 1; fi
test ! -e "$tmp/played"
bash "$launch" --build-only
test -e "$tmp/built"
test ! -e "$tmp/played"
bash "$launch" --play
test -e "$tmp/played"
# Retry with a newer engine without touching the user's checkout or SDK.
cp -R "$UE54_ROOT" "$UE58_ROOT"
mkdir -p "$project/Config" "$UE54_ROOT/Engine/Config/Apple" "$HOME/Library/Application Support/Epic/UnrealBuildTool"
printf '%s\n' '{"EngineAssociation": "5.4"}' > "$project/MyProject.uproject"
for name in MyProject MyProjectEditor; do
    echo 'DefaultBuildSettings = BuildSettingsVersion.V5;' > "$project/Source/$name.Target.cs"
done
echo 'r.Shadow.Virtual.Enable=1' > "$project/Config/DefaultEngine.ini"
echo '{"MaxVersion": "15.9.9"}' > "$UE54_ROOT/Engine/Config/Apple/Apple_SDK.json"
echo 'Mac Installed SDK(s): Current_Sdk=26.5' > "$HOME/Library/Application Support/Epic/UnrealBuildTool/Log.txt"
rm "$tmp/played" "$tmp/built"
if MOCK_ARCH=arm64 bash "$launch" --play-58; then exit 1; fi
test ! -e "$tmp/built"
test ! -e "$HOME/Library/Caches"
if BUILD_RESULT=6 bash "$launch" --play-58; then exit 1; fi
test -e "$tmp/built"
test ! -e "$tmp/played"
cat > "$UE58_ROOT/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor" <<'MOCK'
#!/bin/bash
set -eu
test "$2" = '/Engine/Maps/Entry?game=/Script/MyProject.CoastMode'
case "$1" in "$HOME/Library/Caches/GenesisCoast58."*/MyProject.uproject) ;; *) exit 2 ;; esac
dir=$(dirname "$1")
grep -F '5.8' "$1"
grep -F 'BuildSettingsVersion.Latest;' "$dir/Source/MyProjectEditor.Target.cs"
grep -F 'r.Shadow.Virtual.Enable=0' "$dir/Config/DefaultEngine.ini"
test -s "$dir/Content/ThirdPerson/Blueprints/BP_ThirdPersonCharacter.uasset"
echo changed > "$dir/Content/ThirdPerson/Blueprints/BP_ThirdPersonCharacter.uasset"
touch "$TMPDIR/played"
MOCK
bash "$launch" --play-58 > "$tmp/output"
test -e "$tmp/played"
grep -F 'Current_Sdk=26.5' "$tmp/output"
grep -F '15.9.9' "$tmp/output"
grep -F '5.4' "$project/MyProject.uproject"
grep -F 'BuildSettingsVersion.V5;' "$project/Source/MyProjectEditor.Target.cs"
grep -F 'r.Shadow.Virtual.Enable=1' "$project/Config/DefaultEngine.ini"
grep -F 'asset' "$project/Content/ThirdPerson/Blueprints/BP_ThirdPersonCharacter.uasset"
grep -F '15.9.9' "$UE54_ROOT/Engine/Config/Apple/Apple_SDK.json"
echo 'Launcher mock tests passed.'
