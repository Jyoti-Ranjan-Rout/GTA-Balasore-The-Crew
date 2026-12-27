import * as THREE from 'three'
import { createMotorcycle } from './VehicleAssets.js'

function addBox(parent, size, pos, mat, cast = true, receive = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat)
  m.position.set(pos[0], pos[1], pos[2])
  m.castShadow = cast
  m.receiveShadow = receive
  parent.add(m)
  return m
}

function makeCurvedSignTexture(title, subtitle) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 192
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, c.width, c.height)

  // Subtle dusty cream plaster backing strip
  ctx.fillStyle = '#ddd9ce'
  ctx.fillRect(0, 0, c.width, c.height)

  // Slight weathering tint
  ctx.fillStyle = 'rgba(92,80,66,0.12)'
  ctx.fillRect(0, 0, c.width, 18)
  ctx.fillRect(0, c.height - 22, c.width, 22)

  // Bold raised blue lettering matching key-002.jpg ("BALASORE SCHOOL OF ENGINEERING" / "ESTD-1998")
  ctx.font = 'bold 54px "Arial Narrow", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#1b3e5c'
  ctx.fillText(title, c.width / 2 + 2, 78)
  ctx.fillStyle = '#2d76b5'
  ctx.fillText(title, c.width / 2, 75)

  if (subtitle) {
    ctx.font = 'bold 34px Arial, sans-serif'
    ctx.fillStyle = '#5c2a21'
    ctx.fillText(subtitle, c.width / 2, 138)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function makeShopSignTexture(title, subtitle, bg = '#1e4268', fg = '#f8e69a') {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const ctx = c.getContext('2d')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 512, 128)
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'
  ctx.lineWidth = 6
  ctx.strokeRect(8, 8, 496, 112)
  ctx.fillStyle = fg
  ctx.font = 'bold 42px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, 256, 50)
  ctx.fillStyle = '#ffffff'
  ctx.font = '600 22px Arial, sans-serif'
  ctx.fillText(subtitle, 256, 94)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function makeWallSign(text, w, h, bg = '#1d3247', fg = '#f2d98a') {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 112
  const ctx = c.getContext('2d')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 512, 112)
  ctx.strokeStyle = '#c8a956'
  ctx.lineWidth = 5
  ctx.strokeRect(6, 6, 500, 100)
  ctx.fillStyle = fg
  ctx.font = 'bold 38px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 256, 56)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.1 }),
  )
  return mesh
}

function createExtrudedArchPanel(span, totalHeight, openingHeight, depth, mat, curveLift = 1.6) {
  const half = span / 2
  const shape = new THREE.Shape()
  shape.moveTo(-half, 0)
  shape.lineTo(-half, totalHeight)
  shape.quadraticCurveTo(0, totalHeight + curveLift, half, totalHeight)
  shape.lineTo(half, 0)
  // Cut inner curved arch opening
  const openHalf = half * 0.96
  shape.lineTo(openHalf, 0)
  shape.quadraticCurveTo(0, openingHeight, -openHalf, 0)
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.06,
    bevelThickness: 0.06,
    bevelSegments: 2,
    curveSegments: 24,
  })
  geo.translate(0, 0, -depth / 2)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function createIronGateLeaf(width, height, mat, spearTipMat) {
  const leaf = new THREE.Group()
  // Outer horizontal rails
  addBox(leaf, [width, 0.09, 0.08], [width / 2, 0.25, 0], mat)
  addBox(leaf, [width, 0.09, 0.08], [width / 2, height * 0.52, 0], mat)
  addBox(leaf, [width, 0.09, 0.08], [width / 2, height, 0], mat)
  // Hinge post & strike post
  addBox(leaf, [0.11, height + 0.15, 0.1], [0.05, height / 2, 0], mat)
  addBox(leaf, [0.11, height + 0.15, 0.1], [width - 0.05, height / 2, 0], mat)

  const bars = Math.max(6, Math.floor(width / 0.34))
  for (let i = 1; i < bars; i++) {
    const bx = (i / bars) * width
    const barH = height + 0.18 + Math.sin((i / bars) * Math.PI) * 0.5
    addBox(leaf, [0.045, barH, 0.045], [bx, barH / 2, 0], mat)
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 4), spearTipMat)
    tip.position.set(bx, barH + 0.1, 0)
    leaf.add(tip)
  }
  return leaf
}

