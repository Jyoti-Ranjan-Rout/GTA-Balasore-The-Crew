import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'

function stripMixamoPrefix(name) {
  return name.replace(/^mixamorig:?/, '')
}

/**
 * Retargets a Mixamo animation clip (from Soldier.glb, whose root has a -90deg X rotation
 * and 0.01 cm scale) onto a Ready Player Me Y-up skeleton.
 * Uses rest-pose world-space delta quaternions with explicit facing normalization
 * and strips Hips XZ drift so gameplay velocity drives world position with minimal foot sliding.
 */
function retargetClipToRPM(clip, sourceScene, targetRoot) {
  const sourceBones = new Map()
  sourceScene.traverse((obj) => {
    if (obj.isBone) {
      sourceBones.set(obj.name, obj)
      sourceBones.set(stripMixamoPrefix(obj.name), obj)
    }
  })
  const targetBones = new Map()
  targetRoot.traverse((obj) => {
    if (obj.isBone) targetBones.set(obj.name, obj)
  })

  sourceScene.updateMatrixWorld(true)
  targetRoot.updateMatrixWorld(true)

  const srcHips = sourceBones.get('Hips')
  const dstHips = targetBones.get('Hips')
  const srcHipPos = new THREE.Vector3()
  const dstHipPos = new THREE.Vector3()
  if (srcHips) srcHips.getWorldPosition(srcHipPos)
  if (dstHips) dstHips.getWorldPosition(dstHipPos)
  const hipScale = srcHipPos.y > 0.001 ? dstHipPos.y / srcHipPos.y : 0.01

  // Pre-compute unit-vector T-pose alignment for RPM A-pose arms so Soldier T-pose clips
  // drop arms naturally DOWN at the sides (fixes \o/ arms-up and behind-the-back offsets!).
  const armAlignWorld = new Map()
  for (const [boneName, childName, tDir] of [
    ['LeftArm', 'LeftForeArm', new THREE.Vector3(1, 0, 0)],
    ['RightArm', 'RightForeArm', new THREE.Vector3(-1, 0, 0)],
  ]) {
    const b = targetBones.get(boneName)
    const c = targetBones.get(childName)
    if (b && c) {
      const bp = new THREE.Vector3()
      const cp = new THREE.Vector3()
      b.getWorldPosition(bp)
      c.getWorldPosition(cp)
      const curDir = cp.sub(bp).normalize()
      armAlignWorld.set(boneName, new THREE.Quaternion().setFromUnitVectors(curDir, tDir))
    }
  }

  // Soldier.glb root faces -Z while RPM faces +Z -> conjugate delta around Y by 180deg
  const rotY180 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
  const invRotY180 = rotY180.clone().invert()

  const tracks = []
  const qSample = new THREE.Quaternion()
  const qSrcWorldAnim = new THREE.Quaternion()
  const qSrcRestWorld = new THREE.Quaternion()
  const qSrcParentRestWorld = new THREE.Quaternion()
  const qDstRestWorld = new THREE.Quaternion()
  const qDstParentRestWorld = new THREE.Quaternion()
  const qInvSrcRestWorld = new THREE.Quaternion()
  const qInvDstParentRestWorld = new THREE.Quaternion()
  const qDeltaWorld = new THREE.Quaternion()
  const qDstWorldAnim = new THREE.Quaternion()
  const qDstLocalAnim = new THREE.Quaternion()

  for (const track of clip.tracks) {
    const dotIdx = track.name.lastIndexOf('.')
    if (dotIdx === -1) continue
    const rawNodeName = track.name.slice(0, dotIdx)
    const property = track.name.slice(dotIdx + 1)
    const cleanName = stripMixamoPrefix(rawNodeName)

    const srcBone = sourceBones.get(rawNodeName) || sourceBones.get(cleanName)
    const dstBone = targetBones.get(cleanName)
    if (!srcBone || !dstBone) continue

    if (property === 'quaternion') {
      srcBone.getWorldQuaternion(qSrcRestWorld)
      if (srcBone.parent) srcBone.parent.getWorldQuaternion(qSrcParentRestWorld)
      else qSrcParentRestWorld.identity()

      dstBone.getWorldQuaternion(qDstRestWorld)
      if (dstBone.parent) dstBone.parent.getWorldQuaternion(qDstParentRestWorld)
      else qDstParentRestWorld.identity()

      // Shift RPM A-pose upper arm reference into horizontal T-pose matching Soldier.glb
      const align = armAlignWorld.get(cleanName)
      if (align) qDstRestWorld.premultiply(align)

      qInvSrcRestWorld.copy(qSrcRestWorld).invert()
      qInvDstParentRestWorld.copy(qDstParentRestWorld).invert()

      const values = new Float32Array(track.values.length)
      for (let i = 0; i < track.values.length; i += 4) {
        qSample.set(track.values[i], track.values[i + 1], track.values[i + 2], track.values[i + 3])
        // Source world orientation at keyframe
        qSrcWorldAnim.copy(qSrcParentRestWorld).multiply(qSample)
        // World-space rotation delta from source T-pose rest
        qDeltaWorld.copy(qSrcWorldAnim).multiply(qInvSrcRestWorld)
        // Align -Z forward Soldier delta onto +Z forward RPM skeleton
        qDeltaWorld.premultiply(rotY180).multiply(invRotY180)
        // Apply onto target rest (T-pose aligned for upper arms)
        qDstWorldAnim.copy(qDeltaWorld).multiply(qDstRestWorld)
        qDstLocalAnim.copy(qInvDstParentRestWorld).multiply(qDstWorldAnim).normalize()
        values[i] = qDstLocalAnim.x
        values[i + 1] = qDstLocalAnim.y
        values[i + 2] = qDstLocalAnim.z
        values[i + 3] = qDstLocalAnim.w
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${cleanName}.quaternion`, track.times.slice(), values))
    } else if (property === 'position' && cleanName === 'Hips' && dstHips) {
      // Lock Hips tightly to natural human vertical gait shift (~1.5 cm) to prevent hopping/bouncing!
      const values = new Float32Array(track.values.length)
      const baseY = dstHips.position.y
      let meanSrcY = 0
      const frameCount = Math.floor(track.values.length / 3)
      for (let i = 0; i < frameCount; i++) meanSrcY += track.values[i * 3 + 1]
      meanSrcY /= Math.max(1, frameCount)
      for (let i = 0; i < frameCount; i++) {
        const dy = THREE.MathUtils.clamp((track.values[i * 3 + 1] - meanSrcY) * hipScale * 0.14, -0.018, 0.018)
        values[i * 3] = dstHips.position.x
        values[i * 3 + 1] = baseY + dy
        values[i * 3 + 2] = dstHips.position.z
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${cleanName}.position`, track.times.slice(), values))
    }
  }

  return new THREE.AnimationClip(clip.name, clip.duration, tracks)
}

