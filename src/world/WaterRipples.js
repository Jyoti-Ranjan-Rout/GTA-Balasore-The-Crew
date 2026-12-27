import * as THREE from 'three'

/**
 * Interactive 2D wave-equation water ripple simulation (64x64 ping-pong Float32 buffer).
 * Computes live surface normals into a dynamic DataTexture applied to the BSE courtyard
 * circular reflection basin, reacting to gentle ambient drops and player proximity.
 */
export class WaterRippleBasin {
  constructor(scene, x, z, radius = 3.6, mats = null) {
    this.size = 64
    this.radius = radius
    this.center = new THREE.Vector2(x, z)
    this.curr = new Float32Array(this.size * this.size)
    this.prev = new Float32Array(this.size * this.size)
    this.normalData = new Uint8Array(this.size * this.size * 4)
    this.dropTimer = 0
    this.lastSplashTime = 0

    this.normalTex = new THREE.DataTexture(this.normalData, this.size, this.size, THREE.RGBAFormat)
    this.normalTex.wrapS = this.normalTex.wrapT = THREE.ClampToEdgeWrapping
    this.normalTex.magFilter = THREE.LinearFilter
    this.normalTex.minFilter = THREE.LinearFilter
    this.normalTex.needsUpdate = true

    this.group = new THREE.Group()
    this.group.position.set(x, 0, z)

    // Raised concrete/terracotta basin curb
    const rimMat = mats?.gatePlaster || new THREE.MeshStandardMaterial({ color: 0xd8d2c5, roughness: 0.88 })
    const trimMat = mats?.terracotta || new THREE.MeshStandardMaterial({ color: 0x9a4233, roughness: 0.82 })
    const curb = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.16, 0.22, 8, 36), rimMat)
    curb.rotation.x = Math.PI / 2
    curb.position.y = 0.24
    curb.receiveShadow = true
    this.group.add(curb)

    const cap = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.16, 0.12, 6, 36), trimMat)
    cap.rotation.x = Math.PI / 2
    cap.position.y = 0.42
    this.group.add(cap)

    // Dark tiled basin floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 36),
      new THREE.MeshStandardMaterial({ color: 0x20353b, roughness: 0.85 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.y = 0.08
    this.group.add(floor)

    // Reflective water surface driven by dynamic wave normal map
    this.waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x2b5f73,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.82,
      normalMap: this.normalTex,
      normalScale: new THREE.Vector2(1.4, 1.4),
    })
    const water = new THREE.Mesh(new THREE.CircleGeometry(radius, 36), this.waterMat)
    water.rotation.x = -Math.PI / 2
    water.position.y = 0.28
    water.receiveShadow = true
    this.group.add(water)

    scene.add(this.group)
    this.addRipple(0.5, 0.5, 0.8)
  }

  addRipple(u, v, strength = 0.9) {
    const cx = Math.floor(THREE.MathUtils.clamp(u, 0.08, 0.92) * (this.size - 1))
    const cy = Math.floor(THREE.MathUtils.clamp(v, 0.08, 0.92) * (this.size - 1))
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const idx = (cy + dy) * this.size + (cx + dx)
        const falloff = dx === 0 && dy === 0 ? 1 : 0.45
        this.prev[idx] = Math.max(-1.5, Math.min(1.5, this.prev[idx] + strength * falloff))
      }
    }
  }

  update(dt, playerPos = null, time = 0) {
    const n = this.size
    this.dropTimer -= dt
    if (this.dropTimer <= 0) {
      this.dropTimer = 1.6 + Math.random() * 1.8
      this.addRipple(0.2 + Math.random() * 0.6, 0.2 + Math.random() * 0.6, 0.55)
    }

    // Trigger concentric splash ripple when player steps near the basin edge
    if (playerPos && time - this.lastSplashTime > 450) {
      const dx = playerPos.x - this.center.x
      const dz = playerPos.z - this.center.y
      const dist = Math.hypot(dx, dz)
      if (dist < this.radius + 0.8) {
        const u = 0.5 + (dx / (this.radius * 2))
        const v = 0.5 + (dz / (this.radius * 2))
        this.addRipple(u, v, 1.15)
        this.lastSplashTime = time
      }
    }

    // Step 2D damped wave equation
    const damping = 0.972
    for (let y = 1; y < n - 1; y++) {
      const row = y * n
      for (let x = 1; x < n - 1; x++) {
        const i = row + x
        const val = (this.prev[i - 1] + this.prev[i + 1] + this.prev[i - n] + this.prev[i + n]) * 0.5 - this.curr[i]
        this.curr[i] = val * damping
      }
    }

    // Swap buffers
    const tmp = this.prev
    this.prev = this.curr
    this.curr = tmp

    // Convert wave heightfield into tangent-space RGB normals
    const data = this.normalData
    const scale = 3.2
    for (let y = 1; y < n - 1; y++) {
      for (let x = 1; x < n - 1; x++) {
        const i = y * n + x
        const dx = (this.prev[i - 1] - this.prev[i + 1]) * scale
        const dy = (this.prev[i - n] - this.prev[i + n]) * scale
        const dz = 1.0
        const inv = 1 / Math.hypot(dx, dy, dz)
        const p = i * 4
        data[p] = Math.round((dx * inv * 0.5 + 0.5) * 255)
        data[p + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255)
        data[p + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255)
        data[p + 3] = 255
      }
    }
    this.normalTex.needsUpdate = true
  }

  dispose() {
    this.normalTex.dispose()
    this.waterMat.dispose()
  }
}
