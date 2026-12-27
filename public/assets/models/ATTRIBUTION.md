# 3D Model Assets & Attribution

This file documents external GLB assets downloaded into `public/assets/models/`.

## Vehicles
- **`vehicles/ferrari.glb` & `vehicles/ferrari_ao.png`**
  - Source: Three.js official example (`https://github.com/mrdoob/three.js/blob/master/examples/models/gltf/ferrari.glb`)
  - Original Author: `vicent091036` (Sketchfab) — Ferrari 458 Italia
  - License: **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/)
  - Modifications: Recolored to metallic slate-blue/indigo with dark alloy rims and violet brake calipers to match the project's `vehicle-reference.png` palette.
- **`vehicles/suv_g63.glb`** (2025 Mercedes-AMG G 63 SUV, 5.8 MB)
  - Source: `jiaxiantao/3d-car-viewing` (`public/models/market/2025_mercedes-benz_g-class_amg_g_63.glb`)
  - License: **Verify independently before commercial redistribution** (not covered by MIT code license; Mercedes-Benz trademark may apply).
  - Usage: Loaded in both Pearl White and Obsidian Black clearcoat variants to replace primitive procedural SUVs with real production body geometry, glass, wheels, and interior cabin.
- **`vehicles/sedan_m2.glb`** (2023 BMW M2 Coupe G87, 2.85 MB, Draco-compressed)
  - Source: `jiaxiantao/3d-car-viewing` (`public/models/market/sedan-mainstream.glb`)
  - License: **Verify independently before commercial redistribution** (not covered by MIT code license; BMW trademark may apply).
  - Usage: Replaces primitive procedural sedan with real production coupe geometry, interior, glass, lights, and brake calipers.
- **Note on Indian brand models (`Scorpio-N`, `XUV 7XO`, `Innova Crysta`, `Fortuner Legender`, `Range Rover Velar`, `Royal Enfield Meteor 350`, `TVS NTORQ 125`):** Exact authored `.glb` files for these trademarked models are not available in open CC0/MIT repositories and were removed from the default visible car lineup rather than misrepresented as primitive box geometry. Drop licensed `.glb` files into `public/assets/models/vehicles/` and register them in `src/vehicles/VehicleRegistry.js` to swap them in directly.

## Characters
- **`characters/readyplayer.me.glb`** (Primary visual base mesh for `BETU`, `DEBU`, `GUDDU`, `YUVI`, and background pedestrians)
  - Source: Three.js official example (`https://github.com/mrdoob/three.js/blob/master/examples/models/gltf/readyplayer.me.glb`)
  - Origin: Ready Player Me sample avatar (realistic civilian human mesh with face, beard, headwear, shirt, pants, shoes, teeth, eyes).
  - Usage: Cloned via `SkeletonUtils.clone` with per-crew shirt/pants/skin tinting, beard/headwear toggles, glasses accessory for `YUVI`, and body scale differences.
- **`characters/Soldier.glb`** (Source of Mixamo `Idle`, `Walk`, and `Run` skeletal animations retargeted live onto `readyplayer.me.glb`)
  - Source: Three.js official example (`https://github.com/mrdoob/three.js/blob/master/examples/models/gltf/Soldier.glb`)
  - Original Origin: **Adobe Mixamo** (subject to Mixamo terms of use; not covered by Three.js MIT license; do not redistribute as a standalone asset pack).
  - Note: For a commercial release, replace with custom/CC0 South Asian civilian character GLBs and animations.
- **`vehicles/CarbonFrameBike.glb`** (Downloaded reference asset from Three.js examples; optional for bicycle rack prop).

## Architecture, Environment, Vegetation & Traffic
- All Balasore School of Engineering (BSE) campus architecture, entrance gate, academic blocks, courtyard, Ranipatna shops, coastal Odisha vegetation (branching mango/neem trees, coconut palms, croton/shrub clusters), streetlights, utility poles/cables, parked motorcycles, and Indian traffic vehicles (sedan/hatchback, yellow-green auto-rickshaw, commuter bus) are procedurally built inside `src/world/` with custom PBR CanvasTexture sets (albedo, Sobel normal, roughness).
- Draco decoder files in `public/draco/gltf/` are copied from `three@0.188.0` (`node_modules/three/examples/jsm/libs/draco/gltf/`), MIT licensed.

## Surface textures
- **Aerial Asphalt 01** by Rob Tuytel and **Rough Concrete** by Dimitrios Savva are integrated as 1K JPG PBR map sets (albedo, OpenGL normal, roughness, AO).
  - Source pages: `https://polyhaven.com/a/aerial_asphalt_01` and `https://polyhaven.com/a/rough_concrete`
  - License: **CC0** (`https://polyhaven.com/license`)
  - Map paths and runtime use are documented in `public/assets/textures/README.md`.
