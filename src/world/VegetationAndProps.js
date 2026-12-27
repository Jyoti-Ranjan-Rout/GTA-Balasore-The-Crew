import * as THREE from 'three'

function seeded(seed = 421) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/**
 * Builds a realistic branching tropical mango/neem tree using tapered trunk cylinders,
 * forked primary limbs, and layered alpha-cutout leaf cards (NO spheres or icosahedrons).
 */
export function createMangoTree(mats, seed = 10, scale = 1.0) {
  const rand = seeded(seed)
  const g = new THREE.Group()
  g.scale.setScalar(scale)

  // Tapered main trunk
  const trunkH = 3.2 + rand() * 1.1
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.44, trunkH, 9),
    mats.bark,
  )
  trunk.position.y = trunkH / 2
  trunk.rotation.z = (rand() - 0.5) * 0.08
  trunk.castShadow = true
  trunk.receiveShadow = true
  g.add(trunk)

  // Root buttress flares at ground contact
  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2 + rand() * 0.4
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 6), mats.bark)
    root.position.set(Math.cos(a) * 0.34, 0.28, Math.sin(a) * 0.34)
    root.rotation.z = -Math.cos(a) * 0.55
    root.rotation.x = Math.sin(a) * 0.55
    g.add(root)
  }

  // Forked primary branches + foliage cluster cards
  const branchCount = 5
  const canopyCenters = [new THREE.Vector3(0, trunkH + 2.5, 0)]
  for (let b = 0; b < branchCount; b++) {
    const a = (b / branchCount) * Math.PI * 2 + rand() * 0.5
    const tilt = 0.58 + rand() * 0.38
    const len = 2.4 + rand() * 1.2
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, len, 7), mats.bark)
    const bx = Math.cos(a) * Math.sin(tilt) * (len * 0.5)
    const by = trunkH - 0.35 + Math.cos(tilt) * (len * 0.5)
    const bz = Math.sin(a) * Math.sin(tilt) * (len * 0.5)
    branch.position.set(bx, by, bz)
    branch.rotation.z = -Math.cos(a) * tilt
    branch.rotation.x = Math.sin(a) * tilt
    branch.castShadow = true
    g.add(branch)

    canopyCenters.push(new THREE.Vector3(
      Math.cos(a) * Math.sin(tilt) * len * 0.95,
      trunkH - 0.25 + Math.cos(tilt) * len * 0.95 + 0.5,
      Math.sin(a) * Math.sin(tilt) * len * 0.95,
    ))
  }

  // Layered crossed alpha-cutout leaf cards around each branch tip
  const cardGeo = new THREE.PlaneGeometry(3.2, 2.8)
  for (const center of canopyCenters) {
    const clusterCards = 5
    for (let k = 0; k < clusterCards; k++) {
      const m = new THREE.Mesh(cardGeo, mats.leafMango)
      m.position.set(
        center.x + (rand() - 0.5) * 1.6,
        center.y + (rand() - 0.5) * 1.15,
        center.z + (rand() - 0.5) * 1.6,
      )
      m.rotation.set(
        (rand() - 0.5) * 0.85,
        (k / clusterCards) * Math.PI + rand() * 0.4,
        (rand() - 0.5) * 0.4,
      )
      const s = 0.78 + rand() * 0.45
      m.scale.setScalar(s)
      m.castShadow = true
      m.receiveShadow = true
      g.add(m)
    }
  }

  return g
}

/**
 * Coastal Odisha Coconut Palm with curved segmented trunk and arched alpha-cutout fronds.
 */
