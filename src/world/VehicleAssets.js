import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { batchGroupByMaterial } from './BatchOptimizer.js'

/**
 * Loads the CC BY 4.0 Ferrari 458 Italia GLB (Draco-compressed) with local decoders
 * and applies metallic slate-blue/indigo PBR paint + dark alloy rims + violet calipers
 * to match the project's vehicle reference image.
 */
export class VehicleAssetManager {
  constructor() {
    const dracoLoader = new DRACOLoader()
    dracoLoader.setDecoderPath('/draco/gltf/')
    this.loader = new GLTFLoader()
    this.loader.setDRACOLoader(dracoLoader)
    this.textureLoader = new THREE.TextureLoader()
    this.ferrariGltf = null
    this.g63Gltf = null
    this.m2Gltf = null
    this.aoTexture = null
    this.ready = false
  }

  async load() {
    try {
      const results = await Promise.allSettled([
        this.loader.loadAsync('/assets/models/vehicles/ferrari.glb'),
        this.textureLoader.loadAsync('/assets/models/vehicles/ferrari_ao.png'),
        this.loader.loadAsync('/assets/models/vehicles/suv_g63.glb'),
        this.loader.loadAsync('/assets/models/vehicles/sedan_m2.glb'),
      ])
      if (results[0].status === 'fulfilled') this.ferrariGltf = results[0].value
      if (results[1].status === 'fulfilled') this.aoTexture = results[1].value
      if (results[2].status === 'fulfilled') this.g63Gltf = results[2].value
      else console.warn('[VehicleAssetManager] suv_g63.glb failed:', results[2].reason)
      if (results[3].status === 'fulfilled') this.m2Gltf = results[3].value
      else console.warn('[VehicleAssetManager] sedan_m2.glb failed:', results[3].reason)
      this.ready = Boolean(this.ferrariGltf || this.g63Gltf || this.m2Gltf)
      return this.ready
    } catch (err) {
      console.error('[VehicleAssetManager] Failed to load vehicle GLBs:', err)
      return false
    }
  }

  /**
   * Normalizes any authored GLB vehicle to real-world meter length, sits tyres
   * flush on y = 0, and aligns nose toward -Z.
   */
  normalizeVehicleModel(model, targetLength = 4.65, rotOffsetY = Math.PI) {
    const wrapper = new THREE.Group()
    model.rotation.y = rotOffsetY
    wrapper.add(model)
    wrapper.updateMatrixWorld(true)

    const box = new THREE.Box3().setFromObject(wrapper)
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)

    const longest = Math.max(size.x, size.z) || 1
    const scale = targetLength / longest
    model.scale.multiplyScalar(scale)
    wrapper.updateMatrixWorld(true)

