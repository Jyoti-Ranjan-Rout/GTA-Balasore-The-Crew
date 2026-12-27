import * as THREE from 'three'
import { batchGroupByMaterial } from './BatchOptimizer.js'

function makePaint(hex, metalness = 0.45, roughness = 0.24, clearcoat = 0.95) {
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    metalness,
    roughness,
    clearcoat,
    clearcoatRoughness: 0.08,
  })
}

function makeMat(hex, roughness = 0.65, metalness = 0.15) {
  return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness })
}

function makeEmissive(hex, emissiveHex = hex, intensity = 1.6) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    emissive: emissiveHex,
    emissiveIntensity: intensity,
    roughness: 0.18,
  })
}

function box(parent, size, pos, mat, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat)
  m.position.set(pos[0], pos[1], pos[2])
  m.castShadow = cast
  m.receiveShadow = true
  parent.add(m)
  return m
}

function createAlloyWheel(radius, width, rimHex = 0x20242a, accentHex = 0xcfd6de, spokeCount = 5, hasDisc = true) {
  const pivot = new THREE.Group()
  const tireMat = makeMat(0x16181c, 0.88, 0.05)
  const rimMat = makeMat(rimHex, 0.26, 0.84)
  const accentMat = makeMat(accentHex, 0.18, 0.92)
  const discMat = makeMat(0x9aa2ab, 0.3, 0.88)

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), tireMat)
  tire.rotation.z = Math.PI / 2
  tire.castShadow = true
  pivot.add(tire)

  // Rim barrel
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.66, radius * 0.66, width * 0.92, 20), rimMat)
  barrel.rotation.z = Math.PI / 2
  pivot.add(barrel)

  // Machined multi-spoke faces on both sides
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2
    for (const side of [-1, 1]) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, radius * 0.62, width * 0.14 + 0.03), accentMat)
      spoke.position.set(side * (width * 0.44), Math.cos(a) * radius * 0.3, Math.sin(a) * radius * 0.3)
      spoke.rotation.x = a
      pivot.add(spoke)
    }
  }

  // Center cap
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width + 0.03, 12), rimMat)
  cap.rotation.z = Math.PI / 2
  pivot.add(cap)

  if (hasDisc) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, 0.03, 18), discMat)
    disc.rotation.z = Math.PI / 2
    pivot.add(disc)
  }

  return batchGroupByMaterial(pivot)
}

function buildExtrudedBody(points, width, mat, bevel = 0.08) {
  const shape = new THREE.Shape()
  shape.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1])
  }
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: bevel,
    bevelThickness: bevel,
  })
  geo.center()
  // Align so front (min x in shape) points toward -Z
  geo.rotateY(Math.PI / 2)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function makeGlass() {
  return new THREE.MeshPhysicalMaterial({
    color: 0x1e2c36,
    metalness: 0.15,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  })
}

function makePlateMaterial(text = 'OD 01 AB 1998') {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#eceef0'
  ctx.fillRect(0, 0, 256, 64)
  // Blue IND strip
  ctx.fillStyle = '#1d4d8f'
  ctx.fillRect(0, 0, 28, 64)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 12px Arial'
  ctx.textAlign = 'center'
  ctx.fillText('IND', 14, 46)
  // Plate border & registration text
  ctx.strokeStyle = '#20242a'
  ctx.lineWidth = 4
  ctx.strokeRect(2, 2, 252, 60)
  ctx.fillStyle = '#111418'
  ctx.font = 'bold 28px "Arial Narrow", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 140, 34)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48, metalness: 0.12 })
}

/**
 * Visible 3D vehicle interior cabin seen clearly through semi-transparent tinted glass:
 * dashboard console, infotainment screen, illuminated instrument cluster (linked to ignition!),
 * steering wheel & column, front bucket seats + headrests, rear bench seat + headrests.
 */
