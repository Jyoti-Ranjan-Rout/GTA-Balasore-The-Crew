# Reference Visual Analysis

## Sources

- Interface reference: `public/assets/references/interface/interface-reference.png`
- Vehicle reference: `public/assets/references/vehicle/vehicle-reference.png`

Both supplied attachments were accessed and visually inspected.

## Interface reference

- Dimensions: 1280 × 768
- Aspect ratio: 5:3
- Composition: full-screen diagonal red-to-blue atmospheric background with a large centered glass-style rectangular console.
- Main console: inset around 11%–89% horizontally and 14%–88% vertically.
- Border: white/light-blue 1–2 px translucent line with approximately 18–24 px radius.
- Top-left: circular status control and a long red health/energy bar.
- Top-right: three small diamond indicators.
- Right panel: dark translucent card containing three outlined/pill-shaped rows; the center row is highlighted blue.
- Bottom-left: square graph/telemetry card.
- Bottom-center: circular control/radio indicator with a long blue slider.
- Overall palette: deep navy, royal blue, vivid red/orange, white, translucent black, soft cyan.
- Typography: compact geometric/sans-serif text with small letter spacing.
- Decorative effect: soft directional red glow on the left and blue glow on the right, restrained glass blur.

## Interface implementation

The result will recreate the composition with real HTML/CSS UI elements, not a screenshot overlay:

- Full-viewport split atmospheric background.
- Glass console with the reference proportions.
- Functional crew/menu controls.
- Retained graphics preset controls.
- Responsive scale that preserves the 5:3 visual composition.
- Existing New Game / Continue controls remain functional.

## Vehicle reference

- Dimensions: 720 × 405
- Aspect ratio: 16:9
- View: front three-quarter view.
- Visible body: low blue metallic supercar / exotic coupe.
- Roof: low, broad two-part canopy with dark tinted glass.
- Front: wide low nose, swept Y-shaped headlight signatures, angular lower intake, and an aggressive low splitter.
- Hood: strongly sculpted, with an asymmetric/contoured center and body folds flowing toward the windshield.
- Side: low door line, broad front/side shoulder, visible large side intake/opening, and a deep sill.
- Mirrors: compact black/blue mirror on the visible side.
- Wheels: large multi-spoke dark metallic wheels with low-profile tires and black caliper-like details.
- Paint: desaturated metallic blue/violet with bright specular highlights.
- Ground: very low ride height and nearly flat studio floor.

## Conservatively inferred geometry

Visible geometry can be implemented conservatively. Hidden geometry, exact badge identity, rear bumper
shape, engine hood details, door count, interior layout, and rear lamp shape are not visible and will
not be claimed exactly.

The modular temporary model will use:

- Low wedge cabin.
- Large 16:9-style coupe proportions.
- Dark canopy.
- Wide front fascia.
- Angular Y-shaped emissive headlights.
- Large central and side intakes.
- Separate wheel and rim objects.
- Visible blue metallic PBR body paint.
- A low carbon/black splitter and side skirts.

## Browser validation status

- Interface reference and vehicle reference attachments were both accessible and inspected.
- The recreated HTML interface uses a 5:3 glass console composition.
- The blue modular coupe is now visible as a low, wide, metallic vehicle in the exterior gameplay camera.
- Enter/exit interaction is functional.
- The camera, acceleration, speedometer, and wheel pivot state update while driving.
- The visible reference is front-three-quarter. Rear geometry and exact unseen trim remain conservative approximations.