    // Recompute bounds and ground tyres cleanly at y = 0, centered on XZ
    const scaledBox = new THREE.Box3().setFromObject(wrapper)
    const scaledCenter = new THREE.Vector3()
    scaledBox.getCenter(scaledCenter)
    model.position.x -= scaledCenter.x
    model.position.z -= scaledCenter.z
    model.position.y -= scaledBox.min.y
    wrapper.updateMatrixWorld(true)
    return wrapper
  }

  createGLBVehicle(id, paintHex = null) {
    const root = new THREE.Group()
    if (id === 'ferrari_coupe') return this.createHeroCoupe()

    const isG63 = id === 'suv_g63_white' || id === 'suv_g63_black'
    const srcGltf = isG63 ? this.g63Gltf : id === 'sedan_m2' ? this.m2Gltf : null
    if (!srcGltf) return null

    const cloned = srcGltf.scene.clone(true)
    const targetLen = isG63 ? 4.82 : 4.56
    // Check natural orientation: Sketchfab exports usually face +Z -> rotate PI to face -Z
    const norm = this.normalizeVehicleModel(cloned, targetLen, Math.PI)

    const desiredPaint = paintHex !== null ? new THREE.Color(paintHex) : null
    let headlightMat = null
    let taillightMat = null
    const matCache = new Map()

    norm.traverse((obj) => {
      if (!obj.isMesh) return
      obj.castShadow = true
      obj.receiveShadow = true
      if (obj.material) {
        let m = matCache.get(obj.material.uuid)
        if (!m) {
          m = obj.material.clone()
          const mName = (m.name || '').toLowerCase()
          if (desiredPaint && (mName.includes('carpaint') || mName.includes('paint_material'))) {
            m.color.copy(desiredPaint)
            m.metalness = paintHex === 0xedeff2 ? 0.28 : 0.72
            m.roughness = 0.2
            if (m.isMeshPhysicalMaterial) {
              m.clearcoat = 1.0
              m.clearcoatRoughness = 0.05
            }
          }
          // Replace costly full-scene transmission pre-pass with crisp reflective tinted glass
          if (m.isMeshPhysicalMaterial && m.transmission > 0) {
            m.transmission = 0
            m.transparent = true
            m.opacity = mName.includes('red_glass') ? 0.85 : 0.42
            m.depthWrite = false
          }
          if (mName.includes('glass') || mName.includes('window')) {
            m.roughness = 0.05
            m.metalness = 0.1
            if (m.isMeshPhysicalMaterial) {
              m.transmission = 0
              m.transparent = true
              m.opacity = mName.includes('red_glass') ? 0.85 : 0.42
              m.clearcoat = 1.0
              m.depthWrite = false
            }
          }
          if (mName.includes('lightemissive') || mName.includes('lights1')) {
            m.emissive = new THREE.Color(0xfff1cc)
            m.emissiveIntensity = 0.4
            headlightMat = m
          }
          if (mName.includes('red_glass')) {
            m.emissive = new THREE.Color(0xc81c14)
            m.emissiveIntensity = 0.5
            taillightMat = m
          }
          matCache.set(obj.material.uuid, m)
        }
        obj.material = m
      }
    })

    // Collapse hundreds of Sketchfab polySurface* sub-meshes into ~10-15 draw calls per car!
    batchGroupByMaterial(norm)

    root.add(norm)

    // Soft grounded contact AO shadow beneath every production GLB vehicle
    if (this.aoTexture) {
      const ao = new THREE.Mesh(
        new THREE.PlaneGeometry(isG63 ? 2.85 : 2.55, isG63 ? 5.6 : 5.2),
        new THREE.MeshBasicMaterial({
          map: this.aoTexture,
          blending: THREE.MultiplyBlending,
          transparent: true,
          premultipliedAlpha: true,
          depthWrite: false,
        }),
      )
      ao.rotation.x = -Math.PI / 2
      ao.position.y = 0.025
      ao.renderOrder = 2
      root.add(ao)
    }

    root.userData.wheels = []
    root.userData.headlightMat = headlightMat
    root.userData.taillightMat = taillightMat
    root.userData.exhaustTips = isG63
      ? [new THREE.Vector3(0.95, 0.34, 0.65), new THREE.Vector3(-0.95, 0.34, 0.65)] // AMG G63 side pipes!
      : [new THREE.Vector3(-0.52, 0.32, 2.26), new THREE.Vector3(0.52, 0.32, 2.26)] // BMW M2 quad tips
    root.userData.isHeroGLB = true
    return root
  }

  createHeroCoupe() {
    if (!this.ready || !this.ferrariGltf) return null

    const root = new THREE.Group()
    const carModel = this.ferrariGltf.scene.children[0].clone(true)

    // Metallic slate-blue / violet clearcoat automotive paint matching vehicle-reference.png
    const bodyPaint = new THREE.MeshPhysicalMaterial({
      color: 0x5c69a8,
      metalness: 0.88,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    })
    const darkAlloy = new THREE.MeshStandardMaterial({
      color: 0x1d2026,
      metalness: 0.92,
      roughness: 0.22,
    })
    const violetCaliper = new THREE.MeshStandardMaterial({
      color: 0x6a3fa0,
      metalness: 0.65,
      roughness: 0.28,
    })
    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x121418,
      metalness: 0.4,
      roughness: 0.35,
    })
    const tintedGlass = new THREE.MeshPhysicalMaterial({
      color: 0x101820,
      metalness: 0.15,
      roughness: 0.06,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      clearcoat: 1.0,
    })
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff5dc,
      emissive: 0xfff0c8,
      emissiveIntensity: 1.6,
      roughness: 0.12,
    })
    const taillightMat = new THREE.MeshStandardMaterial({
      color: 0xff2b1f,
      emissive: 0xd91810,
      emissiveIntensity: 1.5,
      roughness: 0.18,
    })

    const applyByName = (name, mat) => {
      const obj = carModel.getObjectByName(name)
      if (obj) obj.material = mat
    }

    carModel.traverse((obj) => {
      if (!obj.isMesh) return
      obj.castShadow = true
      obj.receiveShadow = true
      const mName = obj.material?.name || ''
      if (obj.name === 'body' || mName === 'Body_Color') obj.material = bodyPaint
      else if (obj.name === 'glass' || mName === 'Glass_Gray') obj.material = tintedGlass
      else if (obj.name.startsWith('rim_') || obj.name === 'centre') obj.material = darkAlloy
      else if (obj.name === 'brake') obj.material = violetCaliper
      else if (obj.name === 'carbon_fibre_trim' || obj.name === 'carbon fibre' || mName === 'Carbon_Fiber') obj.material = carbonMat
      else if (obj.name === 'leds' || obj.name === 'lights' || mName === 'Projector_Glass') obj.material = headlightMat
      else if (obj.name === 'lights_red' || mName === 'Taillight_Glass') obj.material = taillightMat
    })
    applyByName('body', bodyPaint)
    applyByName('rim_fl', darkAlloy)
    applyByName('rim_fr', darkAlloy)
    applyByName('rim_rl', darkAlloy)
    applyByName('rim_rr', darkAlloy)

    // Ferrari GLB nose already faces -Z in local coordinates, matching gameplay driving formula (-speed * forwardZ)
    carModel.rotation.y = 0
    // Realistic scale matching the 1.85m-tall crew members
    carModel.scale.setScalar(1.06)
    root.add(carModel)

    // Real soft contact shadow underneath the car using ferrari_ao.png
    if (this.aoTexture) {
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.655 * 4 * 1.06, 1.3 * 4 * 1.06),
        new THREE.MeshBasicMaterial({
          map: this.aoTexture,
          blending: THREE.MultiplyBlending,
          transparent: true,
          premultipliedAlpha: true,
          depthWrite: false,
        }),
      )
      shadow.rotation.x = -Math.PI / 2
      shadow.position.y = 0.03
      shadow.renderOrder = 2
      root.add(shadow)
    }

    // Grab front/rear wheel groups so driving steers and spins wheels smoothly
    const wheelRefs = []
    for (const [key, isFront] of [['wheel_fl', true], ['wheel_fr', true], ['wheel_rl', false], ['wheel_rr', false]]) {
      const w = carModel.getObjectByName(key)
      if (w) wheelRefs.push({ pivot: w, front: isFront, baseRotY: w.rotation.y })
    }
    root.userData.wheels = wheelRefs
    root.userData.headlightMat = headlightMat
    root.userData.taillightMat = taillightMat
    root.userData.exhaustTips = [
      new THREE.Vector3(-0.14, 0.34, 2.28),
      new THREE.Vector3(0, 0.34, 2.28),
      new THREE.Vector3(0.14, 0.34, 2.28),
    ]
    root.userData.isHeroGLB = true
    return root
  }
}