function addCabinInterior(g, width, baseY, dashZ, seatZ, rearZ) {
  const dark = makeMat(0x16181d, 0.85, 0.06)
  const leather = makeMat(0x282320, 0.72, 0.04)
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x0a141c,
    emissive: 0x35c9ff,
    emissiveIntensity: 0.0, // Lights up when Ignition ON / Engine Running!
    roughness: 0.25,
  })
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x0d151c,
    emissive: 0x2678b5,
    emissiveIntensity: 0.0,
    roughness: 0.22,
  })

  // Cabin floor tub
  box(g, [width - 0.18, 0.12, Math.abs(rearZ - dashZ) + 0.9], [0, baseY - 0.15, (dashZ + rearZ) * 0.5], dark, false)
  // Dashboard shelf
  box(g, [width - 0.18, 0.34, 0.46], [0, baseY + 0.38, dashZ], dark, false)
  // Instrument cluster behind driver steering wheel (right-hand drive for India!)
  const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.11), dashMat)
  cluster.position.set(0.38, baseY + 0.48, dashZ + 0.24)
  cluster.rotation.x = -0.18
  g.add(cluster)
  // Center infotainment screen
  const infotain = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.16), screenMat)
  infotain.position.set(0, baseY + 0.49, dashZ + 0.24)
  g.add(infotain)
  // Right-hand-drive steering wheel & column (Indian road standard!)
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.28, 8), dark)
  col.rotation.x = Math.PI / 2 - 0.28
  col.position.set(0.38, baseY + 0.42, dashZ + 0.32)
  g.add(col)
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 18), leather)
  wheel.position.set(0.38, baseY + 0.46, dashZ + 0.44)
  wheel.rotation.x = 0.28
  g.add(wheel)

  // Front bucket seats + headrests
  for (const s of [-0.38, 0.38]) {
    box(g, [0.46, 0.14, 0.46], [s, baseY + 0.04, seatZ], leather, false)
    box(g, [0.44, 0.54, 0.12], [s, baseY + 0.34, seatZ + 0.22], leather, false).rotation.x = -0.14
    box(g, [0.22, 0.18, 0.11], [s, baseY + 0.68, seatZ + 0.26], leather, false)
  }
  // Rear bench seat + headrests
  box(g, [width - 0.34, 0.14, 0.48], [0, baseY + 0.06, rearZ], leather, false)
  box(g, [width - 0.34, 0.54, 0.14], [0, baseY + 0.35, rearZ + 0.24], leather, false).rotation.x = -0.12
  for (const hx of [-0.42, 0.42]) {
    box(g, [0.22, 0.16, 0.1], [hx, baseY + 0.67, rearZ + 0.26], leather, false)
  }

  g.userData.dashMat = dashMat
  g.userData.screenMat = screenMat
}

function addExteriorDetails(g, halfW, roofY, handleY, frontDoorZ, rearDoorZ, frontWindZ, rearZ, plateText, exhaustX, exhaustY, handleMat) {
  const dark = makeMat(0x14171c, 0.65, 0.3)
  const chrome = makeMat(0xd4dce4, 0.16, 0.96)
  const hollow = makeMat(0x060708, 0.95, 0.1)
  const reflectRed = makeEmissive(0xb81a14, 0x700c08, 0.35)
  const revWhite = makeEmissive(0xeef2f6, 0xd8e0ea, 0.0)
  const plateMat = makePlateMaterial(plateText)

  // Door handles (front & rear, both sides)
  for (const s of [-1, 1]) {
    for (const dz of [frontDoorZ, rearDoorZ]) {
      box(g, [0.05, 0.045, 0.2], [s * (halfW + 0.015), handleY, dz], handleMat)
    }
  }
  // Twin front windshield wipers
  for (const wx of [-0.28, 0.22]) {
    const wiper = box(g, [0.56, 0.025, 0.03], [wx, handleY + 0.18, frontWindZ - 0.12], dark, false)
    wiper.rotation.z = -0.06
  }
  // Shark-fin roof antenna
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 4), dark)
  fin.scale.set(0.55, 1.0, 1.65)
  fin.position.set(0, roofY + 0.08, rearZ * 0.56)
  g.add(fin)

  // Front & rear real OD 01 Indian number plates (pushed clear of extruded bevel!)
  const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.12), plateMat)
  fPlate.position.set(0, 0.62, -rearZ - 0.11)
  fPlate.rotation.y = Math.PI
  g.add(fPlate)
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.14), plateMat)
  rPlate.position.set(0, 0.88, rearZ + 0.11)
  g.add(rPlate)

  // Rear bumper reflectors & reverse lamp strip
  for (const s of [-1, 1]) {
    box(g, [0.24, 0.06, 0.05], [s * 0.68, 0.52, rearZ + 0.09], reflectRed, false)
    box(g, [0.18, 0.055, 0.05], [s * 0.62, 1.0, rearZ + 0.09], revWhite, false)
  }

  // Real chrome exhaust pipe nozzle with hollow dark bore!
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 12), chrome)
  pipe.rotation.x = Math.PI / 2
  pipe.position.set(exhaustX, exhaustY, rearZ + 0.02)
  g.add(pipe)
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.045, 10), hollow)
  bore.position.set(exhaustX, exhaustY, rearZ + 0.195)
  g.add(bore)

  g.userData.reverseMat = revWhite
  g.userData.exhaustTips = [new THREE.Vector3(exhaustX, exhaustY, rearZ + 0.22)]
}

