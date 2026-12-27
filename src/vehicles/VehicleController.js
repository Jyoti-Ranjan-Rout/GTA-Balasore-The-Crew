import * as THREE from 'three'
import { resolveVehicleCollisions } from './CollisionSystem.js'
import { sampleGroundHeight } from './VehicleSuspension.js'

/**
 * Reusable Vehicle Physics Controller supporting BOTH:
 * - 4-wheeled Cars/SUVs/MPVs (5-speed gearbox, 4-wheel spring-damper suspension,
 *   weight transfer, handbrake slide, steering knuckles).
 * - 2-wheeled Motorcycles/Scooters (counter-lean banking up to ~28deg, handlebar fork
 *   steering, assisted low-speed stability, front/rear suspension heave & pitch,
 *   rider leaning).
 *
 * Works across every registered vehicle in the world without duplicating control code.
 */
export class VehicleController {
  constructor(suspensionSolver) {
    this.suspension = suspensionSolver
    this.vx = 0
    this.vz = 0
    this.angularVel = 0
    this.steer = 0
    this.lean = 0
    this.speed = 0
    this.rpmNorm = 0
    this.gear = 1
    this.slipAmount = 0
    this.wheelSpin = 0
    this.bikeHeave = 0
    this.bikeHeaveVel = 0
    this.bikePitch = 0
  }

  reset() {
    this.vx = 0
    this.vz = 0
    this.angularVel = 0
    this.steer = 0
    this.lean = 0
    this.speed = 0
    this.rpmNorm = 0
    this.gear = 1
    this.slipAmount = 0
    this.bikeHeave = 0
    this.bikeHeaveVel = 0
    this.bikePitch = 0
  }