/**
 * Shared detailed wheel assembly for procedural Indian traffic & parked vehicles.
 */
function addCarWheel(parent, x, y, z, radius = 0.34, width = 0.22) {
  const wheelGroup = new THREE.Group()
  wheelGroup.position.set(x, y, z)
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x181a1d, roughness: 0.88, metalness: 0.05 })
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xaab0b8, roughness: 0.26, metalness: 0.86 })
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.4, metalness: 0.65 })

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), tireMat)
  tire.rotation.z = Math.PI / 2
  tire.castShadow = true
  wheelGroup.add(tire)

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 16), rimMat)
  rim.rotation.z = Math.PI / 2
  wheelGroup.add(rim)

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.04, 12), hubMat)
  hub.rotation.z = Math.PI / 2
  wheelGroup.add(hub)

  parent.add(wheelGroup)
  return wheelGroup
}

/**
 * Sculpted extruded Indian sedan/hatchback (Swift/Dzire style) for realistic road traffic.
 */
export function createTrafficSedan(color = 0xe3e1d9) {
  const g = new THREE.Group()
  const paint = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.52,
    roughness: 0.28,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  })
  const trim = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.72, metalness: 0.2 })
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x21303b,
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 0.9,
  })
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: 0xffe4aa,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  })
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xcc2218,
    emissive: 0x99120c,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  })

  // Side silhouette extruded across car width
  const shape = new THREE.Shape()
  shape.moveTo(-2.12, 0.34)
  shape.lineTo(-2.12, 0.78)
  shape.quadraticCurveTo(-2.0, 0.92, -1.18, 0.96)   // hood
  shape.lineTo(-0.56, 1.44)                          // windshield
  shape.lineTo(0.86, 1.46)                           // roofline
  shape.lineTo(1.52, 0.98)                           // rear glass
  shape.lineTo(2.04, 0.90)                           // trunk deck
  shape.lineTo(2.12, 0.70)
  shape.lineTo(2.12, 0.34)
  shape.closePath()

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.66,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.07,
    bevelThickness: 0.07,
  })
  bodyGeo.center()
  // Align so nose points toward -Z (consistent with TrafficSystem lookAt + rotateY)
  bodyGeo.rotateY(Math.PI / 2)
  const body = new THREE.Mesh(bodyGeo, paint)
  body.position.y = 0.91
  body.castShadow = true
  body.receiveShadow = true
  g.add(body)

  // Window belt recess band
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.42, 0.72), glass)
  frontGlass.position.set(0, 1.24, -0.78)
  frontGlass.rotation.x = 0.72
  g.add(frontGlass)

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.4, 0.68), glass)
  rearGlass.position.set(0, 1.24, 1.1)
  rearGlass.rotation.x = -0.68
  g.add(rearGlass)

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.34, 1.66), glass)
  sideWin.position.set(0, 1.24, 0.16)
  g.add(sideWin)

  // Bumpers, grille, license plate
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.1), trim)
  grille.position.set(0, 0.62, -2.17)
  g.add(grille)

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.18, 0.18), trim)
  frontBumper.position.set(0, 0.42, -2.13)
  g.add(frontBumper)

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.18, 0.18), trim)
  rearBumper.position.set(0, 0.44, 2.13)
  g.add(rearBumper)

  // Lights & mirrors
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.1), headMat)
    hl.position.set(s * 0.64, 0.76, -2.16)
    g.add(hl)
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.1), tailMat)
    tl.position.set(s * 0.64, 0.78, 2.16)
    g.add(tl)
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.14), paint)
    mirror.position.set(s * 0.96, 1.04, -0.58)
    g.add(mirror)
  }

  // Wheels
  const wheels = [
    addCarWheel(g, -0.84, 0.34, -1.32, 0.34, 0.22),
    addCarWheel(g, 0.84, 0.34, -1.32, 0.34, 0.22),
    addCarWheel(g, -0.84, 0.34, 1.32, 0.34, 0.22),
    addCarWheel(g, 0.84, 0.34, 1.32, 0.34, 0.22),
  ]
  g.userData.wheels = wheels
  return g
}

