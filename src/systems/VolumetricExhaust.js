import * as THREE from 'three'

/**
 * Generates a soft layered cloud/smoke puff texture with multi-lobed organic density
 * so exhaust plumes look genuinely volumetric instead of flat white circles.
 */
function createSmokePuffTexture() {
  const size = 256
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, size, size)

  // Deterministic multi-lobe soft cloud cluster
  let seed = 4207
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  for (let i = 0; i < 24; i++) {
    const angle = rand() * Math.PI * 2
    const dist = rand() * size * 0.2
    const cx = size * 0.5 + Math.cos(angle) * dist
    const cy = size * 0.5 + Math.sin(angle) * dist
    const rad = size * (0.14 + rand() * 0.18)
    const g = ctx.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad)
    const alpha = 0.08 + rand() * 0.09
    g.addColorStop(0, `rgba(235, 236, 240, ${alpha})`)
    g.addColorStop(0.45, `rgba(210, 214, 222, ${alpha * 0.6})`)
    g.addColorStop(1, 'rgba(195, 200, 210, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy, rad, 0, Math.PI * 2)
    ctx.fill()
  }

  // Soft outer fade mask so edges never clip squarely
  ctx.globalCompositeOperation = 'destination-in'
  const mask = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.1, size * 0.5, size * 0.5, size * 0.49)
  mask.addColorStop(0, 'rgba(255,255,255,1)')
  mask.addColorStop(0.7, 'rgba(255,255,255,0.65)')
  mask.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = mask
  ctx.fillRect(0, 0, size, size)

  const tex = new THREE.CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

/**
 * Pooled single-draw-call volumetric-looking exhaust smoke system using custom ShaderMaterial.
 * Supports per-particle size expansion, UV rotation, turbulence, buoyancy, ambient wind drift,
 * cold-start blue-grey tint, and throttle/RPM density scaling.
 */