function addSUVWheels(g, halfTrack, frontZ, rearZ, radius, width, rimHex, accentHex, spokes = 5) {
  const wheels = []
  const caliperMat = makeMat(0x525860, 0.4, 0.65)
  for (const [x, z, isFront] of [
    [-halfTrack, frontZ, true],
    [halfTrack, frontZ, true],
    [-halfTrack, rearZ, false],
    [halfTrack, rearZ, false],
  ]) {
    const pivot = createAlloyWheel(radius, width, rimHex, accentHex, spokes, true)
    pivot.position.set(x, radius, z)
    g.add(pivot)
    // Stationary brake caliper peeking through wheel spokes
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.11), caliperMat)
    cal.position.set(x * 0.94, radius + 0.02, z + (isFront ? 0.16 : -0.16))
    g.add(cal)
    wheels.push({ pivot, front: isFront, baseRotY: 0 })
  }
  return wheels
}

function addSideMirrors(g, width, y, z, mat) {
  for (const s of [-1, 1]) {
    box(g, [0.16, 0.06, 0.08], [s * (width / 2 + 0.06), y - 0.02, z], mat)
    box(g, [0.22, 0.13, 0.16], [s * (width / 2 + 0.16), y, z + 0.02], mat)
  }
}

function addWheelArches(g, halfW, frontZ, rearZ, radius, mat) {
  for (const s of [-1, 1]) {
    for (const z of [frontZ, rearZ]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.09, 0.06, 6, 16, Math.PI), mat)
      arch.rotation.y = Math.PI / 2
      arch.position.set(s * (halfW - 0.01), radius + 0.02, z)
      g.add(arch)
    }
  }
}

/**
 * 1. Mahindra XUV 7XO — Pearl white SUV, black floating roof, bold vertical-slat grille,
 *    twin C-shaped DRL headlights, silver skid plate, dual-tone 5-spoke alloys.
 */
export function createXUV7XO() {
  const g = new THREE.Group()
  const white = makePaint(0xf0f2f4, 0.35, 0.22, 0.95)
  const black = makePaint(0x14171c, 0.45, 0.24, 0.9)
  const cladding = makeMat(0x1d2025, 0.78, 0.12)
  const silver = makeMat(0xbec6ce, 0.32, 0.85)
  const glass = makeGlass()
  const drl = makeEmissive(0xeef6ff, 0xd8eeff, 1.5)
  const tail = makeEmissive(0xd82018, 0xc41410, 1.6)

  const body = buildExtrudedBody([
    [-2.28, 0.48], [-2.28, 1.08], [-1.35, 1.18], [-0.72, 1.72],
    [1.68, 1.72], [2.16, 1.24], [2.26, 0.48],
  ], 1.78, white, 0.08)
  body.position.y = 1.14
  g.add(body)

  addCabinInterior(g, 1.68, 0.92, -0.58, 0.08, 1.05)

  // Gloss black floating roof & semi-transparent tinted greenhouse
  box(g, [1.66, 0.09, 2.52], [0, 1.80, 0.48], black)
  box(g, [1.86, 0.44, 2.42], [0, 1.46, 0.42], glass, false)
  box(g, [1.62, 0.44, 0.68], [0, 1.45, -0.92], glass, false).rotation.x = 0.72
  box(g, [1.58, 0.42, 0.56], [0, 1.44, 1.84], glass, false).rotation.x = -0.58

  // Lower black cladding + silver front/rear skid plates
  box(g, [1.96, 0.18, 4.46], [0, 0.46, 0], cladding)
  box(g, [1.18, 0.16, 0.18], [0, 0.42, -2.32], silver)
  box(g, [1.18, 0.14, 0.16], [0, 0.44, 2.30], silver)

  // Signature vertical-slat black grille + chrome emblem
  box(g, [1.16, 0.34, 0.1], [0, 0.96, -2.31], cladding)
  for (let i = -3; i <= 3; i++) {
    box(g, [0.04, 0.28, 0.04], [i * 0.14, 0.96, -2.36], i === 0 ? silver : black)
  }
  box(g, [0.16, 0.16, 0.05], [0, 0.96, -2.37], silver)

  // Twin C-shaped LED DRLs + headlights
  for (const s of [-1, 1]) {
    box(g, [0.38, 0.14, 0.08], [s * 0.74, 1.0, -2.31], drl)
    box(g, [0.06, 0.34, 0.08], [s * 0.9, 0.88, -2.30], drl)
    box(g, [0.24, 0.06, 0.08], [s * 0.78, 0.72, -2.30], drl)
    box(g, [0.44, 0.14, 0.08], [s * 0.68, 1.08, 2.29], tail)
  }
  box(g, [1.0, 0.06, 0.08], [0, 1.08, 2.29], tail)
  addExteriorDetails(g, 0.96, 1.85, 1.08, -0.05, 0.92, -0.95, 2.29, 'OD 01 AX 0700', 0.56, 0.38, silver)
  addSideMirrors(g, 1.88, 1.24, -0.78, black)
  addWheelArches(g, 0.96, -1.36, 1.38, 0.42, cladding)
  g.userData.wheels = addSUVWheels(g, 0.91, -1.36, 1.38, 0.42, 0.26, 0x1a1e24, 0xd4dbe2, 5)
  g.userData.headlightMat = drl
  g.userData.taillightMat = tail
  return g
}

