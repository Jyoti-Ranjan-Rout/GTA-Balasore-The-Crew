/**
 * Layered procedural Web Audio API synthesizer for Apna Balasore:
 * - Dual-oscillator RPM-modulated vehicle engine
 * - Band-pass tire slip / braking noise
 * - Collision impact thud & metallic crunch scaled by impulse
 * - Surface-aware footsteps synced to character gait strikes
 * - Subtle coastal Odisha wind/city ambient bed
 * Unlocks cleanly on first user gesture; toggle mute with key N.
 */
export class AudioSystem {
  constructor() {
    this.ctx = null
    this.muted = false
    this.initialized = false
    this.master = null
    this.engineOsc1 = null
    this.engineOsc2 = null
    this.engineFilter = null
    this.engineGain = null
    this.tireGain = null
    this.ambientGain = null
    this.noiseBuffer = null
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {})
      return
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    try {
      this.ctx = new AudioCtx()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 0.35
      this.master.connect(this.ctx.destination)

      // Shared white noise buffer for wind, tires, footsteps & collisions
      const len = this.ctx.sampleRate * 2
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
      const data = this.noiseBuffer.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1

      // Layered engine synth
      this.engineOsc1 = this.ctx.createOscillator()
      this.engineOsc2 = this.ctx.createOscillator()
      this.engineOsc1.type = 'sawtooth'
      this.engineOsc2.type = 'triangle'
      this.engineOsc1.frequency.value = 55
      this.engineOsc2.frequency.value = 110

      this.engineFilter = this.ctx.createBiquadFilter()
      this.engineFilter.type = 'lowpass'
      this.engineFilter.frequency.value = 240
      this.engineFilter.Q.value = 2.8

      this.engineGain = this.ctx.createGain()
      this.engineGain.gain.value = 0

      this.engineOsc1.connect(this.engineFilter)
      this.engineOsc2.connect(this.engineFilter)
      this.engineFilter.connect(this.engineGain)
      this.engineGain.connect(this.master)
      this.engineOsc1.start()
      this.engineOsc2.start()

      // Tire screech / scrub loop
      const tireNoise = this.ctx.createBufferSource()
      tireNoise.buffer = this.noiseBuffer
      tireNoise.loop = true
      const tireBP = this.ctx.createBiquadFilter()
      tireBP.type = 'bandpass'
      tireBP.frequency.value = 1350
      tireBP.Q.value = 4.2
      this.tireGain = this.ctx.createGain()
      this.tireGain.gain.value = 0
      tireNoise.connect(tireBP)
      tireBP.connect(this.tireGain)
      this.tireGain.connect(this.master)
      tireNoise.start()

      // Gentle outdoor wind / coastal city ambience
      const ambNoise = this.ctx.createBufferSource()
      ambNoise.buffer = this.noiseBuffer
      ambNoise.loop = true
      const ambLP = this.ctx.createBiquadFilter()
      ambLP.type = 'lowpass'
      ambLP.frequency.value = 340
      this.ambientGain = this.ctx.createGain()
      this.ambientGain.gain.value = 0.055
      ambNoise.connect(ambLP)
      ambLP.connect(this.ambientGain)
      this.ambientGain.connect(this.master)
      ambNoise.start()

      this.initialized = true
    } catch {
      this.initialized = false
    }
  }

  toggleMute() {
    this.muted = !this.muted
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.35, this.ctx.currentTime, 0.06)
    }
    return this.muted
  }

  updateVehicleAudio(engineRunning, rpmNorm, throttle, slipAmount, isBike = false) {
    if (!this.initialized || !this.ctx) return
    const t = this.ctx.currentTime
    if (engineRunning) {
      // Deeper bass thump for Indian diesel SUVs / cruiser bike vs sportier pitch for Ferrari
      const baseFreq = isBike ? 38 + rpmNorm * 112 : 44 + rpmNorm * 145
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.05)
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * (isBike ? 1.5 : 1.99), t, 0.05)
      this.engineFilter.frequency.setTargetAtTime(200 + rpmNorm * 680 + throttle * 280, t, 0.07)
      this.engineGain.gain.setTargetAtTime(0.07 + rpmNorm * 0.13 + throttle * 0.06, t, 0.06)
      this.tireGain.gain.setTargetAtTime(Math.min(0.14, slipAmount * 0.14), t, 0.05)
    } else {
      this.engineGain.gain.setTargetAtTime(0, t, 0.1)
      this.tireGain.gain.setTargetAtTime(0, t, 0.06)
    }
  }

  playIgnitionChime() {
    if (!this.initialized || !this.ctx || this.muted) return
    const t = this.ctx.currentTime
    // Modern twin-tone cabin ignition chime
    for (let k = 0; k < 2; k++) {
      const osc = this.ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = k === 0 ? 784 : 1046.5
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.001, t + k * 0.14)
      g.gain.linearRampToValueAtTime(0.09, t + k * 0.14 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.001, t + k * 0.14 + 0.24)
      osc.connect(g)
      g.connect(this.master)
      osc.start(t + k * 0.14)
      osc.stop(t + k * 0.14 + 0.26)
    }
  }

  playStarterCrank() {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || this.muted) return
    const t = this.ctx.currentTime
    // 4 rhythmic starter-motor compression cranks followed by ignition flare
    for (let i = 0; i < 4; i++) {
      const st = t + i * 0.19
      const osc = this.ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(68 + i * 8, st)
      osc.frequency.exponentialRampToValueAtTime(118 + i * 10, st + 0.08)
      osc.frequency.exponentialRampToValueAtTime(52, st + 0.15)
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'lowpass'
      bp.frequency.value = 380
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.001, st)
      g.gain.linearRampToValueAtTime(0.16, st + 0.04)
      g.gain.exponentialRampToValueAtTime(0.02, st + 0.16)
      osc.connect(bp)
      bp.connect(g)
      g.connect(this.master)
      osc.start(st)
      osc.stop(st + 0.17)
    }
    // Engine catch bark!
    const catchT = t + 0.78
    const catchOsc = this.ctx.createOscillator()
    catchOsc.type = 'sawtooth'
    catchOsc.frequency.setValueAtTime(52, catchT)
    catchOsc.frequency.exponentialRampToValueAtTime(145, catchT + 0.14)
    catchOsc.frequency.exponentialRampToValueAtTime(58, catchT + 0.42)
    const cg = this.ctx.createGain()
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 540
    cg.gain.setValueAtTime(0.22, catchT)
    cg.gain.exponentialRampToValueAtTime(0.001, catchT + 0.45)
    catchOsc.connect(lp)
    lp.connect(cg)
    cg.connect(this.master)
    catchOsc.start(catchT)
    catchOsc.stop(catchT + 0.48)
  }

  playEngineShutdown() {
    if (!this.initialized || !this.ctx || this.muted) return
    const t = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(64, t)
    osc.frequency.exponentialRampToValueAtTime(22, t + 0.42)
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 220
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.14, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45)
    osc.connect(lp)
    lp.connect(g)
    g.connect(this.master)
    osc.start(t)
    osc.stop(t + 0.48)
  }

  playFootstep(running = false) {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || this.muted) return
    const t = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = running ? 620 + Math.random() * 140 : 420 + Math.random() * 120
    filter.Q.value = 1.4
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(running ? 0.09 : 0.05, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08)
    src.connect(filter)
    filter.connect(g)
    g.connect(this.master)
    src.start(t)
    src.stop(t + 0.09)
  }

  playCollision(impulse = 4) {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || this.muted) return
    const t = this.ctx.currentTime
    const strength = Math.min(1, impulse / 12)

    // Low thud
    const osc = this.ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(115, t)
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.22)
    const og = this.ctx.createGain()
    og.gain.setValueAtTime(0.28 * strength + 0.06, t)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.26)
    osc.connect(og)
    og.connect(this.master)
    osc.start(t)
    osc.stop(t + 0.28)

    // Metallic crunch burst
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 950
    const ng = this.ctx.createGain()
    ng.gain.setValueAtTime(0.2 * strength, t)
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
    src.connect(bp)
    bp.connect(ng)
    ng.connect(this.master)
    src.start(t)
    src.stop(t + 0.2)
  }
}