export class VolumetricExhaust {
  constructor(scene, maxParticles = 220) {
    this.max = maxParticles
    this.cursor = 0
    this.enabled = true
    this.emitAccum = 0
    this.wind = new THREE.Vector3(0.45, 0.0, 0.22)
    this.time = 0

    this.positions = new Float32Array(this.max * 3)
    this.velocities = new Float32Array(this.max * 3)
    this.ages = new Float32Array(this.max)
    this.maxAges = new Float32Array(this.max)
    this.sizes = new Float32Array(this.max)
    this.alphas = new Float32Array(this.max)
    this.rotations = new Float32Array(this.max)
    this.rotSpeeds = new Float32Array(this.max)
    this.baseSizes = new Float32Array(this.max)
    this.growRates = new Float32Array(this.max)
    this.baseAlphas = new Float32Array(this.max)
    this.colors = new Float32Array(this.max * 3)
    this.active = new Uint8Array(this.max)

    for (let i = 0; i < this.max; i++) {
      this.positions[i * 3 + 1] = -999
    }

    this.geometry = new THREE.BufferGeometry()
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1))
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1))
    this.geometry.setAttribute('aRot', new THREE.BufferAttribute(this.rotations, 1))
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3))
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -80), 600)

    this.texture = createSmokePuffTexture()

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMap: { value: this.texture },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        attribute float aRot;
        attribute vec3 aColor;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vRot;
        varying vec3 vColor;
        void main() {
          vAlpha = aAlpha;
          vRot = aRot;
          vColor = aColor;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (340.0 / max(-mvPosition.z, 1.0));
          gl_PointSize = clamp(gl_PointSize, 0.0, 140.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying float vAlpha;
        varying float vRot;
        varying vec3 vColor;
        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float s = sin(vRot);
          float c = cos(vRot);
          uv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + vec2(0.5);
          vec4 tex = texture2D(uMap, uv);
          float alpha = tex.a * vAlpha;
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(vColor * tex.rgb, alpha);
        }
      `,
    })

    this.points = new THREE.Points(this.geometry, this.material)
    this.points.frustumCulled = false
    this.points.renderOrder = 4
    scene.add(this.points)
  }

  setQuality(preset) {
    this.enabled = preset !== 'low'
    this.points.visible = this.enabled
    this.maxActiveRate = preset === 'high' ? 1.0 : preset === 'medium' ? 0.72 : 0.0
  }

  spawnPuff(x, y, z, vx, vy, vz, life, startSize, endGrow, alpha, r, g, b) {
    if (!this.enabled) return
    const i = this.cursor
    this.cursor = (this.cursor + 1) % this.max
    this.active[i] = 1
    this.ages[i] = 0
    this.maxAges[i] = life
    const p3 = i * 3
    this.positions[p3] = x
    this.positions[p3 + 1] = y
    this.positions[p3 + 2] = z
    this.velocities[p3] = vx
    this.velocities[p3 + 1] = vy
    this.velocities[p3 + 2] = vz
    this.baseSizes[i] = startSize
    this.growRates[i] = endGrow
    this.sizes[i] = startSize
    this.baseAlphas[i] = alpha
    this.alphas[i] = alpha * 0.25
    this.rotations[i] = Math.random() * Math.PI * 2
    this.rotSpeeds[i] = (Math.random() - 0.5) * 1.4
    this.colors[p3] = r
    this.colors[p3 + 1] = g
    this.colors[p3 + 2] = b
  }

  /**
   * Emits realistic exhaust puffs strictly from world-space pipe mouth(s).
   * @param {THREE.Vector3[]} worldTips
   * @param {THREE.Vector3}   rearDirWorld   normalized direction pointing away from tailpipe
   * @param {number}          carVx          vehicle world X velocity
   * @param {number}          carVz          vehicle world Z velocity
   * @param {string}          engineState    'OFF'|'IGN_ON'|'STARTING'|'RUNNING'|'STOPPING'
   * @param {number}          rpmNorm        0..1
   * @param {number}          throttle       0..1
   * @param {number}          dt
   */
  emitFromVehicle(worldTips, rearDirWorld, carVx, carVz, engineState, rpmNorm, throttle, dt) {
    if (!this.enabled || !worldTips || worldTips.length === 0) return
    if (engineState === 'OFF' || engineState === 'IGN_ON') return

    const rateScale = this.maxActiveRate ?? 0.85
    const baseRate = engineState === 'STARTING'
      ? 24
      : engineState === 'STOPPING'
        ? 8
        : 11 + rpmNorm * 14 + throttle * 16

    this.emitAccum += baseRate * rateScale * dt
    while (this.emitAccum >= 1) {
      this.emitAccum -= 1
      const tip = worldTips[Math.floor(Math.random() * worldTips.length)]
      const isColdStart = engineState === 'STARTING'
      const jetSpeed = isColdStart ? 1.8 : 1.3 + rpmNorm * 2.1 + throttle * 1.6

      // Inherit subtle fraction of vehicle wake + exhaust jet + random turbulence
      const vx = rearDirWorld.x * jetSpeed + carVx * 0.22 + (Math.random() - 0.5) * 0.45
      const vy = (isColdStart ? 0.42 : 0.22 + rpmNorm * 0.25) + Math.random() * 0.25
      const vz = rearDirWorld.z * jetSpeed + carVz * 0.22 + (Math.random() - 0.5) * 0.45

      const life = isColdStart ? 1.8 + Math.random() * 0.7 : 1.15 + Math.random() * 0.65
      const startSize = isColdStart ? 0.28 : 0.19 + throttle * 0.08
      const endGrow = isColdStart ? 1.15 : 0.85 + rpmNorm * 0.45
      const alpha = isColdStart ? 0.48 : 0.22 + throttle * 0.16 + rpmNorm * 0.08

      // Subtle realistic grey-blue cold start / warm light grey cruising plume
      const shade = isColdStart ? 0.76 : 0.82 - throttle * 0.14
      const blueShift = isColdStart ? 0.06 : 0.03
      this.spawnPuff(
        tip.x + rearDirWorld.x * 0.08,
        tip.y,
        tip.z + rearDirWorld.z * 0.08,
        vx, vy, vz, life, startSize, endGrow, alpha,
        shade - 0.02, shade, shade + blueShift,
      )
    }
  }

  update(dt) {
    if (!this.enabled) return
    this.time += dt
    let dirty = false

    for (let i = 0; i < this.max; i++) {
      if (!this.active[i]) continue
      dirty = true
      this.ages[i] += dt
      const t = this.ages[i] / this.maxAges[i]
      if (t >= 1) {
        this.active[i] = 0
        this.positions[i * 3 + 1] = -999
        this.alphas[i] = 0
        continue
      }

      const p3 = i * 3
      // Smooth air drag decelerates jet speed; buoyancy rises; wind & curl turbulence drift!
      const drag = Math.exp(-2.1 * dt)
      this.velocities[p3] = this.velocities[p3] * drag + this.wind.x * dt * 0.85
      this.velocities[p3 + 2] = this.velocities[p3 + 2] * drag + this.wind.z * dt * 0.85
      this.velocities[p3 + 1] += 0.38 * dt // gentle warm exhaust buoyancy

      const turb = Math.sin(this.time * 2.8 + i * 1.7) * 0.22 * t
      this.positions[p3] += (this.velocities[p3] + turb) * dt
      this.positions[p3 + 1] += this.velocities[p3 + 1] * dt
      this.positions[p3 + 2] += (this.velocities[p3 + 2] + Math.cos(this.time * 2.3 + i * 1.3) * 0.18 * t) * dt

      // Smooth expansion & fade-in/fade-out envelope (zero hard popping!)
      this.sizes[i] = this.baseSizes[i] + this.growRates[i] * Math.sqrt(t)
      const fadeIn = Math.min(1, t / 0.14)
      const fadeOut = Math.pow(1 - t, 1.55)
      this.alphas[i] = this.baseAlphas[i] * fadeIn * fadeOut
      this.rotations[i] += this.rotSpeeds[i] * dt
    }

    if (dirty) {
      this.geometry.attributes.position.needsUpdate = true
      this.geometry.attributes.aSize.needsUpdate = true
      this.geometry.attributes.aAlpha.needsUpdate = true
      this.geometry.attributes.aRot.needsUpdate = true
      this.geometry.attributes.aColor.needsUpdate = true
    }
  }

  dispose() {
    this.geometry.dispose()
    this.material.dispose()
    this.texture.dispose()
  }
}
