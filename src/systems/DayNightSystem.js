import * as THREE from 'three'

export class DayNightSystem {
  constructor(scene, renderer, sun, hemi, skyMaterial, streetlightLensMat = null) {
    this.scene = scene
    this.renderer = renderer
    this.sun = sun
    this.hemi = hemi
    this.skyMaterial = skyMaterial
    this.streetlightLensMat = streetlightLensMat
    // Start at bright, realistic golden-morning coastal Odisha light (10:15 AM)
    this.time = 10.25
    this.speed = 0.018
    this.paused = false

    this._dayTop = new THREE.Color(0x2e6eb5)
    this._dayHorizon = new THREE.Color(0xcde0ef)
    this._duskTop = new THREE.Color(0x294068)
    this._duskHorizon = new THREE.Color(0xd99b6c)
    this._nightTop = new THREE.Color(0x091326)
    this._nightHorizon = new THREE.Color(0x16243a)
    this._sunDay = new THREE.Color(0xfff3dc)
    this._sunDusk = new THREE.Color(0xffb574)
    this._tmpColor = new THREE.Color()
  }

  setTime(hours) {
    this.time = ((hours % 24) + 24) % 24
  }

  setSpeed(speed) {
    this.speed = Math.max(0, speed)
  }

  setPaused(paused) {
    this.paused = paused
  }

  update(dt) {
    if (!this.paused) this.time = (this.time + dt * this.speed) % 24
    const angle = (this.time / 24) * Math.PI * 2 - Math.PI / 2
    const height = Math.sin(angle)
    const cosA = Math.cos(angle)

    this.sun.position.set(cosA * 140 + 35, Math.max(12, height * 165), 85 + Math.sin(angle * 0.5) * 40)

    const daylight = THREE.MathUtils.smoothstep(height, -0.14, 0.25)
    const golden = 1 - Math.abs(THREE.MathUtils.clamp((height - 0.08) / 0.28, -1, 1))
    const night = 1 - daylight

    // Natural balanced intensities (avoid blown-out neon whites!)
    this.sun.intensity = 0.15 + daylight * 2.55
    this.sun.color.copy(this._sunDay).lerp(this._sunDusk, golden * 0.72)

    this.hemi.intensity = 0.28 + daylight * 0.92
    this.renderer.toneMappingExposure = 0.88 + daylight * 0.18

    // Sky gradient transitions
    if (this.skyMaterial?.uniforms) {
      this._tmpColor.copy(this._nightTop).lerp(this._duskTop, golden * 0.75).lerp(this._dayTop, daylight)
      this.skyMaterial.uniforms.topColor.value.copy(this._tmpColor)

      this._tmpColor.copy(this._nightHorizon).lerp(this._duskHorizon, golden * 0.85).lerp(this._dayHorizon, Math.max(0, daylight - golden * 0.45))
      this.skyMaterial.uniforms.horizonColor.value.copy(this._tmpColor)

      if (this.skyMaterial.uniforms.sunDirection) {
        this.skyMaterial.uniforms.sunDirection.value.copy(this.sun.position).normalize()
      }
      // Match atmospheric fog to horizon color for natural coastal Odisha depth haze
      this.scene.fog.color.copy(this.skyMaterial.uniforms.horizonColor.value)
    }

    // Streetlight diffuser glow only turns on at dusk/night
    if (this.streetlightLensMat) {
      const lampOn = THREE.MathUtils.smoothstep(night, 0.35, 0.85)
      this.streetlightLensMat.emissiveIntensity = lampOn * 2.2
    }

    this.scene.traverse((object) => {
      if (object.userData?.nightEmissive && object.material?.emissive) {
        if (night > 0.55) {
          object.material.emissive.setHex(0xffc978)
          object.material.emissiveIntensity = (night - 0.55) * 1.15
        } else {
          object.material.emissiveIntensity = 0
        }
      }
    })
  }

  getLabel() {
    const hours = Math.floor(this.time)
    const minutes = Math.floor((this.time - hours) * 60)
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
  }

  getPhase() {
    if (this.time >= 5.5 && this.time < 9.5) return 'MORNING'
    if (this.time >= 9.5 && this.time < 16.5) return 'DAYLIGHT'
    if (this.time >= 16.5 && this.time < 19) return 'GOLDEN HOUR'
    return 'NIGHT'
  }
}
