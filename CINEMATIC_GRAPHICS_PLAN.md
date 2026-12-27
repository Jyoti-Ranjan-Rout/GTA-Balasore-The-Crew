# Cinematic Graphics Implementation Plan

## Audit findings

- Vite + Three.js 0.188
- One `THREE.WebGLRenderer`, one scene, and one existing animation loop
- Existing controller, character switching, vehicle, mission, and collision systems are functional
- No post-processing pipeline or external graphics dependency exists
- Existing PBR-style `MeshStandardMaterial` and `MeshPhysicalMaterial` usage is limited
- Procedural road/grass textures exist, but the environment is mostly independent meshes
- One 2048-pixel directional shadow map and fixed-density vegetation are active
- Planetary/planar reflection support does not exist
- Existing player and vehicle movement must remain unchanged

## Safe implementation phases

1. Add a quality-aware post-processing pipeline using Three.js built-ins.
2. Add emissive headlights, streetlights, sign accents, and subtle bloom.
3. Replace repeated small campus objects with `InstancedMesh` groups.
4. Improve PBR surface settings and road/environment material variation.
5. Add an optional high-quality planar puddle reflector with controlled 512-pixel rendering.
6. Add FPS/draw-call monitoring and verify LOW, MEDIUM, and HIGH in-browser.

## Phase status

- Phase 1 audit: complete
- Renderer/post-processing: implemented with Three.js EffectComposer, UnrealBloomPass, and OutputPass
- Emissive presentation: vehicle and streetlight emissive materials implemented
- Instancing: repeated shrubs and streetlight poles/bulbs use InstancedMesh
- PBR: glass, concrete, painted walls, and metal surfaces upgraded
- Planar reflections: one campus puddle reflector is available only in HIGH
- Quality verification: LOW, MEDIUM, and HIGH switch without runtime errors
- Remaining: licensed external BSE/environment textures and GLB/GLTF models

## Asset constraints

- Supplied BSE reference imagery is used for campus visual direction.
- No external copyrighted GTA assets or unlicensed models are introduced.
- Missing texture and model assets remain clearly identified rather than claimed.
