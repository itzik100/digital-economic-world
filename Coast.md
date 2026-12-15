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
