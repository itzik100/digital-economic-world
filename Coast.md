# Genesis Coast • UE 5.4 development branch

A single-player greybox on a 500 m street. Geometry is assembled at runtime. Existing maps and default startup settings remain intact. The first run requires compiling the new C++ module. This is not a packaged build.

## macOS build probe

Use a separate checkout. In its top directory run one of the following commands.

    bash game-client-unreal/LaunchCoast.sh --check
    bash game-client-unreal/LaunchCoast.sh --build-only
    bash game-client-unreal/LaunchCoast.sh --play

Each mode checks the local architecture, Xcode, the Metal compiler and the portable C++ model. The second mode also builds MyProjectEditor with at most two parallel compile actions. The third builds and launches the Coast map override at 1280 by 720. Set UE54_ROOT for a custom engine location. These commands retain the 5.4 engine association.

Build output goes to game-client-unreal/Saved/Logs/CoastBuild.*. A successful compile still needs a graphical acceptance pass. The CI jobs compile the portable model and simulate the launcher tools. They do not run Unreal or certify local GPU or Xcode compatibility.

### Isolated 5.8 trial for a newer Xcode

    bash game-client-unreal/LaunchCoast.sh --play-58

Use --check-58 to stop after the toolchain probes or --build-only-58 to stop before copying assets and starting the game. Set UE58_ROOT for a nonstandard installation. The command prints SDK details from the previous UBT log and the installed engine files if present. A successful Metal probe alone does not imply UBT accepts the SDK. The launcher checks for a compatible editor architecture before staging or building.

The 5.8 build uses a fresh folder under ~/Library/Caches/GenesisCoast58.* each time. Only the staged copy gets a 5.8 engine association, current target defaults, and Intel-friendly lighting and shadows. Assets are copied locally after compilation for play mode. Build logs and generated files are kept under that cache directory. Repeated runs can use several GB. Keep all edits in the source checkout. The launcher never patches the engine SDK limits or switches the system Xcode.

## One unattended Mac development pass

From a clean clone of prototype/coast-500m with Node.js 18+, Codex CLI and a ChatGPT sign-in available:

    node game-client-unreal/CoastAgent.cjs setup
    node game-client-unreal/CoastAgent.cjs start
    node game-client-unreal/CoastAgent.cjs status
    node game-client-unreal/CoastAgent.cjs stop

Setup is the opt-in Mac recovery command. It installs @openai/codex 0.177.4 with npm in the current user's Library/Application Support/GenesisCoast directory, leaving the global CLI in place. It requests the power-on setting described below, then starts a single pass. If power-on fails the run still gets temporary idle-sleep protection. Use start for later jobs without a new installation or power change.

Before launching a worker, setup and start check the ChatGPT sign-in, inspect the model catalog and require a short real read-only response. The check consumes Codex allowance. An unavailable model can trigger one alternate check. A failed check leaves the previous run intact and does not start Unreal. The worker inherits the verified model. CI verifies the actual pinned CLI and option parsing without credentials. Authenticated replies and the game run require the local Mac.

Start runs a detached local worker. It requests an idle-sleep assertion, probes the installed UE 5.8 via the existing build-only launcher and gives one Codex task the build log. The task asks for project-side fixes, a testable demo fuel receipt when feasible and a Hebrew report. The first build runs locally with your ordinary user permissions on the checked-out project. Codex commands, including any retry, use the workspace-write sandbox with network access for commands disabled. Codex itself needs an internet connection, sends task context to the service and consumes your Codex allowance. It is instructed to leave local edits for review. Inspect git status and git diff before running the edited code.

Keep the Mac logged in, plugged in, online and open. Locking the screen is fine. The initial build has up to 30 minutes within a 90-minute total limit. Stop requests termination of the current process group. Neither a restart nor a new job is scheduled. Runs keep private build.log, agent.log and, when successful, report.txt under ~/Library/Logs/GenesisCoast/run-*. The status command prints the latest path and available report. REPORT READY describes the report only. Read it to check which tests actually passed. CI uses stand-ins for Codex, caffeinate and UE.

### Mac idle sleep and local diagnostics

    node game-client-unreal/CoastAgent.cjs doctor
    node game-client-unreal/CoastAgent.cjs power-on
    node game-client-unreal/CoastAgent.cjs power-status
    node game-client-unreal/CoastAgent.cjs power-off

The read-only doctor prints the CLI version, the last local build marker and an allowlisted hint for failed runs. A hint is a pattern match. Inspect the logs locally if necessary. It never uploads logs or starts a task.

Power-on runs that diagnostic, then explicitly disables the Mac's automatic idle sleep on wall power. It is independent of Codex and remains in effect between tasks, across restarts and for all users on this Mac. Only the built-in pmset command gets administrator privileges in the local terminal. The only setting it changes is the charger sleep timer (-c sleep 0). The original nonzero timer is saved under ~/Library/Application Support/GenesisCoast/ac-sleep-before.txt and read back on power-off. An already disabled timer is left alone. No login item is installed. The worker also requests temporary idle-sleep protection while a task runs, even on battery. Keep the lid open, stay logged in, connect the charger and allow the screen to lock. These controls cannot prevent network outages, manual sleep, closing the lid, restarts or other shutdowns. The power commands do not restart a failed worker.

## Windows workstation or cloud desktop
Use a trusted Windows GPU desktop with an interactive session, Unreal Engine 5.4 and the Visual Studio 2022 Unreal C++ toolchain. Check out this branch with assets. From the repository root run the following in PowerShell.

    ./game-client-unreal/LaunchCoast.ps1

Use -UE to specify a nonstandard engine root or -BuildOnly for a compile check. The script starts the engine Entry map with CoastMode for this session only. No remote access, machine provisioning, credentials or persistent services are configured.

## Acceptance pass still needed in Unreal
1. Confirm a visible third-person character on solid pavement near the pickup. Walk away and return. E enters the truck.
2. Hold W without steering. Check the camera, wheel movement and oncoming traffic. A/D switch off assist. S reverses and Space brakes.
3. Check the automatic stop at the middle pump. E fills once using demo GEN. Compare the displayed split to the ledger test. E again exits. Check collision and movement after exiting.
4. Restart for a fresh session. Record a continuous drive before promoting the branch. Review frame rate, shadows, material colours and geometry intersections on the GPU host.

## Headless checks
Run sh Tests/run.sh with a C++17 compiler on Linux. This exercises the shared driving and settlement code only. No engine build, real balances, backend, network play or wallet transfers. Placeholder geometry and kinematic traffic need an art and physics pass. The browser demo is maintained separately.