/**
 * Faithful triple-arch Balasore School of Engineering main entrance gate (key-002.jpg).
 * Features curved pale-plaster central arch, ESTD-1998 blue lettering, flanking side arches,
 * open iron bar gates with blue spear tips, security guard cabin, and lotus finials.
 */
export function buildBSEEntranceGate(scene, mats, colliders) {
  const gateGroup = new THREE.Group()
  gateGroup.position.set(0, 0, -118)

  const blueTipMat = new THREE.MeshStandardMaterial({ color: 0x3b7fb8, roughness: 0.4, metalness: 0.45 })
  const finialMat = new THREE.MeshStandardMaterial({ color: 0x9b5a42, roughness: 0.65 })
  const finialBlueMat = new THREE.MeshStandardMaterial({ color: 0x4b87ad, roughness: 0.55 })

  const pierPositions = [-21.5, -9.8, 9.8, 21.5]
  pierPositions.forEach((px, idx) => {
    const isMain = idx === 1 || idx === 2
    const w = isMain ? 2.4 : 1.75
    const h = isMain ? 8.2 : 5.4
    // Plinth base
    addBox(gateGroup, [w + 0.6, 0.9, w + 0.6], [px, 0.45, 0], mats.terracotta)
    // Shaft
    addBox(gateGroup, [w, h - 1.5, w], [px, 0.9 + (h - 1.5) / 2, 0], mats.gatePlaster)
    // Mid moulding belt
    if (isMain) {
      addBox(gateGroup, [w + 0.45, 0.34, w + 0.45], [px, 4.9, 0], mats.gatePlaster)
      addBox(gateGroup, [w + 0.52, 0.12, w + 0.52], [px, 4.72, 0], mats.terracotta)
    }
    // Capital cornice
    addBox(gateGroup, [w + 0.65, 0.42, w + 0.65], [px, h - 0.35, 0], mats.gatePlaster)
    addBox(gateGroup, [w + 0.78, 0.18, w + 0.78], [px, h - 0.05, 0], mats.terracotta)

    // Ornamental lotus / deity canopy finial on top of piers (matching key-002.jpg)
    if (isMain) {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.5, 10), finialBlueMat)
      ped.position.set(px, h + 0.3, 0)
      gateGroup.add(ped)
      const fig = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.05, 10), mats.creamPlaster)
      fig.position.set(px, h + 1.05, 0)
      fig.castShadow = true
      gateGroup.add(fig)
      const umbrella = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.35, 8), mats.terracotta)
      umbrella.position.set(px, h + 1.75, 0)
      umbrella.castShadow = true
      gateGroup.add(umbrella)
    } else {
      const lotusBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.35, 10), finialBlueMat)
      lotusBase.position.set(px, h + 0.22, 0)
      gateGroup.add(lotusBase)
      const lotusBud = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), finialMat)
      lotusBud.scale.set(1, 1.25, 1)
      lotusBud.position.set(px, h + 0.62, 0)
      gateGroup.add(lotusBud)
    }

    // Pier collider
    colliders.push(new THREE.Box3(
      new THREE.Vector3(px - w / 2 - 0.4, 0, -118 - w / 2 - 0.4),
      new THREE.Vector3(px + w / 2 + 0.4, h + 2, -118 + w / 2 + 0.4),
    ))
  })

  // Central grand curved arch
  const centerArch = createExtrudedArchPanel(18.0, 2.45, 1.45, 1.35, mats.gatePlaster, 2.1)
  centerArch.position.set(0, 7.65, 0)
  gateGroup.add(centerArch)

  // Terracotta crest trim along arch top
  const trimArch = createExtrudedArchPanel(18.6, 0.32, 0.2, 1.52, mats.terracotta, 2.15)
  trimArch.position.set(0, 10.0, 0)
  gateGroup.add(trimArch)

  // Painted signboard on front & rear faces of central arch
  const signTex = makeCurvedSignTexture('BALASORE SCHOOL OF ENGINEERING', 'ESTD-1998')
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 })
  for (const [z, rotY] of [[0.76, 0], [-0.76, Math.PI]]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 2.15), signMat)
    sign.position.set(0, 9.25, z)
    sign.rotation.y = rotY
    gateGroup.add(sign)
  }

  // Left and right flanking lower arches
  for (const side of [-1, 1]) {
    const sideArch = createExtrudedArchPanel(10.6, 2.0, 1.35, 1.0, mats.gatePlaster, 1.2)
    sideArch.position.set(side * 15.65, 4.9, 0)
    gateGroup.add(sideArch)
    const sideTrim = createExtrudedArchPanel(10.9, 0.24, 0.12, 1.15, mats.terracotta, 1.22)
    sideTrim.position.set(side * 15.65, 6.82, 0)
    gateGroup.add(sideTrim)
  }

  // Open iron gate leaves swung inward on both sides of main opening
  const leftLeaf = createIronGateLeaf(4.6, 3.2, mats.gateIron, blueTipMat)
  leftLeaf.position.set(-8.55, 0.08, -0.3)
  leftLeaf.rotation.y = Math.PI * 0.44
  gateGroup.add(leftLeaf)

  const rightLeaf = createIronGateLeaf(4.6, 3.2, mats.gateIron, blueTipMat)
  rightLeaf.position.set(8.55, 0.08, -0.3)
  rightLeaf.rotation.y = Math.PI * 0.56
  gateGroup.add(rightLeaf)

  // Security guard cabin tucked behind left arch (seen in key-002.jpg)
  const cabin = new THREE.Group()
  cabin.position.set(-15.5, 0, -2.5)
  addBox(cabin, [7.6, 0.55, 4.2], [0, 0.275, 0], mats.terracotta)
  addBox(cabin, [7.4, 2.9, 4.0], [0, 2.0, 0], mats.creamPlaster)
  addBox(cabin, [8.4, 0.28, 5.2], [0, 3.55, 0], mats.creamPlaster)
  addBox(cabin, [8.5, 0.12, 5.3], [0, 3.42, 0], mats.terracotta)
  // Front diamond-grilled window + chhajja hood
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.45), mats.grilledWindow)
  win.position.set(-0.6, 2.05, 2.02)
  cabin.add(win)
  addBox(cabin, [2.6, 0.14, 0.75], [-0.6, 2.86, 2.34], mats.terracotta)
  // Side door
  const door = addBox(cabin, [0.95, 2.15, 0.12], [2.1, 1.4, 2.02], mats.darkWood)
  door.castShadow = false
  gateGroup.add(cabin)
  colliders.push(new THREE.Box3(
    new THREE.Vector3(-19.5, 0, -122.7),
    new THREE.Vector3(-11.5, 4.0, -118.2),
  ))

  // Potted entrance plants flanking piers (red & green terracotta pots)
  const potMat = new THREE.MeshStandardMaterial({ color: 0x5c7d2f, roughness: 0.72 })
  for (const [px, pz] of [[-11.1, 1.15], [11.1, 1.15], [-20.0, 1.2], [20.0, 1.2]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.65, 10), potMat)
    pot.position.set(px, 0.32, pz)
    pot.castShadow = true
    gateGroup.add(pot)
    for (let k = 0; k < 3; k++) {
      const card = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.15), k % 2 === 0 ? mats.leafCroton : mats.leafShrub)
      card.position.set(px, 1.05, pz)
      card.rotation.y = (k * Math.PI) / 3
      gateGroup.add(card)
    }
  }

  // Compound perimeter walls with red cap trim & pillars
  for (const side of [-1, 1]) {
    const wallX = side * 59
    addBox(gateGroup, [72, 2.4, 0.55], [wallX, 1.2, 0], mats.gatePlaster)
    addBox(gateGroup, [72, 0.18, 0.75], [wallX, 2.48, 0], mats.terracotta)
    for (let px = 26; px <= 94; px += 9.5) {
      addBox(gateGroup, [0.9, 2.85, 0.9], [side * px, 1.425, 0], mats.gatePlaster)
      addBox(gateGroup, [1.05, 0.16, 1.05], [side * px, 2.9, 0], mats.terracotta)
    }
    // Side walls running deep into campus
    addBox(scene, [0.65, 2.5, 150], [side * 95, 1.25, -193], mats.gatePlaster)
    addBox(scene, [0.85, 0.2, 150], [side * 95, 2.58, -193], mats.terracotta)

    colliders.push(new THREE.Box3(
      new THREE.Vector3(wallX - 36, 0, -119),
      new THREE.Vector3(wallX + 36, 3.2, -117),
    ))
  }

  // Interlocking paver entrance apron in front of gate
  addBox(scene, [48, 0.06, 18], [0, 0.06, -112], mats.pavers, false, true)

  scene.add(gateGroup)
  return gateGroup
}

