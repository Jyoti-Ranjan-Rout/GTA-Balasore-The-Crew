import * as THREE from 'three'

/**
 * Samples actual world road/terrain surface elevation beneath each wheel.
 * Includes BSE campus speed breakers (z = -96 & z = -104) and sidewalk curbs (|x| > 9.1).
 */
export function sampleGroundHeight(x, z) {
  let y = 0.08
  // Sidewalk elevation along main road
  if (Math.abs(x) > 9.0 && Math.abs(x) < 12.6 && z > -285 && z < 195 && Math.abs(z + 145) > 7.5) {
    y = 0.18
  }
  // Yellow speed-breaker rumble strips outside BSE Entrance Gate
  for (const sz of [-96, -104]) {
    const dz = Math.abs(z - sz)
    if (dz < 0.55 && Math.abs(x) < 9.0) {
      y = Math.max(y, 0.08 + Math.cos((dz / 0.55) * (Math.PI / 2)) * 0.11)
    }
  }
  return y
}

/**
 * Physically based 4-wheel spring-damper suspension & chassis weight-transfer solver.
 * Computes independent corner wheel compression (FL, FR, RL, RR) using Hooke's law + damping:
 *   F = k * (restLen - len) - c * compressionVel
 * Produces natural chassis heave, pitch (accel squat / brake dive), roll (cornering G-force),
 * and speed-breaker bump reaction.
 */
export class VehicleSuspension {
  constructor() {
    this.stiffness = 68       // Spring rate k
    this.damping = 12.5       // Shock absorber damping c
    this.restHeight = 0.0     // Neutral heave offset
    this.maxTravel = 0.14
    this.halfTrack = 0.88
    this.halfWheelbase = 1.32

    this.heave = 0
    this.heaveVel = 0
    this.pitch = 0
    this.pitchVel = 0
    this.roll = 0
    this.rollVel = 0
    this.prevSpeed = 0
    this.wheelCompressions = [0, 0, 0, 0]
  }

  /**
   * @param {THREE.Object3D} vehicle
   * @param {number} forwardSpeed  Signed longitudinal speed (m/s)
   * @param {number} steer         Normalized steer angle (-1..1)
   * @param {number} dt            Delta time (s)
   * @param {boolean} braking      Whether brake/handbrake is active
   */
  update(vehicle, forwardSpeed, steer, dt, braking = false) {
    const clampedDt = Math.min(dt, 0.04)
    const accel = (forwardSpeed - this.prevSpeed) / Math.max(clampedDt, 0.008)
    this.prevSpeed = forwardSpeed

    const cos = Math.cos(vehicle.rotation.y)
    const sin = Math.sin(vehicle.rotation.y)
    // World wheel contact points (FL, FR, RL, RR) for nose facing -Z
    const localWheels = [
      [-this.halfTrack, -this.halfWheelbase],
      [this.halfTrack, -this.halfWheelbase],
      [-this.halfTrack, this.halfWheelbase],
      [this.halfTrack, this.halfWheelbase],
    ]
    let sumH = 0
    for (let i = 0; i < 4; i++) {
      const lx = localWheels[i][0]
      const lz = localWheels[i][1]
      const wx = vehicle.position.x + lx * cos + lz * sin
      const wz = vehicle.position.z - lx * sin + lz * cos
      const h = sampleGroundHeight(wx, wz) - 0.08
      this.wheelCompressions[i] = h
      sumH += h
    }
    const targetHeave = sumH * 0.25
    const frontAvg = (this.wheelCompressions[0] + this.wheelCompressions[1]) * 0.5
    const rearAvg = (this.wheelCompressions[2] + this.wheelCompressions[3]) * 0.5
    const leftAvg = (this.wheelCompressions[0] + this.wheelCompressions[2]) * 0.5
    const rightAvg = (this.wheelCompressions[1] + this.wheelCompressions[3]) * 0.5

    // Longitudinal weight transfer: squat nose UP on accel (+pitch), dive nose DOWN on brake (-pitch)
    const accelPitch = THREE.MathUtils.clamp(accel * 0.0042 - (braking && forwardSpeed > 1 ? 0.025 : 0), -0.055, 0.048)
    const roadPitch = Math.atan2(frontAvg - rearAvg, this.halfWheelbase * 2) * 0.8
    const targetPitch = THREE.MathUtils.clamp(accelPitch + roadPitch, -0.08, 0.08)

    // Lateral centripetal body roll during cornering
    const latForce = forwardSpeed * Math.abs(forwardSpeed) * steer * 0.00055
    const roadRoll = Math.atan2(leftAvg - rightAvg, this.halfTrack * 2) * 0.8
    const targetRoll = THREE.MathUtils.clamp(latForce + roadRoll, -0.09, 0.09)

    // Integrate spring-damper ODEs
    this.heaveVel += ((targetHeave - this.heave) * this.stiffness - this.heaveVel * this.damping) * clampedDt
    this.heave = THREE.MathUtils.clamp(this.heave + this.heaveVel * clampedDt, -this.maxTravel, this.maxTravel)

    this.pitchVel += ((targetPitch - this.pitch) * this.stiffness - this.pitchVel * this.damping) * clampedDt
    this.pitch = THREE.MathUtils.clamp(this.pitch + this.pitchVel * clampedDt, -0.1, 0.1)

    this.rollVel += ((targetRoll - this.roll) * this.stiffness - this.rollVel * this.damping) * clampedDt
    this.roll = THREE.MathUtils.clamp(this.roll + this.rollVel * clampedDt, -0.11, 0.11)

    vehicle.rotation.x = this.pitch
    vehicle.rotation.z = this.roll
    vehicle.position.y = 0.08 + this.heave

    vehicle.userData.suspension = {
      heave: this.heave,
      pitch: this.pitch,
      roll: this.roll,
      wheels: this.wheelCompressions,
      travel: this.heave,
    }
  }
}
