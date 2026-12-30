# Genesis Street | UE 5.4 on Windows → road-level PNG

This runbook starts with an already running workstation. It does not create resources.
The first acceptance target is one real street view. The pawn is a fixed inspection camera.
No driving, walking, automatic road recognition or proof of worldwide coverage is implied.

## Machine selection for one 1920 × 1080 SDR capture

These are planning thresholds for this project, not measured minimums. No machine has passed a live capture yet. Prefer the recommended column for a new rental. An existing PC meeting the trial floor can be tested first.

| Component | Minimum to attempt the pilot | Preferred local or rental | AWS g5.xlarge pilot |
|---|---|---|---|
| GPU and dedicated VRAM | DX12 graphics GPU with 8 GB dedicated VRAM, e.g. RTX 3060 12 GB | 12 GB or more, current graphics driver | 1 NVIDIA A10G, 24 GB |
| System RAM | 16 GB with system-managed page file, only two compile jobs, close other apps | 32 GB or more | 16 GiB, below Epic's 32 GB recommendation |
| CPU | 4 logical CPUs, x64 | 8 or more logical CPUs | 4 vCPU |
| Disk | SSD with 200 GB free before installing tools, retain 40 GB free for shaders and paging | 350 GB or larger SSD with that free space | 350 GiB encrypted gp3 root, check actual free space |
| Windows | Windows 11 x64 or Windows Server 2022 Desktop Experience for this workflow | Fully patched Windows 11 x64 | Server 2022 English Full Base, verify driver and launcher compatibility |
| Graphics API | Hardware DirectX 12, Shader Model 6.6 capable driver, D3D12 SM6 | Same, SDR desktop at 1920 × 1080 or larger | Verify inside the actual remote session after driver setup |

Check dxdiag Display, Task Manager dedicated GPU memory, Get-Volume and the UE log for D3D12, the selected adapter and SM6. A DX12 OS label alone is insufficient. Require a successful editor build and a hardware-rendered session before accepting any machine. If the 16 GB host runs out of memory, move to 32 GB rather than treating the GPU quota as proof of readiness. A non-AWS Windows host skips the SSM and EC2 shutdown steps below.