/**
 * Detailed multi-storey BSE Academic Block matching key-007.jpg & key-040.jpg:
 * recessed dark veranda corridors, structural white columns, terracotta chhajja sunshades,
 * top-floor rounded arches, scalloped parapet with medallions, central curved pediment,
 * recessed wooden doors & grilled windows, rooftop Syntex water tanks & stairwell headroom.
 */
export function buildBSEAcademicBlock(scene, mats, colliders, options) {
  const { x, z, w = 36, d = 16, floors = 4, name = 'ACADEMIC BLOCK', faceRotY = 0 } = options
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = faceRotY

  const floorH = 3.65
  const totalH = floors * floorH
  const corridorDepth = 2.4

  // Inner core building mass (set back behind the veranda columns!)
  const coreD = d - corridorDepth
  addBox(g, [w, totalH, coreD], [0, totalH / 2, -corridorDepth / 2], mats.creamPlaster)

  // Subtle darker base plinth around ground floor
  addBox(g, [w + 0.5, 0.85, d + 0.5], [0, 0.425, 0], mats.concreteDark)
  addBox(g, [w + 0.6, 0.18, d + 0.6], [0, 0.88, 0], mats.terracotta)

  // Number of structural bays across facade
  const bays = Math.max(5, Math.round(w / 5.4))
  const bayW = (w - 1.2) / bays

  for (let f = 0; f < floors; f++) {
    const baseY = f * floorH
    const slabY = baseY + floorH

    // Floor veranda slab
    addBox(g, [w + 0.4, 0.28, corridorDepth + 0.5], [0, baseY + 0.14, d / 2 - corridorDepth / 2], mats.creamPlaster)

    // Deep shadowed back-corridor tint strip + terracotta lower dado plinth (key-104.jpg!)
    const backWallZ = d / 2 - corridorDepth + 0.04
    const shadeStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.8, floorH - 0.4),
      mats.corridorShadow,
    )
    shadeStrip.material = mats.corridorShadow.clone()
    shadeStrip.material.color.setHex(0x6e624d)
    shadeStrip.position.set(0, baseY + floorH / 2, backWallZ)
    shadeStrip.receiveShadow = true
    g.add(shadeStrip)
    if (f === 0) {
      addBox(g, [w - 0.8, 0.95, 0.08], [0, 0.52, backWallZ + 0.04], mats.terracotta, false, true)
    }

    // Projecting sloped chhajja sunshade + terracotta cornice band (signature BSE look!)
    const chhajja = addBox(g, [w + 1.1, 0.14, 1.15], [0, slabY - 0.35, d / 2 + 0.42], mats.creamPlaster)
    chhajja.rotation.x = 0.24
    addBox(g, [w + 1.15, 0.16, 0.24], [0, slabY - 0.48, d / 2 + 0.94], mats.terracotta)
    addBox(g, [w + 0.5, 0.24, d + 0.5], [0, slabY - 0.08, 0], mats.creamPlaster)

    // Parapet railing wall across each upper floor
    if (f > 0) {
      addBox(g, [w - 0.4, 1.02, 0.24], [0, baseY + 0.72, d / 2 - 0.12], mats.creamPlaster)
      addBox(g, [w - 0.2, 0.12, 0.32], [0, baseY + 1.24, d / 2 - 0.12], mats.terracotta)
    }

    // Structural bay columns + recessed classroom doors & diamond-grilled windows
    for (let b = 0; b <= bays; b++) {
      const cx = -w / 2 + 0.6 + b * bayW
      // Veranda front column
      addBox(g, [0.44, floorH - 0.2, 0.44], [cx, baseY + floorH / 2, d / 2 - 0.22], mats.whitePaint)

      if (b < bays) {
        const midX = cx + bayW / 2
        // Top floor features iconic BSE rounded arches (seen in key-007.jpg)
        if (f === floors - 1) {
          const topArch = createExtrudedArchPanel(bayW - 0.2, 0.95, 0.72, 0.28, mats.creamPlaster, 0.05)
          topArch.position.set(midX, slabY - 1.18, d / 2 - 0.22)
          g.add(topArch)
          // Circular terracotta medallion on top-floor parapet
          const med = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12), mats.terracotta)
          med.rotation.x = Math.PI / 2
          med.position.set(midX, baseY + 0.82, d / 2 + 0.03)
          g.add(med)
        }

        // Classroom grilled window (recessed inside veranda!)
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.35), mats.grilledWindow)
        win.position.set(midX - 0.7, baseY + 1.85, backWallZ + 0.04)
        win.userData.nightEmissive = true
        g.add(win)

        // Wooden classroom door
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.25, 0.12), mats.darkWood)
        door.position.set(midX + 1.0, baseY + 1.18, backWallZ + 0.05)
        g.add(door)

        // Rear elevation windows so building looks finished from all 360° angles
        const rearWin = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.35), mats.grilledWindow)
        rearWin.position.set(midX, baseY + 1.85, -d / 2 - 0.03)
        rearWin.rotation.y = Math.PI
        rearWin.userData.nightEmissive = true
        g.add(rearWin)
        addBox(g, [2.3, 0.12, 0.55], [midX, baseY + 2.58, -d / 2 - 0.25], mats.terracotta)
      }
    }

    // Side elevation windows
    for (const side of [-1, 1]) {
      for (const wz of [-d * 0.22, d * 0.15]) {
        const sw = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.35), mats.grilledWindow)
        sw.position.set(side * (w / 2 + 0.03), baseY + 1.85, wz)
        sw.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2
        g.add(sw)
        addBox(g, [0.5, 0.12, 2.2], [side * (w / 2 + 0.22), baseY + 2.58, wz], mats.terracotta)
      }
    }
  }

  // Rooftop parapet + signature central curved pediment gable (seen in key-007.jpg)
  addBox(g, [w + 0.4, 1.05, 0.32], [0, totalH + 0.52, d / 2 - 0.16], mats.creamPlaster)
  addBox(g, [w + 0.4, 1.05, 0.32], [0, totalH + 0.52, -d / 2 + 0.16], mats.creamPlaster)
  addBox(g, [0.32, 1.05, d], [-w / 2 + 0.16, totalH + 0.52, 0], mats.creamPlaster)
  addBox(g, [0.32, 1.05, d], [w / 2 - 0.16, totalH + 0.52, 0], mats.creamPlaster)
  addBox(g, [w + 0.65, 0.18, d + 0.65], [0, totalH + 1.08, 0], mats.terracotta)

  // Curved central pediment
  const pedShape = new THREE.Shape()
  pedShape.moveTo(-3.4, 0)
  pedShape.lineTo(-3.4, 1.2)
  pedShape.absarc(0, 1.2, 3.4, Math.PI, 0, true)
  pedShape.lineTo(3.4, 0)
  pedShape.closePath()
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.45, bevelEnabled: false })
  pedGeo.translate(0, 0, -0.225)
  const ped = new THREE.Mesh(pedGeo, mats.creamPlaster)
  ped.position.set(0, totalH + 0.1, d / 2 - 0.2)
  ped.castShadow = true
  g.add(ped)

  // Rooftop stairwell headroom + black Syntex water tanks (authentic Indian campus roof!)
  addBox(g, [4.8, 2.8, 4.4], [-w * 0.28, totalH + 1.4, -1.8], mats.creamPlaster)
  addBox(g, [5.1, 0.22, 4.7], [-w * 0.28, totalH + 2.85, -1.8], mats.terracotta)
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.62, metalness: 0.08 })
  for (let i = 0; i < 3; i++) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.5, 14), tankMat)
    tank.position.set(w * 0.18 + i * 1.9, totalH + 0.85, -1.4)
    tank.castShadow = true
    g.add(tank)
  }

  // Paired square ventilation cutouts along upper parapet band (key-026.jpg!)
  const ventMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.9 })
  for (let vx = -w / 2 + 2.2; vx < w / 2 - 2.2; vx += 3.6) {
    if (Math.abs(vx) < 4.2) continue
    addBox(g, [0.58, 0.58, 0.1], [vx - 0.36, totalH + 0.55, d / 2 + 0.02], ventMat, false, false)
    addBox(g, [0.58, 0.58, 0.1], [vx + 0.36, totalH + 0.55, d / 2 + 0.02], ventMat, false, false)
  }

  // Iconic rooftop red 3D "BSE" letters on grey frame above main Academic Block (key-026.jpg!)
  if (name === 'ACADEMIC BLOCK') {
    const frameMat = mats.concreteDark
    const letterMat = new THREE.MeshStandardMaterial({ color: 0x9e251e, roughness: 0.45, metalness: 0.15 })
    addBox(g, [7.6, 2.2, 0.45], [0, totalH + 2.15, d / 2 - 1.4], frameMat)
    const signCanvas = document.createElement('canvas')
    signCanvas.width = 512
    signCanvas.height = 192
    const sCtx = signCanvas.getContext('2d')
    sCtx.clearRect(0, 0, 512, 192)
    sCtx.font = 'bold 165px Arial Black, Arial, sans-serif'
    sCtx.textAlign = 'center'
    sCtx.textBaseline = 'middle'
    sCtx.fillStyle = '#a8221a'
    sCtx.fillText('BSE', 256, 102)
    const bseTex = new THREE.CanvasTexture(signCanvas)
    bseTex.colorSpace = THREE.SRGBColorSpace
    const bseMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 2.6),
      new THREE.MeshBasicMaterial({ map: bseTex, transparent: true, side: THREE.DoubleSide }),
    )
    bseMesh.position.set(0, totalH + 4.15, d / 2 - 1.4)
    g.add(bseMesh)
    // Supporting steel posts
    for (const px of [-2.8, 0, 2.8]) {
      addBox(g, [0.12, 2.2, 0.12], [px, totalH + 4.0, d / 2 - 1.45], letterMat)
    }
  }

  // Exterior wall sign plaque mounted cleanly on upper fascia
  const plaque = makeWallSign(name, Math.min(11, w * 0.34), 2.1)
  plaque.position.set(0, totalH + 1.7, d / 2 + 0.08)
  g.add(plaque)

  // Rainwater downpipes
  for (const px of [-w / 2 + 0.35, w / 2 - 0.35]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, totalH, 8), mats.steelGalv)
    pipe.position.set(px, totalH / 2, d / 2 + 0.08)
    g.add(pipe)
  }

  scene.add(g)

  // Collider box adjusted for building footprint
  const halfX = Math.abs(Math.cos(faceRotY)) * (w / 2) + Math.abs(Math.sin(faceRotY)) * (d / 2) + 0.6
  const halfZ = Math.abs(Math.sin(faceRotY)) * (w / 2) + Math.abs(Math.cos(faceRotY)) * (d / 2) + 0.6
  colliders.push(new THREE.Box3(
    new THREE.Vector3(x - halfX, 0, z - halfZ),
    new THREE.Vector3(x + halfX, totalH + 2, z + halfZ),
  ))
  return g
}

