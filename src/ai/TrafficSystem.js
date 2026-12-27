import * as THREE from 'three'
import { getVehicleSpec } from '../vehicles/VehicleRegistry.js'

/**
 * Indian Left-Side Driving spline traffic powered by real authored GLB vehicles
 * (zero primitive BoxGeometry car placeholders!).
 * - Keeps safe following distances & intersection yielding at z = -145.
 * - Supports post-collision impulse recovery & smooth braking/acceleration.
 * - Reuses loaded GLB models with paint color variation for low GPU/RAM cost.
 */
export class RoadSplineTraffic {
  constructor(scene, options = {}) {
    this.scene = scene
    this.maxVehicles = options.maxVehicles || 6
    this.vehicles = []
    this.vehicleManager = null
    this.prevPos = new THREE.Vector3()
    this.aheadPos = new THREE.Vector3()

    // True Indian LEFT-SIDE driving lanes!
    this.curves = [
      // Heading -Z (southbound toward BSE Gate): LEFT side is +X (+4.5)
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(4.5, 0.08, 160),
        new THREE.Vector3(4.5, 0.08, 20),
        new THREE.Vector3(4.5, 0.08, -110),
        new THREE.Vector3(4.5, 0.08, -290),
      ], false, 'catmullrom', 0.1),
      // Heading +Z (northbound away from gate): LEFT side is -X (-4.5)
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.5, 0.08, -290),
        new THREE.Vector3(-4.5, 0.08, -110),
        new THREE.Vector3(-4.5, 0.08, 20),
        new THREE.Vector3(-4.5, 0.08, 160),
      ], false, 'catmullrom', 0.1),
      // Crossroad heading +X (eastbound): LEFT side is -Z (-141.6)
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-210, 0.08, -141.6),
        new THREE.Vector3(-60, 0.08, -141.6),
        new THREE.Vector3(60, 0.08, -141.6),
        new THREE.Vector3(210, 0.08, -141.6),
      ], false, 'catmullrom', 0.1),
      // Crossroad heading -X (westbound): LEFT side is +Z (-148.4)
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(210, 0.08, -148.4),
        new THREE.Vector3(60, 0.08, -148.4),
        new THREE.Vector3(-60, 0.08, -148.4),
        new THREE.Vector3(-210, 0.08, -148.4),
      ], false, 'catmullrom', 0.1),
    ]
  }

  /**
   * Populates traffic slots using real authored production GLB vehicles
   * once VehicleAssetManager finishes loading.
   */
  attachVehicleManager(manager) {
    this.vehicleManager = manager
    this.clear()
    if (!manager?.ready) return

    const trafficDefs = [
      { id: 'sedan_m2', color: 0xd9dbe0 },        // White BMW M2 Coupe
      { id: 'suv_g63_white', color: 0xc8ccd2 },   // Silver G 63 SUV
      { id: 'sedan_m2', color: 0x8f2924 },        // Crimson M2 Coupe
      { id: 'suv_g63_black', color: 0x1e252e },   // Slate Black G 63 SUV
      { id: 'sedan_m2', color: 0x2c4b6e },        // Deep Blue M2 Coupe
      { id: 'suv_g63_white', color: 0x454f56 },   // Gunmetal G 63 SUV
    ]

    for (let i = 0; i < trafficDefs.length; i++) {
      const def = trafficDefs[i]
      const mesh = manager.createGLBVehicle(def.id, def.color)
      if (!mesh) continue
      const spec = getVehicleSpec(def.id)
      const curveIndex = i % this.curves.length
      // Spread spawn positions far clear of the player's parked vehicles around z = -10..-45
      const progress = ((i * 0.27 + 0.12) % 0.78) + 0.05
      const baseSpeed = 0.02 + (i % 3) * 0.004

      const pt = this.curves[curveIndex].getPointAt(progress)
      mesh.position.copy(pt)
      mesh.visible = i < this.maxVehicles
      this.scene.add(mesh)

      this.vehicles.push({
        id: def.id,
        spec,
        mesh,
        curve: this.curves[curveIndex],
        curveIndex,
        progress,
        baseSpeed,
        currentSpeed: baseSpeed,
        activeSlot: i < this.maxVehicles,
        isTraffic: true,
        isParked: false,
        halfW: spec.halfW,
        halfL: spec.halfL,
        mass: spec.mass,
        vx: 0,
        vz: 0,
        offsetX: 0,
        offsetZ: 0,
        impactVx: 0,
        impactVz: 0,
        stunTimer: 0,
      })
    }
  }

  clear() {
    for (const v of this.vehicles) this.scene.remove(v.mesh)
    this.vehicles = []
  }

  setQuality(maxVehicles) {
    this.maxVehicles = maxVehicles
    this.vehicles.forEach((v, i) => {
      v.activeSlot = i < this.maxVehicles
      if (!v.activeSlot) v.mesh.visible = false
    })
  }

  /**
   * Detaches a traffic car into player control when commandeered with E.
   */
  detachForPlayer(entity) {
    const idx = this.vehicles.indexOf(entity)
    if (idx !== -1) this.vehicles.splice(idx, 1)
    entity.isTraffic = false
    entity.isParked = false
  }

  update(dt, playerPosition = null) {
    const safeDt = Math.min(dt, 0.05)

    for (let i = 0; i < this.vehicles.length; i++) {
      const t = this.vehicles[i]
      if (!t.activeSlot) continue

      if (t.stunTimer > 0) {
        t.stunTimer -= safeDt
        t.offsetX += t.impactVx * safeDt
        t.offsetZ += t.impactVz * safeDt
        t.impactVx *= Math.pow(0.88, safeDt * 60)
        t.impactVz *= Math.pow(0.88, safeDt * 60)
      } else {
        t.offsetX = THREE.MathUtils.lerp(t.offsetX, 0, safeDt * 0.9)
        t.offsetZ = THREE.MathUtils.lerp(t.offsetZ, 0, safeDt * 0.9)
      }

      let shouldBrake = t.stunTimer > 0

      // Following distance & intersection yield
      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j || !this.vehicles[j].activeSlot) continue
        const other = this.vehicles[j]
        if (t.curve === other.curve) {
          let aheadDist = other.progress - t.progress
          if (aheadDist < -0.5) aheadDist += 1
          if (aheadDist > 0 && aheadDist < 0.075) shouldBrake = true
        } else {
          const distToCross = Math.hypot(t.mesh.position.x, t.mesh.position.z + 145)
          const otherDistToCross = Math.hypot(other.mesh.position.x, other.mesh.position.z + 145)
          if (distToCross > 6 && distToCross < 18 && otherDistToCross < 11) shouldBrake = true
        }
      }

      if (playerPosition) {
        const dx = playerPosition.x - t.mesh.position.x
        const dz = playerPosition.z - t.mesh.position.z
        const dist = Math.hypot(dx, dz)
        if (dist < 11) {
          const fwdX = -Math.sin(t.mesh.rotation.y)
          const fwdZ = -Math.cos(t.mesh.rotation.y)
          if ((dx * fwdX + dz * fwdZ) / Math.max(dist, 0.01) > 0.65) shouldBrake = true
        }
      }

      const targetSpeed = shouldBrake ? 0 : t.baseSpeed
      t.currentSpeed = THREE.MathUtils.lerp(
        t.currentSpeed,
        targetSpeed,
        1 - Math.exp(-(shouldBrake ? 7.5 : 2.6) * safeDt),
      )

      const prevP = Math.max(0, Math.min(1, t.progress))
      t.curve.getPointAt(prevP, this.prevPos)

      t.progress += t.currentSpeed * safeDt
      if (t.progress > 1.0) {
        t.progress = 0.0
        t.offsetX = t.offsetZ = 0
      }

      const p = Math.max(0, Math.min(1, t.progress))
      const point = t.curve.getPointAt(p)
      t.curve.getPointAt(Math.min(1, p + 0.012), this.aheadPos)

      t.vx = (point.x - this.prevPos.x) / Math.max(safeDt, 0.008) + t.impactVx
      t.vz = (point.z - this.prevPos.z) / Math.max(safeDt, 0.008) + t.impactVz

      t.mesh.position.set(point.x + t.offsetX, point.y, point.z + t.offsetZ)
      if (t.stunTimer <= 0.4) {
        t.mesh.lookAt(this.aheadPos.x + t.offsetX, this.aheadPos.y, this.aheadPos.z + t.offsetZ)
        t.mesh.rotateY(Math.PI) // GLBs face -Z locally
      }
    }
  }
}
