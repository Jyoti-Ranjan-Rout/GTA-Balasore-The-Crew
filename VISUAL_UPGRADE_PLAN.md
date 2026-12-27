# Visual Upgrade Plan

## Audit summary

### Existing architecture

- Vite vanilla project
- Three.js 0.188
- All runtime systems currently live in `src/main.js`
- Campus, locality, player, vehicle, missions, UI, and camera are monolithic in one module
- UI and CSS are in `index.html`/`src/main.js` and `src/style.css`
- No existing GLB/GLTF models or external game asset pipeline
- No package dependency beyond Vite and Three.js

### Existing features preserved

- Four crew identities: Betu, Debu, Guddu, and Yuvi
- W/A/S/D, Shift sprint, Space jump, E enter, F exit, M map, 1-4 switching
- Third-person camera
- On-foot and vehicle movement
- Campus and Ranipatna locality
- Mission, HUD, minimap, money, and pedestrian systems

### Current visual weaknesses

- Primitive, visually similar procedural player characters
- Flat colored building and road materials
- Fixed exponential fog and fixed 2048-pixel shadows
- Fixed pixel ratio for every device
- Individual tree geometry and lane geometry create avoidable draw calls
- No selectable graphics profile
- No player animation cycle
- Campus remains a fictionalized prototype; it is not accurate to supplied or surveyed references

### Performance concerns

- Every road and lane segment is a separate mesh
- Repeated trees use separate crown and trunk meshes
- One 2048 shadow map is always active
- Main module is large and has no distance-based zone culling
- Character and pedestrian updates are simple, but future NPC growth needs pooling

## Phase order

1. Complete audit and add rendering quality profiles.
2. Improve sky, fog, PBR materials, road texture, shadows, and camera smoothing.
3. Replace primitive character bodies with a modular procedural character pipeline and limb animation.
4. Build reference-driven BSE asset folders and wait for local/reference photographs before claiming geometric accuracy.
5. Split world zones and add instancing, LOD, pooling, and distance-based loading.
6. Browser-test controls, collisions, switching, vehicles, rendering, and production build.

## First implementation

- Low, Medium, and High presets
- Adaptive pixel ratio and shadow density
- Procedural road/grass textures
- Daylight sky gradient and atmospheric fog tuning
- Improved third-person camera smoothing
- Project identity updated to `APNA BALASORE: THE CREW`
- Distinct modular procedural crew proportions and simple walking/running limb animation

## Phase status

- Phase 1 audit: complete
- Phase 2 rendering/quality profiles: implemented as a safe first pass
- Phase 3 environment upgrade: procedural PBR-style textures and atmospheric sky added
- Phase 4 crew pipeline: modular procedural character pipeline implemented; replaceable GLB slot prepared
- Phase 5 BSE reference integration: 119 supplied links verified/downloaded, key exterior sheet inspected, and observed campus visual features implemented

## Reference integration

No exact campus dimensions or landmark positions will be inferred from the embedded prompt links.
Accurate reconstruction will begin only after local photographs or reference images are supplied
and indexed in `public/assets/references/bse/`.