Sources: [Epic hardware guidance](https://dev.epicgames.com/documentation/en-us/unreal-engine/hardware-and-software-specifications-for-unreal-engine) and [AWS G5 specifications](https://aws.amazon.com/ec2/instance-types/g5/). The 16 GB trial and disk margins are project estimates.

## 1. Desktop, time and GPU

Use an interactive Windows desktop via Systems Manager Fleet Manager Remote Desktop with the owner's authorized Windows account. No inbound ports are needed. Use a GPU-accelerated session. Check Device Manager and run in elevated PowerShell:

    Get-ScheduledTaskInfo -TaskName GenesisPilotStop | Format-List NextRunTime,LastTaskResult
    Get-Volume -DriveLetter C
    nvidia-smi

Check the task after every boot. It requests shutdown after 119 minutes with 60 seconds of warning. Save before that deadline. It is not a billing limit. If the task is absent or overdue, stop and investigate. Stop the instance manually when done. Storage remains billable when stopped.

The base Windows image does not install a GPU driver. If missing, follow the [EC2 Windows NVIDIA driver guide](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/install-nvidia-driver.html) for the G5 graphics driver, reboot, reconnect and repeat the checks. Confirm A10G and DirectX 12 hardware rendering in dxdiag and the UE log. Do not use WARP or NullRHI. If the remote session exposes only software rendering, resolve acceleration first. Outbound HTTPS to software vendors, GitHub and Google must work. Do not open inbound RDP.

### Session plan for the 119-minute trigger

Use this plan only on an authorized running workstation. No live key is needed for sessions A–C. Do not start a paid session just to wait for a credential. These are completion gates, not guaranteed durations. Repeat the current session if needed.

**At every boot**, check GenesisPilotStop as above and compare NextRunTime with `Get-Date` in the same Windows session. The task is scheduled 119 minutes after registration, then requests shutdown with a 60-second countdown. Login time is not the start of the clock. Set reminders for 29, 19 and 9 minutes **before NextRunTime**. After any reboot check the task again. Never assume it rearmed. If missing, overdue or not scheduled, save work and stop manually.

| Session | Target by minute 90 | Required checkpoint before stopping | Resume test |
|---|---|---|---|
| A — Windows and tools | Confirm GPU driver and hardware DX12 in the session. Install Git LFS, Python and VS components. Clone to the EBS path in section 2. | Save GPU reports, installer status and checkout revision on C:. Record pending reboot or blocked install. | Run nvidia-smi, python --version, git lfs version and git rev-parse HEAD in the checkout. Verify VS workload. |
| B — Engine and plugin | Install UE 5.4 and Cesium 2.12.0 following section 2. Separate a large download into another session if needed. | Confirm editor, plugin DLL and version. Save the output of `python game-client-unreal/StreetPreflight.py --build-only`. Require exit 0 before C. | Repeat that check. Resume incomplete installations using the installer, never assume a partial download is usable. |
| C — Compile offline | Run `.\game-client-unreal\LaunchStreet.ps1 -BuildOnly` from the checkout. No live key. | Record revision, exit status, first failure if any and build log. Require exit 0 before D. This does not prove shaders finished or the scene runs. | Recheck free space, same commit and BuildOnly success. Repeat C if interrupted. |
| D — First live frame | Only after authorization and key setup, verify egress IP, normal preflight, launch, wait for shaders, inspect the road and press K. | Require a complete pair and manual credit review. Record the folder and review outcome. If still compiling shaders, close safely and repeat D with the retained cache. | Check the saved pair first. Avoid another live launch if the frame is already valid. |

**End every session**, including an incomplete one:

1. At minute 90 start no major install, new build or fresh live launch. By minute 100 pause downloads cleanly, close the game and save logs. Let installers finish safely. Never rely on a forced shutdown to preserve an installation.
2. By minute 110 write `C:\Genesis\session-notes.txt` on EBS with the session, UTC time, commit, last completed step, result, log or capture path, free space and next action. No secrets. Confirm files reopen, check `git status --short` and retain permitted evidence outside the instance before eventual termination.
3. Use EC2 **Stop** and verify **Stopped**. Disconnecting the desktop does not stop compute. Do not use Terminate or delete the stack to end a session. If the scheduled stop fails, stop manually.

**Persistence on this template.** The encrypted EBS root C: retains installed software, checkout, saved logs, completed captures and caches written there. A key file there also persists until removed. EBS storage remains billable. RAM, running processes, unsaved changes and instance-store files are lost on stop. The automatic public IPv4 can change on start. Recheck the key's allowed outbound IP. Termination deletes the root disk under `DeleteOnTermination: true`. See [EC2 stop/start behavior](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/how-ec2-instance-stop-start-works.html).

## 2. Install and build without a key

1. Install Python 3.9+ on PATH, Git for Windows with Git LFS and Visual Studio 2022 with Game development with C++, MSVC v143 (14.38 toolset), Windows 10/11 SDK and C++ build tools. Reopen PowerShell.
2. In Epic Games Launcher sign in, open Unreal Engine → Library → +, choose 5.4 (latest 5.4 patch, preferably 5.4.4). Install Win64 to C:\Program Files\Epic Games\UE_5.4. Skip optional platforms, samples and debug symbols to conserve space.
3. From [Cesium for Unreal v2.12.0](https://github.com/CesiumGS/cesium-unreal/releases/tag/v2.12.0) select the **Windows UE 5.4 binary** package, not the source archive. Extract so there is exactly one Engine\Plugins\Marketplace\CesiumForUnreal\CesiumForUnreal.uplugin under that engine. Verify the descriptor version and Binaries\Win64. If no matching binary is available, stop and build that tag against the same engine using the [developer instructions](https://github.com/CesiumGS/cesium-unreal/tree/v2.12.0/Documentation). Do not mix engine versions.
4. In a fresh checkout, authenticate to GitHub privately. Run from PowerShell:

~~~powershell
git lfs install
git clone --branch main https://github.com/itzik100/digital-economic-world.git C:\Genesis\world
Set-Location C:\Genesis\world
git lfs pull
git rev-parse HEAD
git check-ignore -v game-client-unreal/Saved/Private/GoogleTiles.key
.\game-client-unreal\LaunchStreet.ps1 -BuildOnly
~~~

Require an ignore match and a successful MyProjectEditor Win64 Development build before proceeding. A custom engine path uses -UE 'D:\UE_5.4' on both script calls. First shader compilation can be slow on four vCPUs and 16 GiB. Monitor RAM, free disk and shutdown time.

## 3. Local credential, only when live usage is authorized

Enable Map Tiles API in a billing-enabled Google Cloud project. Restrict a dedicated key to that API and the workstation's outbound IP when possible. Update IP restrictions after address changes. Set usage limits. The [direct renderer path](https://developers.google.com/maps/documentation/tile/use-renderer) uses neither a Cesium ion token nor Mapbox. See [Google attribution and use rules](https://developers.google.com/maps/documentation/tile/policies) before any external use.

From the repository root, run once in a private session under the account that launches Unreal:

~~~powershell
$dir = Join-Path $PWD 'game-client-unreal\Saved\Private'
New-Item -ItemType Directory -Force $dir | Out-Null
$me = [Security.Principal.WindowsIdentity]::GetCurrent().Name
icacls $dir /inheritance:r /grant:r "${me}:(OI)(CI)F" "SYSTEM:(OI)(CI)F"
if ($LASTEXITCODE -ne 0) { throw 'Check folder permissions' }
$secret = Read-Host 'Google Map Tiles key' -AsSecureString
try {
    $credential = [System.Net.NetworkCredential]::new('local', $secret)
    [IO.File]::WriteAllText((Join-Path $dir 'GoogleTiles.key'), $credential.Password)
} finally {
    $secret.Dispose()
    Remove-Variable -Name @('credential', 'secret') -ErrorAction SilentlyContinue
}
~~~

The one-line key is plaintext on disk. Never commit it, pass it on the command line, save the URL into a level, publish raw logs or share crash dumps. Third-party diagnostics may include request URLs. Remove the local file when finished and revoke any exposed key.

## 4. Final launch and capture
 
Before authorizing live use, run `python game-client-unreal/StreetPreflight.py` from the repository root. For a custom engine add `--ue "D:\UE_5.4"`. This offline gate also runs automatically before a normal build. It checks local key syntax and Git exclusion, plugin descriptor and DLL presence, engine version, mode source and launch override. It does not validate API permissions, GPU capability or compiled symbols. Only explicit -BuildOnly skips key checks and exits before launch. Run `python game-client-unreal/TestStreetPreflight.py` for synthetic checks.

Only after approval for live tile usage, run this from C:\Genesis\world:

~~~powershell
.\game-client-unreal\LaunchStreet.ps1
~~~

The script builds and starts UnrealEditor in game mode using /Engine/Maps/Entry?game=/Script/MyProject.GenesisStreet. Opening the project normally still uses the original maps. See Source/MyProject/GenesisStreet.cpp under game-client-unreal.

- Initial location is a **candidate** near Bryant Park, Manhattan. Block center longitude −73.9838°, latitude 40.7540°, initial WGS84 ellipsoid height −15 m. The player's view starts 30 m above the reference plane at local east 0 m, north 80 m toward W 42nd Street looking down while tiles stream.
- A second, non-displayed square camera at 250 m with 90° field of view requests a 500 × 500 m footprint on the local reference plane. This is a streaming target. The perspective PNG shows only the street-facing view. Buildings, heights and tile boundaries affect coverage.
- A vertical trace within ±25 m selects a nearly level Cesium collision surface. After loading and stabilization, the camera moves 2.40 m above the hit, yaw +29° in Unreal east/south/up, pitch −5°, horizontal FOV 75°. A flat roof or vehicle can also pass this check. Compare with [the design brief](docs/design/street-level-mvp.md). Vehicle placement 5.5 m ahead of camera to rear bumper, driving HUD and calibrated 11:00 lighting remain pending. A terrain-only capture does not certify the final design.
- Wait for "Genesis: ready for visual inspection" in the log. Confirm road surface, legible façades, correct scale, no floating geometry or embedded camera, Google branding and all dynamic credits. Reject a blank, blurry, obstructed or incorrectly attributed frame. Do not substitute a mockup.
- Focus the game window, press **K** once and follow [the first capture checklist](#6-first-capture-checklist). Keep UE running until the pair is saved.

## 5. First-run troubleshooting

Start at the first failing stage. Paths below assume the checkout in section 2. Preserve the first error and its timestamp locally before retrying. Logs may contain signed URLs, key values or user paths. Never paste raw logs into a ticket or Git.

| Log | Where to look |
|---|---|
| GPU | In PowerShell run `dxdiag /t C:\Genesis\dxdiag.txt` and `nvidia-smi *> C:\Genesis\gpu.txt`. Wait for the report. These files exist only after those commands. |
| CHECK | From the checkout, run `python game-client-unreal/StreetPreflight.py 2>&1 \| Tee-Object -FilePath C:\Genesis\preflight.log`. For offline build prep insert `--build-only` before redirection. Read the first BLOCKED message. |
| BUILD | Open the exact log path printed by UnrealBuildTool, usually `%LOCALAPPDATA%\UnrealBuildTool\Log.txt`. If it never started, capture the PowerShell error with `.\game-client-unreal\LaunchStreet.ps1 -BuildOnly *> C:\Genesis\build.log`. Never run that command just to read an existing log. |
| UE | `C:\Genesis\world\game-client-unreal\Saved\Logs\MyProject.log` for the current run. Check timestamps before trusting old files. A pre-launch failure may leave no new UE log. |

| Symptom | Likely cause | Log and signal | Action and exit condition |
|---|---|---|---|
| No GPU, WARP or software D3D12 | Missing graphics driver or remote desktop using a software adapter | GPU reports and UE, search LogD3D12RHI, adapter and SM6 | Check the actual session, install the G5 graphics driver if applicable, reboot and recheck the timer. Proceed only when UE selects the hardware adapter with D3D12 SM6. |
| Plugin rejected, module missing | Wrong UE binary, duplicate installation or missing DLL | CHECK, BUILD and UE LogPluginManager | Keep one Cesium 2.12.0 installation built for Windows UE 5.4 in the engine Marketplace folder. Check Binaries/Win64/UnrealEditor-CesiumRuntime.dll and rerun the offline check. |
| Build fails on MSVC or SDK | Missing C++ workload, incompatible compiler or Windows SDK | BUILD, first toolchain or SDK error above the final exit code | In VS Installer modify VS 2022 per section 2, including v143 14.38 and a supported SDK. Reopen PowerShell. Require BuildOnly exit 0. |
| Key missing, empty, tracked or unignored | Wrong checkout, key path or Git index | CHECK, before UE starts | Stop. Follow section 3. If a real key was committed, revoke it and address the exposure before continuing. Require normal preflight exit 0. |
| HTTP 403 | Access denied, API disabled, billing or IP restriction | UE, search 403, Cesium and LogHttp. Cross-check Map Tiles API metrics | Close UE. Verify the project, API, billing and actual public egress IP after restart. Keep restrictions in place. Retry once after correcting the cause. |
| HTTP 429 | Rate or quota exhausted | UE 429 and Google Cloud quota charts | Stop streaming. Check the exhausted limit and reset time. Respect Retry-After when provided. Do not loop or increase spend automatically. |
| No tiles at all | Wrong launch mode, DNS, TLS, outbound HTTPS or root request failure | UE, look for `Genesis: waiting for tiles and ground`, Cesium and LogHttp. Check CHECK if absent | Use the launcher, verify time and DNS, run `Test-NetConnection tile.googleapis.com -Port 443` without a key. TCP success alone does not validate tile access. Resolve HTTP errors first. |
| Tiles visible but camera stays overhead | Streaming below 99.9%, collision missing, slope too steep or surface outside trace | UE, waiting message without ready message. There is no dedicated trace-failure log | Check GenesisStreet.cpp and inspect in debugger if needed. Visibility trace at east 0, north 80 m spans local Z +25 to −25 m. Require Cesium actor hit, normal Z above 0.85 and two stable seconds before and after repositioning. Check physics meshes and origin. Reject roof hits visually. Never bypass the gate. |
| Credits absent or cropped | Overlay missing, hidden or captured outside viewport | UE, check UI errors and evidence path. Inspect actual PNG and JSON because logs cannot prove visibility | Verify ShowCreditsOnScreen, UI-enabled K capture and unobstructed SDR window. Mark a bad pair no in ReviewStreet.py and recapture after correction. Never add credits to a failed image by hand. |
| K gives no pair or only PNG | No focus, unstable camera, HDR, disk or write failure | UE, search ready, capture context invalid, incomplete SDR PNG, JSON write failed and evidence saved | Wait for ready, focus game, check free disk and permissions, use SDR, then press K once. Reject partial pairs. |

See [Google tile error handling](https://developers.google.com/maps/documentation/tile/error_handling). If blocked, close UE and stop the workstation after saving the checkpoint.

## Offline checks

From the repository root with Python 3 and cfn-lint installed:

    cfn-lint -r eu-north-1 -t infra/aws-genesis/windows.yaml
    python infra/aws-genesis/test_preflight.py
    python game-client-unreal/VerifyStreet.py

These use synthetic API responses and source checks. Running preflight.py directly contacts AWS. No offline test validates actual capacity, pricing, the shutdown task, the Windows build, terrain, credits or the final PNG.

## 6. First capture checklist

Default checkout paths, using **the same** folder for both files:

~~~text
C:\Genesis\world\game-client-unreal\Saved\Genesis\<capture-id>\Street500.png
C:\Genesis\world\game-client-unreal\Saved\Genesis\<capture-id>\Street500.json
~~~

Replace the placeholder with the directory from `Genesis: evidence saved` in MyProject.log. Its name is UTC YYYYMMDDTHHMMSSZ followed by a hyphen and the generated GUID. Every accepted K request uses a new folder. The game checks PNG signature and end marker before publishing the JSON. A log message, a temporary file or a PNG alone is insufficient.

**PNG.** Open the unmodified SDR frame. Target 1920 × 1080, 16:9. Verify actual dimensions since the window can resize. Expect a street-facing view near Bryant Park with loaded façades, visible road, Google branding and legible dynamic attribution. Reject an overhead, roof-level, blank, obstructed or floating view. The 500 × 500 m area is the streaming footprint on the reference plane, not an overhead crop. This build has a fixed camera. No playable car or driving HUD is expected yet.

**JSON.** Expect these 15 fields before review. Compare measurements with the same frame.

| Field | Expected value or check |
|---|---|
| `capture_id` | Exact parent directory name |
| `requested_utc`, `saved_utc` | ISO 8601 UTC timestamps for request and evidence creation, in that order |
| `unreal_version`, `cesium_version` | Runtime UE 5.4.x version string and plugin 2.12.0 |
| `latitude_deg`, `longitude_deg` | Actual camera position in WGS84 degrees near 40.75472, −73.9838. The 80 m north offset explains the difference from the block center. |
| `camera_ellipsoid_m` | Measured camera altitude in metres relative to the WGS84 ellipsoid. Can be negative. |
| `height_above_hit_m` | Vertical metres above the traced surface, about 2.40 m with a 0.06 m camera position gate. Inspect the road visually. |
| `map_source` | https://tile.googleapis.com/v1/3dtiles/root.json without query or credentials |
| `key_path` | Absolute local path ending in `game-client-unreal/Saved/Private/GoogleTiles.key` with platform separators. Never the key value. |
| `credits_requested` | true for the configured overlay |
| `credits_visible`, `credits_review` | Initially null and "pending". Visibility is unknown until the PNG is inspected. |
| `png_crc32` | Eight lowercase hexadecimal characters for the PNG bytes. Detects accidental mix-ups only. |

From the checkout root on Windows, run once on the pending pair:

    python game-client-unreal/ReviewStreet.py "game-client-unreal/Saved/Genesis/<capture-id>"

The tool checks folder ID and CRC, opens the PNG and asks about branding and dynamic credits. Answer yes only if both are legible. It rechecks the pair and updates the JSON with `credits_review` = "manual", `credits_visible` = true or false and a sixteenth field `reviewed_utc`. A no records false and rejects the frame. A mismatch or pending review cannot pass. Preserve the original pair privately and redact usernames in any shared copy. Record the commit, location and separate design decision in GENESIS-SYNC.md. Credit confirmation alone does not approve the design.