export function createCoconutPalm(mats, seed = 20, scale = 1.0) {
  const rand = seeded(seed)
  const g = new THREE.Group()
  g.scale.setScalar(scale)

  const segments = 9
  const totalH = 9.2 + rand() * 2.4
  const segH = totalH / segments
  const leanX = (rand() - 0.5) * 1.8
  const leanZ = (rand() - 0.5) * 1.8

  let px = 0
  let py = 0
  let pz = 0
  for (let i = 0; i < segments; i++) {
    const t = i / segments
    const rBot = 0.28 * (1 - t * 0.42)
    const rTop = 0.28 * (1 - ((i + 1) / segments) * 0.42)
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH * 1.08, 7), mats.bark)
    const nx = leanX * t * t
    const nz = leanZ * t * t
    seg.position.set(nx, py + segH / 2, nz)
    seg.rotation.z = -(nx - px) / segH
    seg.rotation.x = (nz - pz) / segH
    seg.castShadow = true
    g.add(seg)
    px = nx
    py += segH
    pz = nz
  }

  // Crown of arched palm fronds
  const frondGeo = new THREE.PlaneGeometry(1.55, 4.6, 1, 5)
  const posAttr = frondGeo.attributes.position
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i)
    const t = (y + 2.3) / 4.6
    // Bend frond downward smoothly into relaxed coastal palm arc
    posAttr.setZ(i, -t * t * 2.15)
  }
  frondGeo.computeVertexNormals()
  frondGeo.translate(0, 2.3, 0)

  const frondCount = 9
  for (let f = 0; f < frondCount; f++) {
    const yaw = (f / frondCount) * Math.PI * 2 + rand() * 0.25
    const pivot = new THREE.Group()
    pivot.position.set(px, py - 0.1, pz)
    pivot.rotation.y = yaw
    const frond = new THREE.Mesh(frondGeo, mats.palmFrond)
    frond.rotation.x = 1.08 + (f % 3) * 0.26
    frond.castShadow = true
    pivot.add(frond)
    g.add(pivot)
  }

  return g
}

/**
 * Natural crossed foliage cards for roadside shrubs/bushes (replaces icosahedrons!).
 */
export function buildInstancedFoliage(scene, mats, maxCount = 140) {
  const geo = new THREE.PlaneGeometry(1.6, 1.35)
  geo.translate(0, 0.58, 0)
  // Build two crossed quads merged into one buffer so each instance reads full 3D volume
  const pos = geo.attributes.position.array
  const uv = geo.attributes.uv.array
  const norm = geo.attributes.normal.array
  const idx = geo.index.array

  const countV = pos.length / 3
  const mergedPos = new Float32Array(pos.length * 2)
  const mergedUv = new Float32Array(uv.length * 2)
  const mergedNorm = new Float32Array(norm.length * 2)
  const mergedIdx = new Uint16Array(idx.length * 2)

  mergedPos.set(pos, 0)
  mergedUv.set(uv, 0)
  mergedNorm.set(norm, 0)
  mergedIdx.set(idx, 0)

  for (let i = 0; i < countV; i++) {
    const x = pos[i * 3]
    const y = pos[i * 3 + 1]
    const z = pos[i * 3 + 2]
    // Rotate second quad 90 deg around Y
    mergedPos[(countV + i) * 3] = z
    mergedPos[(countV + i) * 3 + 1] = y
    mergedPos[(countV + i) * 3 + 2] = -x
    mergedUv[(countV + i) * 2] = uv[i * 2]
    mergedUv[(countV + i) * 2 + 1] = uv[i * 2 + 1]
    mergedNorm[(countV + i) * 3] = norm[i * 3 + 2]
    mergedNorm[(countV + i) * 3 + 1] = norm[i * 3 + 1]
    mergedNorm[(countV + i) * 3 + 2] = -norm[i * 3]
  }
  for (let i = 0; i < idx.length; i++) {
    mergedIdx[idx.length + i] = idx[i] + countV
  }
  const crossGeo = new THREE.BufferGeometry()
  crossGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3))
  crossGeo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2))
  crossGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3))
  crossGeo.setIndex(new THREE.BufferAttribute(mergedIdx, 1))

  const mesh = new THREE.InstancedMesh(crossGeo, mats.leafShrub, maxCount)
  mesh.castShadow = false
  mesh.receiveShadow = true

  const rand = seeded(731)
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  for (let i = 0; i < maxCount; i++) {
    const side = i % 2 === 0 ? -1 : 1
    // Place clusters naturally along roadside verges and outer campus fields
    const band = rand()
    const x = band < 0.45
      ? side * (13.5 + rand() * 8)
      : side * (36 + rand() * 90)
    const z = 40 - rand() * 340
    // Keep clear of road cross at z = -145 and entrance gate apron
    if (Math.abs(z + 145) < 10 || (Math.abs(x) < 25 && z < -100 && z > -130)) {
      dummy.position.set(side * 65, 0, -40 - rand() * 180)
    } else {
      dummy.position.set(x, 0, z)
    }
    dummy.rotation.y = rand() * Math.PI * 2
    const s = 0.65 + rand() * 1.15
    dummy.scale.set(s, s * (0.75 + rand() * 0.45), s)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    color.setHSL(0.24 + (rand() - 0.5) * 0.05, 0.34 + rand() * 0.14, 0.46 + rand() * 0.16)
    mesh.setColorAt(i, color)
  }
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  scene.add(mesh)
  return mesh
}