/**
 * 2. Mahindra Scorpio-N — Pearl white tall ladder-frame SUV, upright silhouette,
 *    silver-slat grille, roof rails, C-shaped fog bezels, side steps.
 */
export function createScorpioN() {
  const g = new THREE.Group()
  const white = makePaint(0xeeeff2, 0.32, 0.24, 0.92)
  const cladding = makeMat(0x1b1e23, 0.78, 0.14)
  const chrome = makeMat(0xd4dce4, 0.18, 0.95)
  const glass = makeGlass()
  const head = makeEmissive(0xfff5dc, 0xffecc0, 1.45)
  const tail = makeEmissive(0xcc1e18, 0xb81410, 1.55)

  const body = buildExtrudedBody([
    [-2.2, 0.56], [-2.2, 1.18], [-1.18, 1.24], [-0.72, 1.88],
    [1.92, 1.88], [2.18, 1.28], [2.2, 0.56],
  ], 1.84, white, 0.07)
  body.position.y = 1.22
  g.add(body)

  addCabinInterior(g, 1.72, 0.98, -0.52, 0.12, 1.08)

  // Tall upright semi-transparent greenhouse + chrome beltline
  box(g, [1.9, 0.48, 2.58], [0, 1.56, 0.56], glass, false)
  box(g, [1.66, 0.48, 0.56], [0, 1.56, -0.84], glass, false).rotation.x = 0.62
  box(g, [1.66, 0.46, 0.22], [0, 1.56, 2.04], glass, false).rotation.x = -0.32

  // Roof rails + side step running boards
  for (const s of [-1, 1]) {
    box(g, [0.08, 0.1, 2.2], [s * 0.78, 1.98, 0.58], cladding)
    box(g, [0.22, 0.08, 2.1], [s * 0.99, 0.44, 0.0], cladding)
    box(g, [0.2, 0.04, 2.0], [s * 1.0, 0.48, 0.0], chrome)
  }

  // Signature upright 6-slat chrome grille
  box(g, [1.22, 0.36, 0.12], [0, 1.06, -2.24], cladding)
  for (let i = -3; i <= 3; i++) {
    box(g, [0.05, 0.3, 0.05], [i * 0.16, 1.06, -2.3], chrome)
  }
  box(g, [1.18, 0.16, 0.16], [0, 0.5, -2.24], chrome)

  for (const s of [-1, 1]) {
    box(g, [0.36, 0.18, 0.1], [s * 0.76, 1.08, -2.24], head)
    box(g, [0.28, 0.18, 0.1], [s * 0.76, 0.72, -2.23], chrome)
    box(g, [0.2, 0.52, 0.1], [s * 0.86, 1.18, 2.22], tail)
  }
  // Rear skid plate, chrome tailgate bar, wiper & real chrome exhaust pipe!
  box(g, [1.28, 0.14, 0.14], [0, 0.50, 2.29], chrome)
  box(g, [0.76, 0.055, 0.06], [0, 1.18, 2.31], chrome)
  box(g, [0.46, 0.045, 0.05], [0.06, 1.44, 2.21], cladding)
  addExteriorDetails(g, 0.98, 1.93, 1.14, -0.02, 0.94, -0.92, 2.24, 'OD 01 SN 1998', 0.58, 0.42, chrome)

  addSideMirrors(g, 1.92, 1.32, -0.72, white)
  addWheelArches(g, 0.98, -1.34, 1.36, 0.44, cladding)
  g.userData.wheels = addSUVWheels(g, 0.94, -1.34, 1.36, 0.44, 0.27, 0x22262c, 0xc8d0d8, 5)
  g.userData.headlightMat = head
  g.userData.taillightMat = tail
  return g
}

/**
 * 3. Toyota Innova Crysta — Attitude Black premium MPV, long sweeping roofline,
 *    wide trapezoidal chrome-slat grille, sharp swept headlamps, gunmetal alloys.
 */
