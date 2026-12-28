# Genesis — Street-level MVP visual target

**Status:** Approved visual direction (Issac, 28 December 2026). This document turns the approved concept into measurable design defaults for the sole Unreal / driving builder. The numeric camera settings, precise test block and time-of-day below are proposed implementation targets chosen to match the approved direction; they are not separately user-approved or measured from the illustration.

## 1. Reference and scope

![Approved street-level design concept — NOT an in-game render](street-level-concept.png)

- Original approved PNG: 1672 × 941 pixels; unchanged from the image shown to Issac. SHA-256: `d633fc64cb5f01f6e23e1cdac9ffbe0e2322cb808a4b1cd719b79d39d9ad12ea`.
- Target is a real-time, photorealistic third-person street-level experience on the **real geographic map**. It is for one player. The first screenshot is an intermediate 500 × 500 m acceptance gate, not the global MVP.
- This is a design reference, not a photograph of Manhattan or evidence that Google Photorealistic 3D Tiles, Cesium, Unreal, vehicle physics, walking or the map streaming are working.
- Keep the original Genesis identity. Do not reproduce any existing game's HUD or assets. Do not add economy, cryptocurrency, crafting, multiplayer, missions or other deferred systems.

## 2. Camera and frame

| Parameter | Target for first screenshot |
|---|---|
| Camera mode | Third-person chase, centered behind a stationary player vehicle; follow the heading of the road |
| Camera height | **2.4 m** above the local road surface at the camera position (acceptable tuning range 2.2–2.7 m) |
| Distance | **5.5 m behind the rear bumper** (adjust ±0.75 m to match framing; do not clip the vehicle) |
| Heading | Aligned with the vehicle forward direction, no sideways offset or roll |
| Pitch | **5° downward** from horizontal; tune within 3–8° down so the street horizon remains visible |
| Horizontal field of view | **75°** at 16:9 (acceptable 70–80°); no fisheye or drone-like perspective |
| Framing | Landscape 16:9, target 1920 × 1080 or higher; rear of car centered in lower middle of frame, occupying approx. 25–30% of image width, roof visible, bottom of car near 80–86% of frame height |
| Eye-line and composition | Vanishing point near horizontal center; long forward street view with an approaching intersection, lateral streets, sidewalks and buildings visible on both sides |
| Shot state | Car stopped at a safe position before an intersection; facing along the street; speed display 0 km/h |

The reference's camera geometry is illustrative, not calibrated from real measurements. Maintain the scale of curbs, road widths, building facades, parked cars and street trees. Show actual lanes/crosswalks and an identifiable side street if available in the live map. Do not hide the map's deficiencies behind a vehicle or cinematic depth of field. Avoid overhead views and excessively wide lenses.

## 3. Minimal HUD (English)

| Element | Placement and behavior |
|---|---|
| GENESIS wordmark | Upper-left; small, white, understated, no distracting logo plate |
| Local minimap | Bottom-left; approximately 12–14% of frame width, square with rounded corners, charcoal translucent background, muted gray local streets, clear white player arrow. Map heading/orientation should reflect the vehicle position and heading. No fictitious roads or decorative markers. |
| Speed | Bottom-right; high-contrast white numeric speed in **km/h**. Display `0 km/h` for the stationary acceptance screenshot. |
| Exit vehicle | Bottom-center; white `Exit vehicle [E]` on a discreet dark translucent pill. Display only if this action is available; if not implemented, identify it honestly as pending in the screenshot report. |
| General | Keep center clear; no economic balances, inventory or extra menus. Use readable, consistent interface typography. Honor required map-provider attribution; it must remain legible and must not be obscured. |

The concept's top-right “DESIGN CONCEPT — NOT IN-GAME RENDER” disclaimer belongs to the reference image only. A genuine game screenshot must not be passed off as a concept or vice versa.

## 4. Initial real-world test block — Midtown Manhattan, New York City, USA

**Selected target:** Bryant Park / Sixth Avenue (Avenue of the Americas) and West 42nd Street, Midtown Manhattan.

- Approximate target center (WGS84): **40.7540° N, 73.9838° W**. Define a **500 m east-west × 500 m north-south** square centered there in a local meter-based coordinate system (±250 m from center in east/north). The coordinate is a design selection, not a surveyed position.
- Approximate geographic bounding box for quick inspection only: south 40.75175°, north 40.75625°, west −73.98677°, east −73.98083°. Exact square must be measured in meters in the local georeferenced scene.
- Preferred initial viewpoint: near Sixth Avenue, on the approach to West 42nd Street, facing along the avenue toward a visible intersection. Adjust the exact spawn on the real usable roadway after tile/collision verification; never place the car on a sidewalk or inside a mesh.
- Why this block: real, recognizable urban streets, public open space at Bryant Park, contrasting building facades, multiple intersections, sidewalks, trees and road markings. It is an appropriate first check of scale, ground-level detail and turnable streets.
- Do not rebuild the city from the concept image. The live geographic tiles, not the invented streetscape, determine the actual location, building geometry and road layout. Validate imagery coverage and quality before accepting the block. Any proposed change of test area should be logged in GENESIS-SYNC.md.
- The square limits the first verification shot only. It must not become a restriction on the eventual world-wide exploration MVP.

## 5. Lighting and time of day

- Target: **11:00 local time (America/New_York)**, spring or early summer, clear to lightly cloudy daylight.
- Natural neutral-to-warm sunlight, directional shadows with believable lengths and softness. Reflective car paint and glass must respond naturally to the scene, without excessive bloom or mirror-like exaggeration.
- Realistic exposure: preserve both bright surfaces and shaded facades; natural sky, neutral colors and subtle atmospheric haze. No heavy cinematic filters, night lighting, rain or fog for this first gate.
- If the basemap imagery already contains baked shadows or illumination, prioritize consistency with them. Avoid contradictory dynamic lighting and do not claim that time-of-day is physically simulated by the tiles. Document any compromise.

## 6. Acceptance gate (first real screenshot, not the full MVP)

The sole builder supplies one **actual captured frame from the running Unreal scene** showing the street-level camera and the real selected block. The report must identify the map provider/scene, location, camera values, whether live tiles are connected and the actual HUD functionality. The visual designer checks the frame against this document and Issac decides whether the screenshot is approved.

**Pass criteria:** real map data at road height; believable proportions with an intersection, facades and sidewalks visible; camera composition close to the approved illustration; uncluttered HUD and accurate stationary speed where implemented; readable provider attribution; no placeholder ground, missing surfaces, false claims or simulated images. The image must be captured from the actual running scene, not generated artwork or a browser prototype.

**Not yet verified:** tile access, AWS GPU quota, real Unreal runtime, map collision, driving or walking, vehicle model, HUD behavior and world-wide streaming. This specification does not authorize bypassing the technical gates in GENESIS-SYNC.md. No new browser prototype, game code or feature work is part of the visual designer's task.
