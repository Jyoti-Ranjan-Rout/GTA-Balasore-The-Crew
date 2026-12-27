# Development Progress

## Current stage

Sourced PBR surfaces — local asphalt/concrete maps are integrated; remaining environment maps and performance tuning are pending.

## Completed

- Vite project scaffold and Three.js dependency
- Cinematic main menu
- BSE-inspired campus environment
- Player movement, jump, sprint, and major-obstacle collision
- Four crew characters and keyboard switching
- Functional enterable taxi with acceleration, steering, braking, and speedometer
- First mission: courtyard meeting and taxi discovery
- Ranipatna progression unlock
- Living pedestrian and locality details
- HUD, wanted placeholder, money, mission, prompt, and minimap

## Verified
- `npm run build` passes successfully
- Vite development server returns HTTP 200
- Browser menu renders with all four crew cards
- New Game transitions into the playable HUD
- Keyboard digit switching updates the active crew in-browser
- On-foot movement and Shift sprint verified with direct browser position testing
- Campus building collision volumes corrected; starting area movement is no longer blocked
- No WebGL shadow warning remains after the shadow-map compatibility fix
- Low, Medium, and High graphics presets implemented
- Procedural road and grass textures, gradient sky, and fog tuning implemented
- Four crew characters now use distinct proportional modular bodies and limb animation
- Smooth pointer-controlled third-person camera orbit implemented
- Browser menu, movement, sprint, switching, mission reward, and graphics preset verified
- 119 supplied BSE photo thumbnails downloaded and inventoried
- Reference key exterior sheet and 28 higher-resolution key views added to the asset pipeline
- Cream/peach multi-storey facades, repeated windows, balcony rails, central courtyard, entrance sign and arch, and parking context added
- Browser courtyard screenshot validation completed
- Third-person controller rewritten: camera-relative movement, normalized input, acceleration/deceleration, smooth turning, and collision-safe world coordinates
- Debug HUD verifies live player position, movement state, speed, input detection, and camera direction
- Browser verified W, S, A, D, Shift sprint, Space jump, and mouse camera rotation
- Cinematic EffectComposer bloom/output pipeline integrated
- HIGH-only 512-pixel campus puddle reflector integrated
- Instanced shrubs and streetlight poles/bulbs implemented
- Emissive vehicle headlights, taillights, and streetlights implemented
- LOW, MEDIUM, and HIGH presets browser-tested at 60 FPS
- Reference interface recreated as functional HTML/CSS glass console
- Reference blue coupe recreated as a modular tapered PBR vehicle
- Vehicle enter/exit, headlights, taillights, wheels, and drivetrain state browser-tested
- Modular Indian building component system integrated for Ranipatna/commercial structures
- Spring/damping vehicle suspension and body roll/pitch integrated
- Spline-following traffic and reduced-frequency pedestrian steering integrated
- Configurable day/night time, pause/resume, and time-speed controls integrated
- Independent LOW/MED/HIGH AI quality controls and HIGH-only afterimage motion effect integrated
- Night sky and fog now transition to dark tones instead of a bright beige horizon
- Added smooth dusk streetlight activation, six actual streetlight point lights, and night-only vehicle spotlights
- Browser verified paused nighttime lighting, no console errors, on-foot movement, and vehicle enter/exit after the lighting update
- Captured before/after paused-night views at the same spawn position; browser FPS varied from roughly 34-59 during checks and is not a target-hardware benchmark
- Added `VISUAL_AUDIT.md` with the current architecture, ten visual weaknesses, missing asset requirements, and staged roadmap
- Downloaded and MD5-verified 1K CC0 albedo, OpenGL normal, roughness, and AO maps for Poly Haven Aerial Asphalt 01 and Rough Concrete
- Integrated local PBR map loading for both road directions, selected plaster, and sidewalks; AO UV2 attributes are ensured after batching
- Browser confirmed all eight local texture requests loaded (cached 304 responses) without JavaScript errors; screenshot shows imported asphalt detail
- Current browser run reported roughly 32-35 FPS and about 1.6K draw calls at its tested viewport; this is not a target-laptop benchmark and needs follow-up profiling

## Known limitations

- World is optimized for a fictional campus/locality rather than exact real-world geography
- Police, complete traffic AI, save/load, and later districts remain for later milestones
- Audio is currently visual/system-only
