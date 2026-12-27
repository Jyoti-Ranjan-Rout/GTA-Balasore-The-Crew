# Open-World Systems Upgrade Plan

## Audit

- Vite + Three.js 0.188; one renderer, one game loop, and the existing gameplay systems remain in
  `src/main.js`
- Modular facade pieces, spline traffic, reduced-frequency pedestrian steering, suspension
  approximation, day/night, and existing post-processing are integrated
- Crew and hero vehicle use GLB asset managers; ambient traffic and vegetation remain simplified
  procedural assets, and current character animation licensing needs review
- BSE/locality dimensions remain approximate; supplied photos are references, not survey data
- Character and vehicle GLBs are present and loaded by asset managers; commercial-use constraints
  still need review, and the environment model directory has no production GLB assets
- Existing PBR materials remain procedural outside the newly integrated local Poly Haven CC0
  asphalt/concrete map sets
- SSR, baked GI, and physically accurate motion blur are not implemented

## Implementation phases

1. Modular Indian building components and reusable facade materials
2. Vehicle clearcoat, independent wheel pivots, suspension, body roll/pitch
3. Spline road network and lightweight traffic
4. Distance-reduced pedestrian crowd steering
5. Configurable day-night controller and emissive window/sign lights
6. Selective post-processing quality controls; assess optional SSR/motion-blur
7. Browser profile, collision/control regression, and build

## Honest technical limits

- Approximate indirect illumination: hemisphere/environment-style ambient illumination, not baked
  full GI unless lightmaps and probes are supplied
- SSR is not currently implementable with maintained off-the-shelf Three.js compatibility without
  adding a renderer-specific dependency; the existing planar puddle reflector remains the reflection
  solution
- Motion blur uses Three.js `AfterimagePass` as a lightweight speed-adaptive cinematic afterimage
  effect in HIGH only, not a physically accurate velocity-based motion blur

## Phase status

- Modular buildings, approximate vehicle suspension, spline traffic, reduced-frequency pedestrian
  steering, and configurable day/night are integrated as lightweight approximations
- Night sky/fog colors, fill lighting, emissive activation, and limited real street/headlight
  illumination were corrected and browser-verified, including a paused night scene with no console
  errors
- Sourced asphalt/concrete maps are integrated into roads, selected plaster, and sidewalks; AO UV2
  handling and browser verification passed with no JavaScript errors
- Visual audit and model/texture acquisition needs are documented in `VISUAL_AUDIT.md`
- Phase 6: bloom and afterimage passes integrated; SSR remains an explicit future architecture
  limitation