  /**
   * @param {object} entity   { mesh, spec }
   * @param {object} input    { throttle, brakeReverse, steerInput, handbrake, isSpeedCrew }
   * @param {number} dt
   * @param {Array}  otherVehicles   Array of { mesh, spec, ... } for OBB collisions
   * @param {Array}  staticColliders Array of Box3 building/wall colliders
   * @param {THREE.Object3D|null} riderMesh
   */
  update(entity, input, dt, otherVehicles, staticColliders, riderMesh = null) {
    const mesh = entity.mesh
    const spec = entity.spec
    const isBike = spec.type === 'bike'
    const safeDt = Math.min(dt, 0.04)

    // Tune shared suspension solver to this specific vehicle's spring/damper profile
    if (!isBike) {
      this.suspension.stiffness = spec.suspension.stiffness
      this.suspension.damping = spec.suspension.damping
      this.suspension.maxTravel = spec.suspension.maxTravel
      this.suspension.halfWheelbase = spec.wheelbase * 0.5
      this.suspension.halfTrack = spec.halfW * 0.86
    }

    const fwdX = -Math.sin(mesh.rotation.y)
    const fwdZ = -Math.cos(mesh.rotation.y)
    const rightX = Math.cos(mesh.rotation.y)
    const rightZ = -Math.sin(mesh.rotation.y)

    let forwardVel = this.vx * fwdX + this.vz * fwdZ
    let lateralVel = this.vx * rightX + this.vz * rightZ
    const absSpd = Math.abs(forwardVel)

    // Simulated gearbox (5 gears for cars, 4 for cruiser bike, CVT smooth curve for scooter)
    const maxForward = spec.maxSpeed * (input.isSpeedCrew ? 1.12 : 1.0)
    const gears = isBike ? (spec.isScooter ? 1 : 4) : 5
    if (forwardVel < -0.5) {
      this.gear = 0
      this.rpmNorm = THREE.MathUtils.clamp(absSpd / spec.reverseSpeed, 0.15, 0.9)
    } else if (gears === 1) {
      this.gear = 1
      this.rpmNorm = THREE.MathUtils.clamp(0.18 + (absSpd / maxForward) * 0.82, 0.18, 1.0)
    } else {
      this.gear = Math.min(gears, Math.max(1, Math.floor((absSpd / maxForward) * gears) + 1))
      const gFloor = (this.gear - 1) * (maxForward / gears)
      const gSpan = maxForward / gears
      this.rpmNorm = THREE.MathUtils.clamp(0.2 + ((absSpd - gFloor) / gSpan) * 0.78, 0.2, 1.0)
    }

    const torqueMult = input.isSpeedCrew ? 1.14 : 1.0
    const engineAccel = (spec.accel - (this.gear > 1 ? (this.gear - 1) * 1.15 : 0)) * torqueMult
    const braking = (input.brakeReverse && forwardVel > 0.7) || (input.handbrake && !isBike)

    if (input.throttle) forwardVel += engineAccel * safeDt
    if (input.brakeReverse) {
      if (forwardVel > 0.6) forwardVel -= spec.brake * safeDt
      else forwardVel -= (isBike ? 4.2 : 10.5) * safeDt
    }
    if (input.handbrake && !isBike) {
      forwardVel *= Math.pow(0.92, safeDt * 60)
    }

    // Rolling resistance + aerodynamic drag
    const drag = (isBike ? 0.015 : 0.012) * forwardVel * Math.abs(forwardVel) + 0.36 * forwardVel
    forwardVel -= drag * safeDt
    if (!input.throttle && !input.brakeReverse && Math.abs(forwardVel) < 0.16) forwardVel = 0
    forwardVel = THREE.MathUtils.clamp(forwardVel, -spec.reverseSpeed, maxForward)

    // Speed-sensitive steering response
    const steerSens = isBike
      ? 1.0 / (1.0 + absSpd * 0.048)
      : 1.0 / (1.0 + absSpd * 0.032)
    this.steer = THREE.MathUtils.lerp(
      this.steer,
      input.steerInput * spec.steerMax * steerSens,
      1 - Math.exp(-(isBike ? 11 : 9) * safeDt),
    )

    // Lateral tire grip (bikes track tighter; car handbrake drops rear grip for drift)
    const grip = isBike ? 11.5 : input.handbrake ? 2.2 : 9.4
    lateralVel *= Math.exp(-grip * safeDt)

    this.vx = fwdX * forwardVel + rightX * lateralVel
    this.vz = fwdZ * forwardVel + rightZ * lateralVel

    const turnDir = forwardVel >= -0.08 ? 1 : -1
    const turnScale = isBike ? 3.8 : 5.2
    const steerYawRate = -this.steer * (Math.min(absSpd, 14) / turnScale) * turnDir
    this.angularVel *= Math.exp(-6.5 * safeDt)
    mesh.rotation.y += (steerYawRate + this.angularVel) * safeDt

    // Integrate world position & clamp to world bounds
    mesh.position.x = THREE.MathUtils.clamp(mesh.position.x + this.vx * safeDt, -242, 242)
    mesh.position.z = THREE.MathUtils.clamp(mesh.position.z + this.vz * safeDt, -415, 215)

    // Resolve SAT OBB collisions against static buildings/walls AND all other vehicles
    const body = {
      position: mesh.position,
      rotation: mesh.rotation,
      vx: this.vx,
      vz: this.vz,
      angularVel: this.angularVel,
      halfW: spec.halfW,
      halfL: spec.halfL,
      mass: spec.mass,
    }
    const hits = resolveVehicleCollisions(body, otherVehicles, staticColliders)
    this.vx = body.vx
    this.vz = body.vz
    this.angularVel = body.angularVel

    // Recompute signed forward speed after collision response
    const nfx = -Math.sin(mesh.rotation.y)
    const nfz = -Math.cos(mesh.rotation.y)
    this.speed = this.vx * nfx + this.vz * nfz

    // Apply car 4-wheel suspension OR motorcycle lean & assisted low-speed balance!
    if (isBike) {
      const groundH = sampleGroundHeight(mesh.position.x, mesh.position.z) - 0.08
      this.bikeHeaveVel += ((groundH - this.bikeHeave) * spec.suspension.stiffness - this.bikeHeaveVel * spec.suspension.damping) * safeDt
      this.bikeHeave = THREE.MathUtils.clamp(this.bikeHeave + this.bikeHeaveVel * safeDt, -spec.suspension.maxTravel, spec.suspension.maxTravel)
      mesh.position.y = this.bikeHeave

      // Counter-lean proportional to speed & steer; auto-balances upright cleanly when stopped!
      const speedFactor = THREE.MathUtils.clamp(absSpd / 8.0, 0, 1)
      const targetLean = -this.steer * spec.maxLean * 1.4 * speedFactor
      this.lean = THREE.MathUtils.lerp(this.lean, targetLean, 1 - Math.exp(-9 * safeDt))

      const targetPitch = THREE.MathUtils.clamp((input.throttle ? 0.032 : 0) - (braking ? 0.055 : 0), -0.07, 0.05)
      this.bikePitch = THREE.MathUtils.lerp(this.bikePitch, targetPitch, 1 - Math.exp(-8 * safeDt))

      mesh.rotation.z = this.lean
      mesh.rotation.x = this.bikePitch

      // Turn front fork & handlebars physically
      if (mesh.userData.frontFork) {
        mesh.userData.frontFork.rotation.y = -this.steer * 0.85
      }

      // Keep visible seated rider synced & leaning into corners with the motorcycle!
      if (riderMesh && spec.riderSeat) {
        riderMesh.visible = true
        const seat = new THREE.Vector3(spec.riderSeat.x, spec.riderSeat.y, spec.riderSeat.z)
        seat.applyEuler(new THREE.Euler(mesh.rotation.x, mesh.rotation.y, mesh.rotation.z, 'YXZ'))
        riderMesh.position.copy(mesh.position).add(seat)
        riderMesh.rotation.set(mesh.rotation.x, mesh.rotation.y + Math.PI, -this.lean * 0.92, 'YXZ')
        riderMesh.userData.applyBikeRiderPose?.(this.steer, this.lean, spec.isScooter)
      }
    } else {
      this.lean = 0
      this.suspension.update(mesh, this.speed, this.steer, safeDt, braking)
    }

    // Spin wheels proportionally to real velocity
    this.wheelSpin += (this.speed * safeDt) / spec.wheelRadius
    if (mesh.userData.wheels) {
      for (const w of mesh.userData.wheels) {
        if (!w.pivot) continue
        w.pivot.rotation.x = -this.wheelSpin
        if (w.front) {
          w.pivot.rotation.y = THREE.MathUtils.lerp(w.pivot.rotation.y, (w.baseRotY || 0) - this.steer * 0.6, safeDt * 12)
        }
      }
    }

    this.slipAmount = isBike
      ? Math.abs(lateralVel) / 8 + (braking && absSpd > 8 ? 0.35 : 0)
      : Math.abs(lateralVel) / 6 + (input.handbrake && absSpd > 3 ? 0.8 : 0) + (braking && absSpd > 8 ? 0.5 : 0)

    return hits
  }
}