/**
 * Realistic curved cantilevered streetlights with concrete plinth, steel bracket,
 * luminaire hood, and night-responsive LED glass diffuser.
 */
export function buildStreetlights(scene, mats) {
  const group = new THREE.Group()
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xe6e0cf,
    emissive: 0xffc66e,
    emissiveIntensity: 0.0,
    roughness: 0.25,
  })
  const lightPositions = []

  for (let z = 30; z >= -260; z -= 26) {
    for (const side of [-1, 1]) {
      // Skip directly inside gate piers
      if (Math.abs(z + 118) < 10 || Math.abs(z + 145) < 10) continue
      const x = side * 11.4
      const pole = new THREE.Group()
      pole.position.set(x, 0, z)
      pole.rotation.y = side > 0 ? Math.PI : 0

      // Concrete base plinth
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.65, 8), mats.concreteDark)
      base.position.y = 0.325
      pole.add(base)

      // Tapered steel shaft
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 6.2, 8), mats.steelGalv)
      shaft.position.y = 3.4
      shaft.castShadow = true
      pole.add(shaft)

      // Angled bracket arm reaching over road edge
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.85, 6), mats.steelGalv)
      arm.rotation.z = -Math.PI * 0.38
      arm.position.set(0.82, 6.62, 0)
      pole.add(arm)

      // Cobra-head luminaire housing
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.34), mats.ironDark)
      hood.position.set(1.62, 6.96, 0)
      pole.add(hood)

      // Diffuser lens (emissive glow only activates at dusk/night)
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.24), lensMat)
      lens.position.set(1.62, 6.87, 0)
      pole.add(lens)

      group.add(pole)
      lightPositions.push(new THREE.Vector3(x - side * 1.62, 6.8, z))
    }
  }

  scene.add(group)
  return { group, lensMat, lightPositions }
}

/**
 * Concrete Indian utility poles with crossarms, porcelain insulators & sagging power lines.
 */
export function buildUtilityPolesAndCables(scene, mats) {
  const g = new THREE.Group()
  const insulatorMat = new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.28 })
  const cableMat = new THREE.LineBasicMaterial({ color: 0x1c1e22, transparent: true, opacity: 0.78 })

  const poleXs = [-14.2, 14.2]
  for (const px of poleXs) {
    const zs = []
    for (let z = 36; z >= -260; z -= 36) {
      if (Math.abs(z + 118) < 12 || Math.abs(z + 145) < 12) continue
      zs.push(z)
      // Square concrete pole
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 8.6, 0.24), mats.concreteDark)
      pole.position.set(px, 4.3, z)
      pole.castShadow = true
      g.add(pole)
      // Steel crossarm
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.09), mats.ironDark)
      arm.position.set(px, 7.85, z)
      g.add(arm)
      // 3 ceramic insulators
      for (const ox of [-0.78, 0, 0.78]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.16, 8), insulatorMat)
        ins.position.set(px + ox, 8.0, z)
        g.add(ins)
      }
    }
    // Sagging catenary power cables connecting adjacent poles
    for (let i = 0; i < zs.length - 1; i++) {
      const z0 = zs[i]
      const z1 = zs[i + 1]
      if (Math.abs(z0 - z1) > 48) continue
      for (const ox of [-0.78, 0, 0.78]) {
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(px + ox, 8.06, z0),
          new THREE.Vector3(px + ox, 7.22, (z0 + z1) / 2),
          new THREE.Vector3(px + ox, 8.06, z1),
        )
        const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(12))
        g.add(new THREE.Line(geo, cableMat))
      }
    }
  }

  scene.add(g)
  return g
}