/**
 * Iconic Indian yellow-and-green auto-rickshaw for authentic coastal Odisha streets.
 */
export function createAutoRickshaw() {
  const g = new THREE.Group()
  const green = new THREE.MeshStandardMaterial({ color: 0x1e5c34, roughness: 0.42, metalness: 0.22 })
  const yellow = new THREE.MeshStandardMaterial({ color: 0xdba822, roughness: 0.48, metalness: 0.12 })
  const canvasTop = new THREE.MeshStandardMaterial({ color: 0x262928, roughness: 0.92 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x191c1e, roughness: 0.75 })
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9ab3bf, roughness: 0.12, transparent: true, opacity: 0.65 })
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffe09c, emissiveIntensity: 0.8 })

  // Lower green body
  const rearTub = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.62, 1.56), green)
  rearTub.position.set(0, 0.56, 0.36)
  rearTub.castShadow = true
  g.add(rearTub)

  // Yellow nose cowl
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.78, 0.78), yellow)
  nose.position.set(0, 0.64, -0.78)
  nose.castShadow = true
  g.add(nose)

  // Rounded yellow stripe + canopy posts
  const midBand = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.18, 1.58), yellow)
  midBand.position.set(0, 0.92, 0.36)
  g.add(midBand)

  // Windshield frame
  const ws = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.56, 0.06), glass)
  ws.position.set(0, 1.24, -0.68)
  ws.rotation.x = 0.25
  g.add(ws)

  for (const [px, pz] of [[-0.6, -0.35], [0.6, -0.35], [-0.6, 1.05], [0.6, 1.05]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 8), dark)
    post.position.set(px, 1.32, pz)
    g.add(post)
  }

  // Curved canvas roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.18, 2.02), canvasTop)
  roof.position.set(0, 1.72, 0.12)
  roof.castShadow = true
  g.add(roof)

  // Round headlight
  const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), headMat)
  hl.rotation.x = Math.PI / 2
  hl.position.set(0, 0.76, -1.2)
  g.add(hl)

  // 3 wheels (1 front, 2 rear)
  const wheels = [
    addCarWheel(g, 0, 0.24, -1.0, 0.24, 0.14),
    addCarWheel(g, -0.64, 0.24, 0.72, 0.24, 0.14),
    addCarWheel(g, 0.64, 0.24, 0.72, 0.24, 0.14),
  ]
  g.userData.wheels = wheels
  return g
}