/**
 * Central courtyard matching key-007.jpg & key-040.jpg:
 * interlocking red/grey pavers, garden soil beds with croton & green shrubs,
 * yellow/black striped walkway curb, concrete benches, and shaded motorcycle stand.
 */
export function buildBSECourtyard(scene, mats) {
  const g = new THREE.Group()

  // Main paved interlocking courtyard plaza inside the campus
  addBox(g, [56, 0.08, 60], [0, 0.05, -162], mats.pavers, false, true)

  // Signature circular central garden planter bordered by yellow-and-black curb blocks (key-104.jpg!)
  const ringCurb = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.26, 6, 32), mats.curbStripe)
  ringCurb.rotation.x = Math.PI / 2
  ringCurb.position.set(0, 0.16, -168)
  ringCurb.receiveShadow = true
  g.add(ringCurb)
  const centerSoil = new THREE.Mesh(new THREE.CircleGeometry(6.0, 32), mats.soil)
  centerSoil.rotation.x = -Math.PI / 2
  centerSoil.position.set(0, 0.12, -168)
  centerSoil.receiveShadow = true
  g.add(centerSoil)

  // Formal garden beds flanking the central walkway (key-040.jpg!)
  for (const side of [-1, 1]) {
    addBox(g, [14, 0.14, 24], [side * 14, 0.09, -168], mats.soil, false, true)
    // Yellow-black curb border facing the walkway
    addBox(g, [0.35, 0.24, 24.4], [side * 6.9, 0.12, -168], mats.curbStripe)
    addBox(g, [14.4, 0.24, 0.35], [side * 14, 0.12, -155.9], mats.curbStripe)
    addBox(g, [14.4, 0.24, 0.35], [side * 14, 0.12, -180.1], mats.curbStripe)

    // Croton & evergreen shrubs in the courtyard garden beds
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        const sx = side * (9.5 + c * 4.2) + (r % 2) * 0.6
        const sz = -159 - r * 5.6
        const isCroton = (r + c) % 2 === 0
        for (let p = 0; p < 3; p++) {
          const card = new THREE.Mesh(
            new THREE.PlaneGeometry(1.5, 1.35 + (r % 2) * 0.3),
            isCroton ? mats.leafCroton : mats.leafShrub,
          )
          card.position.set(sx, 0.72, sz)
          card.rotation.y = (p * Math.PI) / 3 + r * 0.4
          card.castShadow = true
          g.add(card)
        }
      }
    }
  }

  // Shaded motorcycle parking stand beside the Canteen (east side)
  const stand = new THREE.Group()
  stand.position.set(52, 0, -166)
  addBox(stand, [14, 0.08, 12], [0, 0.04, 0], mats.sidewalk, false, true)
  const tinMat = new THREE.MeshStandardMaterial({ color: 0x3b6687, roughness: 0.52, metalness: 0.48 })
  const roof = addBox(stand, [14.6, 0.12, 12.6], [0, 2.85, 0], tinMat)
  roof.rotation.x = 0.08
  for (const [px, pz] of [[-6.5, -5.5], [6.5, -5.5], [-6.5, 5.5], [6.5, 5.5]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.9, 8), mats.ironDark)
    post.position.set(px, 1.45, pz)
    post.castShadow = true
    stand.add(post)
  }
  const bikeColors = [0x8b261e, 0x1e252e, 0x26486e, 0x232528, 0x73321e, 0x1d3b2b, 0x5c1e24, 0x2e3338]
  for (let i = 0; i < 8; i++) {
    const bike = createMotorcycle(bikeColors[i % bikeColors.length])
    bike.position.set(-5.0 + (i % 4) * 3.3, 0.08, i < 4 ? -2.8 : 2.8)
    bike.rotation.y = (i % 2 === 0 ? 0.08 : -0.06)
    stand.add(bike)
  }
  g.add(stand)

  // Concrete campus benches beside main walkway
  for (const [bx, bz, ry] of [[-12, -45, Math.PI / 2], [12, -45, -Math.PI / 2], [-12, -92, Math.PI / 2], [12, -92, -Math.PI / 2]]) {
    const bench = new THREE.Group()
    bench.position.set(bx, 0, bz)
    bench.rotation.y = ry
    addBox(bench, [2.4, 0.1, 0.56], [0, 0.48, 0], mats.sidewalk)
    addBox(bench, [2.4, 0.44, 0.1], [0, 0.82, -0.25], mats.sidewalk)
    addBox(bench, [0.18, 0.48, 0.52], [-0.95, 0.24, 0], mats.concreteDark)
    addBox(bench, [0.18, 0.48, 0.52], [0.95, 0.24, 0], mats.concreteDark)
    g.add(bench)
  }

  scene.add(g)
  return g
}