/**
 * Adds realistic sidewalks, yellow-black curbs, crosswalk zebra lines, and speed breakers.
 */
export function buildRoadInfrastructure(scene, mats) {
  const g = new THREE.Group()

  // Main road concrete sidewalks & yellow-black curb edging
  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 480), mats.sidewalk)
    sw.position.set(side * 10.7, 0.09, -45)
    sw.receiveShadow = true
    g.add(sw)

    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.21, 480), mats.curbStripe)
    curb.position.set(side * 9.15, 0.105, -45)
    curb.receiveShadow = true
    g.add(curb)
  }

  // Painted speed breaker rumble strips outside BSE entrance
  const yellowPaint = new THREE.MeshStandardMaterial({ color: 0xc9a538, roughness: 0.78 })
  for (const sz of [-96, -104]) {
    const bump = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.09, 0.9), yellowPaint)
    bump.position.set(0, 0.06, sz)
    bump.receiveShadow = true
    g.add(bump)
  }

  // Crisp subtle road center dashes (flat planes, not tall blocks!)
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c4, roughness: 0.85 })
  const dashGeo = new THREE.PlaneGeometry(0.22, 3.6)
  dashGeo.rotateX(-Math.PI / 2)
  for (let z = -310; z < 180; z += 9.5) {
    if (Math.abs(z + 145) < 9) continue
    const dash = new THREE.Mesh(dashGeo, dashMat)
    dash.position.set(0, 0.095, z)
    dash.receiveShadow = true
    g.add(dash)
  }

  // Cross-road dashes at z = -145
  const crossDashGeo = new THREE.PlaneGeometry(3.6, 0.22)
  crossDashGeo.rotateX(-Math.PI / 2)
  for (let x = -220; x < 220; x += 9.5) {
    if (Math.abs(x) < 11) continue
    const dash = new THREE.Mesh(crossDashGeo, dashMat)
    dash.position.set(x, 0.088, -145)
    dash.receiveShadow = true
    g.add(dash)
  }

  // Subtle zebra crossing in front of BSE gate
  const zBarGeo = new THREE.PlaneGeometry(0.75, 3.2)
  zBarGeo.rotateX(-Math.PI / 2)
  for (let zx = -7.2; zx <= 7.2; zx += 1.6) {
    const bar = new THREE.Mesh(zBarGeo, dashMat)
    bar.position.set(zx, 0.096, -108)
    g.add(bar)
  }

  scene.add(g)
  return g
}

/**
 * Places branching mango/neem trees and coastal coconut palms around the campus and roads.
 */
export function buildCampusTrees(scene, mats) {
  const g = new THREE.Group()

  const mangoSpots = [
    [-21, -24, 1.05], [22, -26, 0.96],
    [-22, -58, 1.15], [21, -60, 1.0],
    [-24, -102, 1.2], [25, -100, 1.12],
    [-34, -135, 1.25], [34, -134, 1.18],
    [-68, -42, 1.3], [72, -45, 1.22],
    [-76, -98, 1.35], [78, -96, 1.2],
    [-32, -196, 1.15], [36, -192, 1.1],
    [-82, -168, 1.28], [84, -172, 1.32],
    [-26, -248, 1.2], [30, -252, 1.18],
    [-58, -280, 1.3], [60, -275, 1.25],
    [-19, 10, 1.08], [20, 12, 1.02],
  ]
  mangoSpots.forEach(([x, z, s], i) => {
    const t = createMangoTree(mats, 100 + i * 37, s)
    t.position.set(x, 0, z)
    g.add(t)
  })

  const palmSpots = [
    [-16, -38, 1.05], [16, -42, 0.95],
    [-18, -84, 1.1], [17, -86, 1.0],
    [-28, -110, 1.05], [29, -110, 1.12],
    [-62, -132, 1.2], [62, -132, 1.15],
    [-44, -225, 1.1], [44, -228, 1.05],
    [-17, -238, 1.0], [18, -236, 1.08],
    [-15, 2, 0.98], [16, -4, 1.04],
  ]
  palmSpots.forEach(([x, z, s], i) => {
    const p = createCoconutPalm(mats, 500 + i * 53, s)
    p.position.set(x, 0, z)
    g.add(p)
  })

  scene.add(g)
  return g
}