export function createInnovaCrysta() {
  const g = new THREE.Group()
  const black = makePaint(0x13161b, 0.62, 0.18, 1.0)
  const chrome = makeMat(0xd6dde5, 0.16, 0.95)
  const darkTrim = makeMat(0x1c2026, 0.68, 0.2)
  const glass = makeGlass()
  const head = makeEmissive(0xf6fbff, 0xe4f1ff, 1.45)
  const tail = makeEmissive(0xd0221a, 0xb81410, 1.55)

  const body = buildExtrudedBody([
    [-2.35, 0.42], [-2.35, 0.94], [-1.36, 1.08], [-0.52, 1.72],
    [1.86, 1.72], [2.30, 1.12], [2.34, 0.44],
  ], 1.72, black, 0.08)
  body.position.y = 1.09
  g.add(body)

  addCabinInterior(g, 1.62, 0.9, -0.5, 0.14, 1.16)

  // Long sweeping semi-transparent greenhouse + chrome window belt
  box(g, [1.78, 0.46, 2.75], [0, 1.44, 0.56], glass, false)
  box(g, [1.62, 0.46, 0.78], [0, 1.42, -0.92], glass, false).rotation.x = 0.78
  box(g, [1.58, 0.42, 0.42], [0, 1.44, 2.02], glass, false).rotation.x = -0.45

  // Wide trapezoidal chrome-slat grille
  box(g, [1.14, 0.42, 0.12], [0, 0.76, -2.38], darkTrim)
  for (let i = 0; i < 3; i++) {
    box(g, [1.06, 0.055, 0.05], [0, 0.88 - i * 0.12, -2.44], chrome)
  }
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12), chrome)
  badge.rotation.x = Math.PI / 2
  badge.position.set(0, 0.88, -2.45)
  g.add(badge)

  for (const s of [-1, 1]) {
    box(g, [0.46, 0.16, 0.1], [s * 0.68, 0.94, -2.36], head)
    box(g, [0.24, 0.12, 0.08], [s * 0.72, 0.56, -2.36], chrome)
    box(g, [0.42, 0.2, 0.1], [s * 0.66, 0.98, 2.34], tail)
  }
  addExteriorDetails(g, 0.92, 1.80, 1.06, -0.04, 0.96, -0.94, 2.36, 'OD 01 IC 2400', 0.52, 0.36, chrome)
  addSideMirrors(g, 1.82, 1.16, -0.82, black)
  g.userData.wheels = addSUVWheels(g, 0.88, -1.42, 1.42, 0.39, 0.24, 0x3a4048, 0xb8c0c8, 10)
  g.userData.headlightMat = head
  g.userData.taillightMat = tail
  return g
}

/**
 * 4. Toyota Fortuner Legender — Dual-tone white/black flagship SUV, split aggressive
 *    lower trapezoid grille, quad-LED headlights, signature amber lower corner bars.
 */
export function createFortunerLegender() {
  const g = new THREE.Group()
  const white = makePaint(0xf2f4f6, 0.34, 0.2, 0.96)
  const black = makePaint(0x12151a, 0.52, 0.2, 0.95)
  const cladding = makeMat(0x191c22, 0.76, 0.15)
  const chrome = makeMat(0xd6dde4, 0.18, 0.95)
  const glass = makeGlass()
  const head = makeEmissive(0xf6fbff, 0xe8f4ff, 1.6)
  const amber = makeEmissive(0xffaa1d, 0xff8c00, 1.8)
  const tail = makeEmissive(0xd82018, 0xc41410, 1.6)

  const body = buildExtrudedBody([
    [-2.32, 0.54], [-2.32, 1.18], [-1.26, 1.24], [-0.74, 1.86],
    [1.82, 1.86], [2.26, 1.26], [2.30, 0.54],
  ], 1.84, white, 0.08)
  body.position.y = 1.22
  g.add(body)

  addCabinInterior(g, 1.74, 0.98, -0.54, 0.14, 1.1)

  // Signature blacked-out roof & semi-transparent pillars
  box(g, [1.74, 0.11, 2.58], [0, 1.92, 0.52], black)
  box(g, [1.9, 0.48, 2.48], [0, 1.54, 0.48], glass, false)
  box(g, [1.66, 0.48, 0.68], [0, 1.54, -0.88], glass, false).rotation.x = 0.68
  box(g, [1.62, 0.44, 0.44], [0, 1.54, 1.96], glass, false).rotation.x = -0.45

  // Aggressive split Legender black front grille
  box(g, [0.96, 0.16, 0.12], [0, 1.06, -2.35], black)
  box(g, [1.38, 0.34, 0.12], [0, 0.66, -2.35], black)
  box(g, [0.84, 0.1, 0.14], [0, 0.44, -2.35], chrome)

  for (const s of [-1, 1]) {
    box(g, [0.46, 0.13, 0.1], [s * 0.72, 1.08, -2.35], head)
    box(g, [0.38, 0.07, 0.1], [s * 0.72, 0.52, -2.35], amber)
    box(g, [0.16, 0.16, 0.08], [s * 0.78, 0.78, -2.34], head)
    box(g, [0.22, 0.08, 2.15], [s * 1.0, 0.44, 0.04], cladding)
    box(g, [0.46, 0.16, 0.1], [s * 0.66, 1.18, 2.32], tail)
  }
  addExteriorDetails(g, 0.99, 1.97, 1.15, -0.02, 0.96, -0.94, 2.33, 'OD 01 FL 0001', 0.6, 0.42, chrome)
  addSideMirrors(g, 1.94, 1.32, -0.78, white)
  addWheelArches(g, 0.99, -1.38, 1.38, 0.45, cladding)
  g.userData.wheels = addSUVWheels(g, 0.94, -1.38, 1.38, 0.45, 0.28, 0x1a1d22, 0xd4dbe2, 6)
  g.userData.headlightMat = head
  g.userData.taillightMat = tail
  return g
}

