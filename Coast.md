# Genesis Coast • UE 5.4 development branch

A single-player greybox on a 500 m street. Geometry is assembled at runtime. Existing maps and default startup settings remain intact. The first run requires compiling the new C++ module. This is not a packaged build.

## macOS build probe

Use a separate checkout. In its top directory run one of the following commands.

    bash game-client-unreal/LaunchCoast.sh --check
    bash game-client-unreal/LaunchCoast.sh --build-only
    bash game-client-unreal/LaunchCoast.sh --play

Each mode checks the local architecture, Xcode, the Metal compiler and the portable C++ model. The second mode also builds MyProjectEditor with at most two parallel compile actions. The third builds and launches the Coast map override at 1280 by 720. Set UE54_ROOT for a custom engine location. Keep the same UE 5.4 major and minor version.

Build output goes to game-client-unreal/Saved/Logs/CoastBuild.*. A successful compile still needs a graphical acceptance pass. Hosted Linux CI uses mock tools to check argument handling and failure paths. It cannot certify the local Mac, GPU or Xcode compatibility.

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