/**
 * Detailed Indian commuter motorcycle (Splendor/Pulsar silhouette) for campus parking & street life.
 */
export function createMotorcycle(tankColor = 0x9b2620) {
  const g = new THREE.Group()
  const paint = new THREE.MeshPhysicalMaterial({ color: tankColor, metalness: 0.55, roughness: 0.28, clearcoat: 0.8 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.65, metalness: 0.35 })
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc8cfd6, roughness: 0.18, metalness: 0.92 })
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.88 })

  // Wheels
  addCarWheel(g, 0, 0.32, -0.66, 0.32, 0.11)
  addCarWheel(g, 0, 0.32, 0.66, 0.32, 0.12)

  // Front fork tubes
  for (const s of [-0.075, 0.075]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 8), chrome)
    fork.position.set(s, 0.62, -0.52)
    fork.rotation.x = 0.34
    g.add(fork)
  }

  // Handlebars + mirrors
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 8), chrome)
  bar.rotation.z = Math.PI / 2
  bar.position.set(0, 0.98, -0.36)
  g.add(bar)

  // Headlight fairing
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.24), paint)
  hl.position.set(0, 0.84, -0.56)
  g.add(hl)

  // Engine block + exhaust
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.42), dark)
  engine.position.set(0, 0.44, -0.02)
  engine.castShadow = true
  g.add(engine)

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.92, 10), chrome)
  exhaust.rotation.x = Math.PI / 2 - 0.12
  exhaust.position.set(0.18, 0.34, 0.36)
  g.add(exhaust)

  // Sculpted fuel tank
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.52), paint)
  tank.position.set(0, 0.82, -0.14)
  tank.castShadow = true
  g.add(tank)

  // Long commuter seat + rear grab rail
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.72), seatMat)
  seat.position.set(0, 0.76, 0.36)
  seat.castShadow = true
  g.add(seat)

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.34), paint)
  tail.position.set(0, 0.74, 0.72)
  g.add(tail)

  // Side kick-stand subtle lean
  g.rotation.z = 0.06
  return g
}