function makeGlassesAccessory() {
  const g = new THREE.Group()
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.25, metalness: 0.85 })
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x9fc2d9,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.38,
  })
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.003, 6, 16), frameMat)
    rim.position.set(side * 0.032, 0.032, 0.098)
    g.add(rim)
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.023, 14), lensMat)
    lens.position.set(side * 0.032, 0.032, 0.098)
    g.add(lens)
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.004, 0.004), frameMat)
  bridge.position.set(0, 0.035, 0.099)
  g.add(bridge)
  return g
}

export class CharacterAssetManager {
  constructor() {
    this.loader = new GLTFLoader()
    this.rpmGltf = null
    this.soldierGltf = null
    this.retargetedClips = null
    this.ready = false
    this.error = null
  }

  async load() {
    try {
      const [rpmGltf, soldierGltf] = await Promise.all([
        this.loader.loadAsync('/assets/models/characters/readyplayer.me.glb'),
        this.loader.loadAsync('/assets/models/characters/Soldier.glb'),
      ])
      this.rpmGltf = rpmGltf
      this.soldierGltf = soldierGltf

      this.retargetedClips = {}
      for (const name of ['Idle', 'Walk', 'Run']) {
        const srcClip = soldierGltf.animations.find((a) => a.name === name)
        if (srcClip) {
          this.retargetedClips[name.toLowerCase()] = retargetClipToRPM(
            srcClip,
            soldierGltf.scene,
            rpmGltf.scene,
          )
        }
      }
      this.ready = true
      return true
    } catch (err) {
      this.error = err
      console.error('[CharacterAssetManager] Failed to load character GLBs:', err)
      return false
    }
  }