/**
 * 5. Range Rover Velar — Sleek white luxury SUV, floating gloss black roof,
 *    clamshell hood, dark mesh grille, slim matrix LED headlamps, side vent blade.
 */
export function createRangeRoverVelar() {
  const g = new THREE.Group()
  const white = makePaint(0xf1f3f5, 0.36, 0.18, 1.0)
  const black = makePaint(0x111419, 0.55, 0.18, 0.98)
  const meshDark = makeMat(0x1c2026, 0.52, 0.5)
  const glass = makeGlass()
  const head = makeEmissive(0xf6faff, 0xdceeff, 1.5)
  const tail = makeEmissive(0xd02018, 0xbb1410, 1.65)

  const body = buildExtrudedBody([
    [-2.34, 0.48], [-2.34, 1.06], [-1.36, 1.12], [-0.66, 1.66],
    [1.76, 1.64], [2.26, 1.14], [2.32, 0.48],
  ], 1.88, white, 0.1)
  body.position.y = 1.10
  g.add(body)

  addCabinInterior(g, 1.76, 0.88, -0.56, 0.1, 1.08)

  // Floating gloss black roof & flush wraparound transparent glass
  box(g, [1.74, 0.1, 2.58], [0, 1.72, 0.52], black)
  box(g, [1.96, 0.42, 2.52], [0, 1.40, 0.5], glass, false)
  box(g, [1.7, 0.42, 0.72], [0, 1.38, -0.84], glass, false).rotation.x = 0.76
  box(g, [1.66, 0.38, 0.52], [0, 1.38, 1.9], glass, false).rotation.x = -0.58

  // Signature dark mesh honeycomb grille & lower trim blade
  box(g, [1.14, 0.28, 0.1], [0, 0.96, -2.38], meshDark)
  box(g, [1.78, 0.12, 0.12], [0, 0.44, -2.36], black)
  for (const s of [-1, 1]) {
    box(g, [0.46, 0.11, 0.1], [s * 0.76, 1.0, -2.37], head)
    box(g, [0.05, 0.08, 0.85], [s * 0.99, 0.98, -0.86], black)
    box(g, [0.46, 0.09, 0.1], [s * 0.74, 1.04, 2.34], tail)
  }
  box(g, [1.86, 0.08, 0.1], [0, 1.04, 2.34], black)
  addExteriorDetails(g, 0.99, 1.77, 1.06, -0.02, 0.94, -0.92, 2.35, 'OD 01 RR 0007', -0.58, 0.38, black)
  addSideMirrors(g, 1.96, 1.18, -0.78, black)
  g.userData.wheels = addSUVWheels(g, 0.96, -1.42, 1.44, 0.44, 0.27, 0x383d45, 0x565c66, 5)
  g.userData.headlightMat = head
  g.userData.taillightMat = tail
  return g
}

/**
 * 6. Royal Enfield Meteor 350 — Gloss black/gold cruiser motorcycle:
 *    tall clear touring windscreen, round chrome LED headlight, teardrop black/gold tank,
 *    stepped seat + pillion backrest, finned air-cooled engine, long chrome exhaust,
 *    dual rear shocks, drilled brake discs, steering fork/handlebar pivot.
 */
