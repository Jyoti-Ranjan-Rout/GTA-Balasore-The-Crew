import * as THREE from 'three'

/**
 * Object-pooled GPU particle system (THREE.Points) for dust, tire smoke, exhaust wisps,
 * collision sparks, and ambient sunlit motes. Zero per-frame heap allocations.
 */
export class ParticleSystem {
  constructor(scene, maxParticles = 320) {
    this.max = maxParticles
    this.cursor = 0
    this.enabled = true

    const positions = new Float32Array(this.max * 3)
    const colors = new Float32Array(this.max * 3)
    this.velocities = new Float32Array(this.max * 3)
    this.lifes = new Float32Array(this.max)
    this.maxLifes = new Float32Array(this.max)
    this.gravities = new Float32Array(this.max)
    this.active = new Uint8Array(this.max)

    // Hide inactive particles far below ground
    for (let i = 0; i < this.max; i++) positions[i * 3 + 1] = -999

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -100), 600)

    // Soft radial sprite canvas texture
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const ctx = c.getContext('2d')
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.45, 'rgba(255,255,255,0.62)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 64, 64)
    const sprite = new THREE.CanvasTexture(c)

    this.material = new THREE.PointsMaterial({
      size: 0.44,
      map: sprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      sizeAttenuation: true,
    })

    this.points = new THREE.Points(geo, this.material)
    this.points.frustumCulled = false
    scene.add(this.points)
    this.geometry = geo
    this.positions = positions
    this.colors = colors
    this.sprite = sprite
  }

  setQuality(level) {
    this.enabled = level !== 'low'
    this.points.visible = this.enabled
    this.material.size = level === 'high' ? 0.5 : 0.42
  }

  spawn(x, y, z, vx, vy, vz, life, r, g, b, gravity = 0) {
    if (!this.enabled) return
    const i = this.cursor
    this.cursor = (this.cursor + 1) % this.max
    this.active[i] = 1
    this.lifes[i] = life
    this.maxLifes[i] = life
    this.gravities[i] = gravity
    this.positions[i * 3] = x
    this.positions[i * 3 + 1] = y
    this.positions[i * 3 + 2] = z
    this.velocities[i * 3] = vx
    this.velocities[i * 3 + 1] = vy
    this.velocities[i * 3 + 2] = vz
    this.colors[i * 3] = r
    this.colors[i * 3 + 1] = g
    this.colors[i * 3 + 2] = b
  }

  emitExhaust(x, y, z, dirX, dirZ, rpmNorm) {
    if (Math.random() > 0.35 + rpmNorm * 0.45) return
    this.spawn(
      x + (Math.random() - 0.5) * 0.16,
      y,
      z + (Math.random() - 0.5) * 0.16,
      dirX * (1.2 + rpmNorm * 2.0) + (Math.random() - 0.5) * 0.4,
      0.3 + Math.random() * 0.4,
      dirZ * (1.2 + rpmNorm * 2.0) + (Math.random() - 0.5) * 0.4,
      0.45 + Math.random() * 0.35,
      0.72, 0.72, 0.74, -0.35,
    )
  }

  emitTireSmoke(x, y, z, intensity = 1) {
    const count = Math.min(3, Math.ceil(intensity * 2))
    for (let k = 0; k < count; k++) {
      this.spawn(
        x + (Math.random() - 0.5) * 0.25,
        y + 0.08,
        z + (Math.random() - 0.5) * 0.25,
        (Math.random() - 0.5) * 0.9,
        0.5 + Math.random() * 0.7,
        (Math.random() - 0.5) * 0.9,
        0.55 + Math.random() * 0.45,
        0.82, 0.80, 0.76, -0.25,
      )
    }
  }

  emitCollisionSparks(x, y, z, impulse = 6) {
    const count = Math.min(20, Math.floor(6 + impulse * 1.4))
    for (let k = 0; k < count; k++) {
      const ang = Math.random() * Math.PI * 2
      const spd = 2.0 + Math.random() * Math.min(9, impulse * 0.8)
      const isSpark = k < count * 0.55
      this.spawn(
        x, y, z,
        Math.cos(ang) * spd,
        1.8 + Math.random() * 3.8,
        Math.sin(ang) * spd,
        isSpark ? 0.28 + Math.random() * 0.22 : 0.65 + Math.random() * 0.4,
        isSpark ? 1.0 : 0.72,
        isSpark ? 0.76 : 0.68,
        isSpark ? 0.28 : 0.60,
        isSpark ? 9.8 : 1.6,
      )
    }
  }

  emitFootDust(x, y, z) {
    this.spawn(
      x + (Math.random() - 0.5) * 0.18,
      y + 0.06,
      z + (Math.random() - 0.5) * 0.18,
      (Math.random() - 0.5) * 0.45,
      0.22 + Math.random() * 0.25,
      (Math.random() - 0.5) * 0.45,
      0.38 + Math.random() * 0.25,
      0.68, 0.62, 0.52, -0.1,
    )
  }

  update(dt) {
    if (!this.enabled) return
    let dirty = false
    for (let i = 0; i < this.max; i++) {
      if (!this.active[i]) continue
      dirty = true
      this.lifes[i] -= dt
      if (this.lifes[i] <= 0) {
        this.active[i] = 0
        this.positions[i * 3 + 1] = -999
        continue
      }
      const p3 = i * 3
      this.velocities[p3 + 1] -= this.gravities[i] * dt
      this.positions[p3] += this.velocities[p3] * dt
      this.positions[p3 + 1] += this.velocities[p3 + 1] * dt
      this.positions[p3 + 2] += this.velocities[p3 + 2] * dt
      // Fade color smoothly toward dark/transparent effect
      const fade = Math.max(0, this.lifes[i] / this.maxLifes[i])
      this.colors[p3] *= 0.96 + fade * 0.04
      this.colors[p3 + 1] *= 0.96 + fade * 0.04
      this.colors[p3 + 2] *= 0.96 + fade * 0.04
    }
    if (dirty) {
      this.geometry.attributes.position.needsUpdate = true
      this.geometry.attributes.color.needsUpdate = true
    }
  }

  dispose() {
    this.geometry.dispose()
    this.material.dispose()
    this.sprite.dispose()
  }
}