  /**
   * Builds a rigged human with a proper animation state machine, speed-matched playback,
   * subtle turn lean, and lightweight foot-grounding correction (reduces floating/sinking).
   */
  createHumanInstance(profile = {}) {
    if (!this.ready || !this.rpmGltf) return null

    const root = new THREE.Group()
    const model = SkeletonUtils.clone(this.rpmGltf.scene)

    const build = profile.build || 1.0
    const heightScale = (profile.heightScale || 1.06) * build
    model.scale.setScalar(heightScale)

    const shirtTint = new THREE.Color(profile.shirt ?? 0x1e283b)
    const pantsTint = new THREE.Color(profile.pants ?? 0x222830)
    const skinTint = new THREE.Color(profile.skin ?? 0xbb8663)
    const showBeard = profile.beard !== undefined ? Boolean(profile.beard) : true
    const showHeadwear = profile.headwear !== undefined ? Boolean(profile.headwear) : true

    model.traverse((obj) => {
      if (!obj.isMesh) return
      obj.castShadow = true
      obj.receiveShadow = true
      obj.frustumCulled = true

      const matName = obj.material?.name || ''
      const objName = obj.name || ''
      if (objName.includes('Beard') || matName.includes('Beard')) obj.visible = showBeard
      if (objName.includes('Headwear') || matName.includes('Headwear')) obj.visible = showHeadwear

      if (obj.material) {
        const mat = obj.material.clone()
        if (matName.includes('Outfit_Top')) {
          mat.color.copy(shirtTint)
          if (profile.replaceShirtMap) mat.map = null
          mat.roughness = 0.88
          mat.metalness = 0.0
        } else if (matName.includes('Outfit_Bottom')) {
          mat.color.copy(pantsTint)
          mat.map = null
          mat.roughness = 0.92
          mat.metalness = 0.0
        } else if (matName.includes('Footwear')) {
          mat.color.setHex(profile.shoeColor ?? 0x1d2024)
          mat.roughness = 0.72
          mat.metalness = 0.04
        } else if (matName.includes('Skin') || matName.includes('Body')) {
          // Subtle warm South Asian skin tone + gentle sheen approximating skin subsurface warmth
          mat.color.copy(skinTint).lerp(new THREE.Color(0xffffff), 0.25)
          mat.roughness = 0.68
          mat.metalness = 0.0
        } else if (matName.includes('Headwear')) {
          mat.color.setHex(profile.hatColor ?? 0x1a1816)
          mat.map = null
          mat.roughness = 0.86
        }
        obj.material = mat
      }
    })

    if (profile.glasses) {
      const headBone = model.getObjectByName('Head')
      if (headBone) headBone.add(makeGlassesAccessory())
    }

    root.add(model)

    const leftFoot = model.getObjectByName('LeftToeBase') || model.getObjectByName('LeftFoot')
    const rightFoot = model.getObjectByName('RightToeBase') || model.getObjectByName('RightFoot')
    const spineBone = model.getObjectByName('Spine1') || model.getObjectByName('Spine')
    const footPosL = new THREE.Vector3()
    const footPosR = new THREE.Vector3()

    const mixer = new THREE.AnimationMixer(model)
    const actions = {}
    for (const key of ['idle', 'walk', 'run']) {
      const clip = this.retargetedClips?.[key]
      if (clip && clip.tracks.length > 0) {
        const action = mixer.clipAction(clip)
        action.enabled = true
        actions[key] = action
      }
    }

    if (actions.idle) {
      actions.idle.play()
      mixer.update(0.016)
    }

    let currentActionName = 'idle'
    let fsmState = 'IDLE'
    let currentLean = 0
    let groundOffset = 0
    let landTimer = 0
    let wasGrounded = true
    let lastStepPhase = 0
    let prevSpeed = 0

    // Base speeds synchronized to retargeted stride lengths to prevent foot sliding
    const WALK_BASE_SPEED = 2.65
    const RUN_BASE_SPEED = 5.95

    root.userData.isRiggedHuman = true
    root.userData.mixer = mixer
    root.userData.actions = actions
    root.userData.currentAction = currentActionName
    root.userData.fsmState = fsmState
    root.userData.trackCount = this.retargetedClips?.walk?.tracks?.length || 0

    root.userData.setAnimState = (stateName, speedScale = 1.0, fadeDur = 0.16) => {
      const target = actions[stateName] ? stateName : 'idle'
      if (target !== currentActionName) {
        const prev = actions[currentActionName]
        const next = actions[target]
        if (next) next.reset().setEffectiveWeight(1).fadeIn(fadeDur).play()
        if (prev) prev.fadeOut(fadeDur)
        currentActionName = target
        root.userData.currentAction = target
      }
      if (actions[target]) actions[target].setEffectiveTimeScale(speedScale)
    }

    /**
     * Explicit Locomotion Animation State Machine:
     * IDLE -> WALK -> RUN -> STOP -> TURN -> JUMP -> LAND
     * Includes speed-matched playback rate, turning bank, landing squash absorption,
     * and planted-foot ground-height IK correction (tracks whichever foot is lowest).
     */
    root.userData.updateLocomotion = (dt, speedMag, turnRate = 0, grounded = true, groundY = 0, movingBackward = false) => {
      // Detect landing transition
      if (grounded && !wasGrounded) {
        landTimer = 0.24
      }
      wasGrounded = grounded
      if (landTimer > 0) landTimer = Math.max(0, landTimer - dt)

      const decelerating = speedMag < prevSpeed - 0.15
      prevSpeed = speedMag

      let desiredClip = 'idle'
      let timeScale = 1.0
      let fadeDur = 0.16

      if (!grounded) {
        fsmState = 'JUMP'
        desiredClip = 'run'
        timeScale = 0.18
        fadeDur = 0.1
      } else if (landTimer > 0) {
        fsmState = 'LAND'
        desiredClip = speedMag > 0.4 ? 'walk' : 'idle'
        timeScale = speedMag > 0.4 ? THREE.MathUtils.clamp(speedMag / WALK_BASE_SPEED, 0.7, 1.3) : 1.0
        fadeDur = 0.12
      } else if (speedMag > 4.2) {
        fsmState = 'RUN'
        desiredClip = 'run'
        timeScale = THREE.MathUtils.clamp(speedMag / RUN_BASE_SPEED, 0.72, 1.42)
      } else if (speedMag > 0.35) {
        fsmState = decelerating && speedMag < 1.3 ? 'STOP' : Math.abs(turnRate) > 3.2 ? 'TURN' : 'WALK'
        desiredClip = 'walk'
        const dirSign = movingBackward ? -1 : 1
        timeScale = THREE.MathUtils.clamp(speedMag / WALK_BASE_SPEED, 0.52, 1.45) * dirSign
        fadeDur = fsmState === 'STOP' ? 0.24 : 0.16
      } else if (Math.abs(turnRate) > 1.6) {
        fsmState = 'TURN'
        desiredClip = 'walk'
        timeScale = 0.42
        fadeDur = 0.2
      } else {
        fsmState = 'IDLE'
        desiredClip = 'idle'
        timeScale = 1.0
        fadeDur = 0.22
      }

      root.userData.fsmState = fsmState
      root.userData.setAnimState(desiredClip, timeScale, fadeDur)
      mixer.update(dt)

      // Subtle turning bank & forward sprint lean on spine
      const targetLean = THREE.MathUtils.clamp(-turnRate * 0.042 * Math.min(1, speedMag / 2.8), -0.14, 0.14)
      currentLean = THREE.MathUtils.lerp(currentLean, targetLean, 1 - Math.exp(-10 * dt))
      model.rotation.z = currentLean
      if (spineBone) {
        spineBone.rotation.x += THREE.MathUtils.clamp(speedMag * 0.011, 0, 0.085)
      }

      // Keep character model solidly grounded on true surface (NO per-step vertical pumping/hopping!)
      const landDip = landTimer > 0 ? Math.sin((landTimer / 0.24) * Math.PI) * -0.06 : 0
      groundOffset = THREE.MathUtils.lerp(groundOffset, landDip, 1 - Math.exp(-16 * dt))
      model.position.y = groundOffset

      // Detect heel-strike crossing twice per stride cycle for synchronized footsteps
      let footStrike = false
      if (grounded && speedMag > 0.45 && (desiredClip === 'walk' || desiredClip === 'run')) {
        const activeAction = actions[desiredClip]
        if (activeAction) {
          const dur = activeAction.getClip().duration || 1
          const phase = Math.floor((Math.abs(activeAction.time % dur) / dur) * 2)
          if (phase !== lastStepPhase) {
            lastStepPhase = phase
            footStrike = true
          }
        }
      }
      return footStrike
    }

    // Cache bind/rest local quaternions so procedural poses (e.g. bike rider) preserve RPM bone flips!
    const restQuats = new Map()
    const poseBones = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'Spine1']
    for (const bName of poseBones) {
      const b = model.getObjectByName(bName)
      if (b) restQuats.set(bName, b.quaternion.clone())
    }
    const qDelta = new THREE.Quaternion()
    const eTmp = new THREE.Euler()