/**
 * Realistic Indian roadside commercial shop block for Ranipatna / outside BSE road.
 */
export function buildIndianShopRow(scene, mats, colliders, options) {
  const { x, z, faceRotY = 0, shops = [] } = options
  const bayW = 5.4
  const count = shops.length || 3
  const w = count * bayW
  const d = 8.4
  const h = 7.4

  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = faceRotY

  // Main building body (upper residential + ground commercial)
  addBox(g, [w, h, d], [0, h / 2, 0], mats.shopPlaster)
  // Plinth steps
  addBox(g, [w + 0.6, 0.35, d + 1.4], [0, 0.175, 0.5], mats.sidewalk, false, true)
  // Cornice + roof parapet
  addBox(g, [w + 0.6, 0.28, d + 0.6], [0, 3.85, 0], mats.creamPlaster)
  addBox(g, [w + 0.6, 0.28, d + 0.6], [0, h + 0.08, 0], mats.creamPlaster)
  addBox(g, [w + 0.2, 0.85, 0.28], [0, h + 0.55, d / 2 - 0.14], mats.terracotta)

  shops.forEach((shop, idx) => {
    const sx = -w / 2 + bayW / 2 + idx * bayW
    // Ground floor rolling shutter
    const shutter = new THREE.Mesh(new THREE.PlaneGeometry(bayW - 1.1, 2.7), mats.shutter)
    shutter.position.set(sx, 1.7, d / 2 + 0.03)
    g.add(shutter)
    // Corrugated metal awning
    const awning = addBox(g, [bayW - 0.3, 0.08, 1.65], [sx, 3.25, d / 2 + 0.82], mats.shutter)
    awning.rotation.x = 0.22
    // Painted shop signboard
    const signTex = makeShopSignTexture(shop.title, shop.sub, shop.bg, shop.fg)
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(bayW - 0.5, 0.92, 0.14),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.52 }),
    )
    sign.position.set(sx, 3.75, d / 2 + 0.2)
    g.add(sign)
    // Upper floor grilled window + balcony ledge
    const uw = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.3), mats.grilledWindow)
    uw.position.set(sx, 5.45, d / 2 + 0.03)
    uw.userData.nightEmissive = true
    g.add(uw)
    addBox(g, [2.4, 0.14, 0.72], [sx, 4.72, d / 2 + 0.34], mats.creamPlaster)
    addBox(g, [2.4, 0.12, 0.58], [sx, 6.18, d / 2 + 0.28], mats.terracotta)
  })

  // Water tank on roof
  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 1.35, 12),
    new THREE.MeshStandardMaterial({ color: 0x225a8c, roughness: 0.55 }),
  )
  tank.position.set(w * 0.22, h + 0.8, -1.2)
  g.add(tank)

  scene.add(g)

  const halfX = Math.abs(Math.cos(faceRotY)) * (w / 2) + Math.abs(Math.sin(faceRotY)) * (d / 2) + 0.5
  const halfZ = Math.abs(Math.sin(faceRotY)) * (w / 2) + Math.abs(Math.cos(faceRotY)) * (d / 2) + 0.5
  colliders.push(new THREE.Box3(
    new THREE.Vector3(x - halfX, 0, z - halfZ),
    new THREE.Vector3(x + halfX, h + 1, z + halfZ),
  ))
  return g
}
