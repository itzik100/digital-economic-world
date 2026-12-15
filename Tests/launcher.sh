#!/bin/bash
# Contract test for the launcher, without pretending a hosted runner has Unreal.
set -eu
cd "$(dirname "$0")/.."
bash -n game-client-unreal/LaunchCoast.sh
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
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
  *" clang++ "*) cp /bin/true "${!#}" ;;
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
echo 'Launcher mock tests passed.'