    /**
     * Poses a visible character cleanly upright as a seated motorcycle/scooter rider
     * using relative delta rotations on top of each bone's rest quaternion (preserves
     * RPM's 180deg leg bone roll so feet point DOWN onto the footpegs/floorboard!).
     */
    root.userData.applyBikeRiderPose = (steer = 0, lean = 0, isScooter = false) => {
      root.userData.setAnimState('idle', 0.15, 0.1)
      mixer.update(0)
      model.position.y = 0
      model.rotation.z = 0

      const applyDelta = (bName, rx, ry, rz) => {
        const b = model.getObjectByName(bName)
        const rq = restQuats.get(bName)
        if (!b || !rq) return
        eTmp.set(rx, ry, rz, 'XYZ')
        qDelta.setFromEuler(eTmp)
        b.quaternion.copy(rq).multiply(qDelta)
      }

      // Thighs swing FORWARD (+X around inverted leg frame -> use -rx relative to rest; verify with hips forward!)
      const thighPitch = isScooter ? 1.18 : 1.02
      const kneeBend = isScooter ? 1.25 : 1.08
      const legSpread = isScooter ? 0.12 : 0.30
      applyDelta('LeftUpLeg', thighPitch, 0, legSpread)
      applyDelta('RightUpLeg', thighPitch, 0, -legSpread)
      applyDelta('LeftLeg', -kneeBend, 0, 0)
      applyDelta('RightLeg', -kneeBend, 0, 0)

      // Upper arms reach gently forward toward handlebars (relative to A-pose)
      applyDelta('LeftArm', -0.45 + steer * 0.1, 0, 0.12)
      applyDelta('RightArm', -0.45 - steer * 0.1, 0, -0.12)
      applyDelta('LeftForeArm', -0.35, 0, 0)
      applyDelta('RightForeArm', -0.35, 0, 0)
      applyDelta('Spine1', isScooter ? 0.1 : 0.18, 0, lean * 0.3)
    }

    return root
  }

  disposeObject(obj) {
    if (!obj) return
    obj.traverse((child) => {
      if (child.isMesh && child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material]
        for (const m of mats) m.dispose()
      }
    })
  }
}