export function createMeteor350() {
  const g = new THREE.Group()
  const glossBlack = makePaint(0x111317, 0.6, 0.16, 1.0)
  const gold = makeMat(0xcfa144, 0.28, 0.82)
  const chrome = makeMat(0xdce2e8, 0.12, 0.96)
  const matte = makeMat(0x22252b, 0.72, 0.35)
  const seatMat = makeMat(0x181a1e, 0.84, 0.04)
  const screenMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2eef8, roughness: 0.06, metalness: 0.05, transparent: true, opacity: 0.42, clearcoat: 1.0,
  })
  const head = makeEmissive(0xfff5dc, 0xffedb8, 1.8)
  const tail = makeEmissive(0xd82018, 0xc41410, 1.6)

  // Rear wheel (fixed to swingarm)
  const rearWheel = createAlloyWheel(0.34, 0.14, 0x16191e, 0x8d959e, 10, true)
  rearWheel.position.set(0, 0.34, 0.72)
  g.add(rearWheel)

  // Steerable front assembly (fork, fender, wheel, round headlight, windscreen, handlebars, mirrors)
  const frontFork = new THREE.Group()
  frontFork.position.set(0, 0.88, -0.46)
  const frontWheel = createAlloyWheel(0.34, 0.12, 0x16191e, 0x8d959e, 10, true)
  frontWheel.position.set(0, -0.54, -0.26)
  frontFork.add(frontWheel)

  for (const s of [-0.095, 0.095]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.76, 10), chrome)
    tube.position.set(s, -0.22, -0.14)
    tube.rotation.x = 0.38
    frontFork.add(tube)
  }
  // Round chrome LED headlight
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.14, 16), chrome)
  housing.rotation.x = Math.PI / 2
  housing.position.set(0, 0.04, -0.24)
  frontFork.add(housing)
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.095, 16), head)
  lens.position.set(0, 0.04, -0.315)
  lens.rotation.y = Math.PI
  frontFork.add(lens)

  // Signature clear tall touring windscreen!
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.03), screenMat)
  screen.position.set(0, 0.34, -0.22)
  screen.rotation.x = -0.28
  frontFork.add(screen)

  // Wide cruiser handlebars + chrome round mirrors
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.76, 8), chrome)
  bar.rotation.z = Math.PI / 2
  bar.position.set(0, 0.18, 0.06)
  frontFork.add(bar)
  for (const s of [-1, 1]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), chrome)
    stem.position.set(s * 0.32, 0.28, 0.06)
    stem.rotation.z = -s * 0.22
    frontFork.add(stem)
    const mirror = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 12), chrome)
    mirror.rotation.x = Math.PI / 2
    mirror.position.set(s * 0.35, 0.35, 0.06)
    frontFork.add(mirror)
  }
  g.add(frontFork)

  // Frame cradle + finned 350cc engine block
  box(g, [0.22, 0.36, 0.56], [0, 0.48, -0.02], matte)
  for (let i = 0; i < 6; i++) {
    box(g, [0.3, 0.02, 0.28], [0, 0.42 + i * 0.04, -0.08], matte)
  }
  // Long signature chrome cruiser exhaust on right side
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 1.38, 12), chrome)
  exhaust.rotation.x = Math.PI / 2
  exhaust.position.set(0.24, 0.32, 0.36)
  g.add(exhaust)

  // Teardrop gloss black tank with gold pinstripe
  const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.36, 6, 14), glossBlack)
  tank.rotation.x = Math.PI / 2 - 0.18
  tank.scale.set(1.0, 1.0, 0.85)
  tank.position.set(0, 0.82, -0.14)
  tank.castShadow = true
  g.add(tank)
  box(g, [0.34, 0.022, 0.42], [0, 0.81, -0.14], gold)

  // Low stepped cruiser seat + signature pillion backrest!
  box(g, [0.3, 0.12, 0.46], [0, 0.66, 0.24], seatMat)
  box(g, [0.26, 0.1, 0.34], [0, 0.74, 0.64], seatMat)
  box(g, [0.22, 0.24, 0.08], [0, 0.94, 0.84], seatMat)
  box(g, [0.04, 0.24, 0.04], [-0.08, 0.82, 0.84], chrome)
  box(g, [0.04, 0.24, 0.04], [0.08, 0.82, 0.84], chrome)

  // Dual rear shock absorbers + rear fender + taillight
  for (const s of [-0.14, 0.14]) {
    const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.38, 8), chrome)
    shock.position.set(s, 0.52, 0.64)
    shock.rotation.x = -0.35
    g.add(shock)
  }
  box(g, [0.18, 0.14, 0.38], [0, 0.62, 0.84], glossBlack)
  box(g, [0.1, 0.08, 0.06], [0, 0.62, 1.04], tail)

  g.userData.wheels = [
    { pivot: frontWheel, front: false, baseRotY: 0 },
    { pivot: rearWheel, front: false, baseRotY: 0 },
  ]
  g.userData.frontFork = frontFork
  g.userData.headlightMat = head
  g.userData.taillightMat = tail
  g.userData.exhaustTips = [new THREE.Vector3(0.24, 0.32, 1.07)]
  return g
}

/**
 * 7. TVS NTORQ 125 Race XP — Red/Black/Silver sporty scooter:
 *    sharp angular red front apron, T-shaped LED DRL headlight, black handlebar cowl,
 *    silver step-through floorboard, red 12" alloy wheels, upswept black race muffler.
 */
