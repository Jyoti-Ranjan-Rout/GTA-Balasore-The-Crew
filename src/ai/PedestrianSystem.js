import * as THREE from 'three'

const PED_PALETTE = [
  { shirt: 0x3b5875, pants: 0x262c34, skin: 0xb8825d, beard: false, headwear: true, hatColor: 0x1a1715 },
  { shirt: 0x9e4338, pants: 0x22262c, skin: 0xa46c49, beard: true, headwear: true, hatColor: 0x141210 },
  { shirt: 0xd4ccb8, pants: 0x2a333d, skin: 0xc28f6a, beard: false, headwear: true, hatColor: 0x1e1c1a },
  { shirt: 0x4b6e49, pants: 0x252423, skin: 0x8f5b3f, beard: true, headwear: true, hatColor: 0x181512 },
  { shirt: 0x5c4c70, pants: 0x202730, skin: 0xbc8661, beard: false, headwear: true, hatColor: 0x1c1a18 },
  { shirt: 0x8c6d42, pants: 0x22272e, skin: 0x9c6745, beard: true, headwear: true, hatColor: 0x151311 },
]

/**
 * Steering-based campus pedestrian AI with:
 * - Sidewalk lane navigation
 * - Separation force (avoids pedestrians overlapping each other)
 * - Obstacle/vehicle avoidance & reactive flee
 * - Idle pauses + speed-synchronized skeletal animation
 */
export class PedestrianSystem {
  constructor(scene, options = {}) {
    this.scene = scene
    this.count = options.count || 10
    this.poolSize = 14
    this.people = []
    this.characterManager = null
    this.colliders = []
  }

  setCharacterManager(manager) {
    this.characterManager = manager
  }

  setColliders(colliders) {
    this.colliders = colliders || []
  }

  setQuality(count) {
    this.count = Math.min(this.poolSize, count)
    this.people.forEach((person, index) => {
      person.userData.activeSlot = index < this.count
      person.visible = person.userData.activeSlot
    })
  }

  clear() {
    for (const p of this.people) {
      this.scene.remove(p)
      this.characterManager?.disposeObject?.(p)
    }
    this.people = []
  }

  spawn() {
    this.clear()
    if (!this.characterManager?.ready) return

    for (let i = 0; i < this.poolSize; i++) {
      const style = PED_PALETTE[i % PED_PALETTE.length]
      const person = this.characterManager.createHumanInstance({
        ...style,
        heightScale: 0.96 + (i % 4) * 0.035,
        build: 0.96 + (i % 3) * 0.03,
        replaceShirtMap: true,
      })
      if (!person) continue

      const side = i % 2 === 0 ? -1 : 1
      const z = -12 - ((i * 17) % 210)
      const dir = i % 4 < 2 ? -1 : 1
      person.position.set(side * (10.55 + (i % 3) * 0.45), 0.18, z)
      person.rotation.y = dir < 0 ? Math.PI : 0
      person.userData.speed = 1.35 + (i % 4) * 0.2
      person.userData.vx = 0
      person.userData.vz = dir * person.userData.speed
      person.userData.dir = dir
      person.userData.side = side
      person.userData.pauseTimer = 0
      person.userData.activeSlot = i < this.count
      person.visible = person.userData.activeSlot
      this.scene.add(person)
      this.people.push(person)
    }
  }

  update(dt, _time, vehiclePosition = null) {
    const safeDt = Math.min(dt, 0.05)

    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i]
      if (!p.userData.activeSlot) continue

      // Occasional brief natural stop along sidewalk
      if (p.userData.pauseTimer > 0) {
        p.userData.pauseTimer -= safeDt
        p.userData.updateLocomotion?.(safeDt, 0, 0, true, 0.18)
        continue
      }

      // Desired sidewalk heading
      let steerX = (p.userData.side * 10.7 - p.position.x) * 1.4
      let steerZ = p.userData.dir * p.userData.speed

      // Separation steering from nearby pedestrians
      for (let j = 0; j < this.people.length; j++) {
        if (i === j || !this.people[j].userData.activeSlot) continue
        const other = this.people[j]
        const dx = p.position.x - other.position.x
        const dz = p.position.z - other.position.z
        const dSq = dx * dx + dz * dz
        if (dSq > 0.001 && dSq < 2.25) {
          const d = Math.sqrt(dSq)
          const push = (1.5 - d) * 1.8
          steerX += (dx / d) * push
          steerZ += (dz / d) * push
        }
      }

      // Vehicle proximity avoidance / step back onto sidewalk edge
      if (vehiclePosition) {
        const dx = p.position.x - vehiclePosition.x
        const dz = p.position.z - vehiclePosition.z
        const d = Math.hypot(dx, dz)
        if (d < 4.8 && d > 0.01) {
          const flee = (4.8 - d) * 1.25
          steerX += (dx / d) * flee
          steerZ += (dz / d) * flee
        }
      }

      // Smooth velocity integration
      p.userData.vx = THREE.MathUtils.lerp(p.userData.vx, steerX, 1 - Math.exp(-6 * safeDt))
      p.userData.vz = THREE.MathUtils.lerp(p.userData.vz, steerZ, 1 - Math.exp(-6 * safeDt))

      const nx = p.position.x + p.userData.vx * safeDt
      const nz = p.position.z + p.userData.vz * safeDt

      // Respect static building/gate colliders
      let blocked = false
      for (let c = 0; c < this.colliders.length; c++) {
        const box = this.colliders[c]
        if (nx > box.min.x - 0.5 && nx < box.max.x + 0.5 && nz > box.min.z - 0.5 && nz < box.max.z + 0.5) {
          blocked = true
          break
        }
      }

      if (!blocked) {
        p.position.x = THREE.MathUtils.clamp(nx, -13.5, 13.5)
        p.position.z = nz
      } else {
        p.userData.dir *= -1
      }

      if (p.position.z < -235) p.position.z = 26
      if (p.position.z > 28) p.position.z = -230

      const speedMag = Math.hypot(p.userData.vx, p.userData.vz)
      let turnRate = 0
      if (speedMag > 0.2) {
        const targetYaw = Math.atan2(p.userData.vx, p.userData.vz)
        let delta = targetYaw - p.rotation.y
        delta = Math.atan2(Math.sin(delta), Math.cos(delta))
        turnRate = delta * 6
        p.rotation.y += delta * (1 - Math.exp(-8 * safeDt))
      }

      if (p.userData.updateLocomotion) {
        p.userData.updateLocomotion(safeDt, blocked ? 0 : speedMag, turnRate, true, 0.18)
      }
    }
  }
}
