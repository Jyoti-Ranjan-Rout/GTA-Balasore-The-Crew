# Visual Audit and Upgrade Plan

## Current graphics architecture

- Vite with Three.js 0.188 and a single WebGL renderer in `src/main.js`.
- One existing animation loop updates player controls, vehicle, traffic, pedestrians, time of day, and rendering.
- MEDIUM/HIGH graphics use the existing `EffectComposer` with bloom; LOW renders directly.
- The world is mostly procedural geometry with a shared canvas-based PBR material library. Local CC0 asphalt and concrete maps now cover roads, selected plaster, and sidewalks; other surfaces remain procedural.
- Local BSE photo references are available under `public/assets/references/bse`. Character and vehicle GLBs are present and loaded through asset managers; the environment model folder has no production GLB assets.

## Ten biggest visual weaknesses

1. Crew characters use a shared Ready Player Me rig with retargeted clips; identities vary by tints/accessories rather than unique authored character models.
2. Traffic and ambient vehicles are still procedural models and have less detail than the player car.
3. The player Ferrari GLB is customized to the reference color palette, but is not the exact supplied reference vehicle.
4. Instanced trees and palms have more structure than primitive canopies, but repeated foliage remains visibly procedural.
5. Campus facades use photo-informed detailing, but dimensions/layout remain approximate and much locality architecture is modular/procedural.
6. Asphalt and sidewalks now use sourced PBR maps, but road wear, drains, and edge detail are still limited.
7. Grass and most vegetation materials remain procedurally generated with limited species/height variation.
8. Day/night and actual street/headlight lighting are implemented as approximations, not GI; lighting quality still needs target-hardware profiling.
9. Sourced PBR coverage is limited to asphalt and concrete; painted walls, plants, and many props use procedural maps or flat materials.
10. The locality lacks dense street furniture, overhead utilities, parked vehicle variety, and distant environmental layers, reducing scale and depth.

## Asset replacement and acquisition needs

Progressively replace the shared character base, procedural traffic, repeated foliage, and generic locality facades. Keep the existing player controller, vehicle interaction, campus collision/layout, crew identities, and supplied BSE references.

Required assets:

- Commercial-release-safe character GLBs and animation clips; the current animation source has Mixamo terms and needs replacement or licensing review before commercial distribution.
- A reference-matched vehicle GLB and better optimized ambient traffic models; the current Ferrari asset has CC BY 4.0 obligations.
- Optimized coastal-India vegetation models and street-prop assets.
- BSE-specific facade/sign assets derived from supplied photos; surveyed dimensions are still needed before claiming accurate layout.
- Additional tiled grass, painted-wall, and vegetation PBR sets (albedo, normal, roughness, and AO), preferably optimized for web delivery.

The first sourced PBR sets are integrated from Poly Haven under CC0. Future asset sources and licenses must be verified before importing any model or texture.

## Staged implementation plan

1. **Audit and lighting foundation:** fix day/night sky and exposure, add actual low-cost night lights, and verify existing controls and graphics tiers. (Implemented in this pass.)
2. **Character asset pipeline:** verify the current rigs/clips and replace or license assets for the intended distribution while preserving BETU/DEBU/GUDDU/YUVI selection and movement controls.
3. **Reference-based campus:** replace only facades and entrance details supported by supplied photos; request measured dimensions for claims of exact layout.
4. **Roads and environment:** extend the sourced PBR library to grass and painted walls, then add varied vegetation and local props.
5. **Vehicles:** integrate the reference-matched player vehicle and optimized traffic models without changing the existing driving controller.
6. **Performance and polish:** measure LOW/MEDIUM/HIGH on the target hardware, tune shadows/post-processing/AI counts, and compare repeatable browser captures.

## Verification and limits

- The existing browser game loads and the Vite production build passes.
- The texture pipeline loads local maps and ensures geometry UV2 attributes before AO maps are used; browser requests returned 304 (cached) with no JS errors.
- Current character/vehicle model attribution and commercial-use constraints are documented in `public/assets/models/ATTRIBUTION.md`.
- Current campus dimensions and locality roads remain approximations; supplied photographs do not provide survey measurements.
- The night lights added in this pass are a limited real-light approximation, not global illumination. SSR, baked lightmaps, and physically accurate motion blur are not implemented.