export function createNTorq125() {
  const g = new THREE.Group()
  const red = makePaint(0xc81e1c, 0.45, 0.22, 0.95)
  const black = makePaint(0x16191e, 0.32, 0.38, 0.72)
  const silver = makeMat(0xc8cdd4, 0.36, 0.78)
  const seatMat = makeMat(0x191b1f, 0.86, 0.04)
  const drl = makeEmissive(0xf2f8ff, 0xd8eeff, 1.75)
  const amber = makeEmissive(0xffa51c, 0xff8c00, 1.5)
  const tail = makeEmissive(0xd82018, 0xc41410, 1.6)

  const rearWheel = createAlloyWheel(0.25, 0.12, 0xa81616, 0xc81e1c, 6, false)
  rearWheel.position.set(0, 0.25, 0.62)
  g.add(rearWheel)

  // Steerable front apron fork + wheel + handlebar cowl
  const frontFork = new THREE.Group()
  frontFork.position.set(0, 0.72, -0.44)
  const frontWheel = createAlloyWheel(0.25, 0.11, 0xa81616, 0xc81e1c, 6, true)
  frontWheel.position.set(0, -0.47, -0.22)
  frontFork.add(frontWheel)

  // Black handlebar cowl + amber indicators
  box(g, [0.01, 0.01, 0.01], [0, 0, 0], black) // keep bounding ref
  box(frontFork, [0.32, 0.16, 0.24], [0, 0.32, -0.04], black)
  for (const s of [-1, 1]) {
    box(frontFork, [0.22, 0.04, 0.04], [s * 0.24, 0.31, 0.0], black)
    box(frontFork, [0.08, 0.045, 0.05], [s * 0.12, 0.31, -0.16], amber)
  }
  g.add(frontFork)

  // Sharp angular red front apron + T-shaped LED DRL headlight
  box(g, [0.44, 0.56, 0.26], [0, 0.62, -0.48], red).rotation.x = -0.24
  box(g, [0.24, 0.2, 0.08], [0, 0.58, -0.62], black)
  box(g, [0.2, 0.045, 0.05], [0, 0.64, -0.66], drl)
  box(g, [0.045, 0.14, 0.05], [0, 0.56, -0.66], drl)
  // Front mudguard
  box(g, [0.18, 0.08, 0.34], [0, 0.44, -0.66], silver)

  // Silver step-through floorboard
  box(g, [0.42, 0.1, 0.56], [0, 0.26, -0.08], silver)
  box(g, [0.42, 0.38, 0.22], [0, 0.46, 0.22], silver)

  // Sculpted black/red rear side panels + wide seat
  box(g, [0.44, 0.34, 0.72], [0, 0.58, 0.54], red)
  box(g, [0.4, 0.16, 0.66], [0, 0.76, 0.46], seatMat)
  box(g, [0.2, 0.1, 0.08], [0, 0.66, 0.9], tail)

  // Upswept black sporty exhaust muffler
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.56, 10), black)
  muffler.rotation.x = Math.PI / 2 - 0.28
  muffler.position.set(0.24, 0.36, 0.66)
  g.add(muffler)

  g.userData.wheels = [
    { pivot: frontWheel, front: false, baseRotY: 0 },
    { pivot: rearWheel, front: false, baseRotY: 0 },
  ]
  g.userData.frontFork = frontFork
  g.userData.headlightMat = drl
  g.userData.taillightMat = tail
  g.userData.exhaustTips = [new THREE.Vector3(0.24, 0.44, 0.96)]
  return g
}

function batchStaticVehicleParts(g) {
  const dynamicRoots = new Set()
  if (g.userData.wheels) g.userData.wheels.forEach((w) => w.pivot && dynamicRoots.add(w.pivot))
  if (g.userData.frontFork) dynamicRoots.add(g.userData.frontFork)
  g.traverse((o) => {
    if (o.isMesh) {
      let cur = o
      while (cur && cur !== g) {
        if (dynamicRoots.has(cur)) { o.userData.noBatch = true; break }
        cur = cur.parent
      }
    }
  })
  return batchGroupByMaterial(g)
}

export function createVehicleById(id) {
  let g = null
  switch (id) {
    case 'xuv_7xo': g = createXUV7XO(); break
    case 'scorpio_n': g = createScorpioN(); break
    case 'innova_crysta': g = createInnovaCrysta(); break
    case 'fortuner_legender': g = createFortunerLegender(); break
    case 'range_rover_velar': g = createRangeRoverVelar(); break
    case 're_meteor_350': g = createMeteor350(); break
    case 'tvs_ntorq_125': g = createNTorq125(); break
    default: return null
  }
  return batchStaticVehicleParts(g)
}
