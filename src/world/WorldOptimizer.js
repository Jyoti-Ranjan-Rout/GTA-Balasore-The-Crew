import * as THREE from 'three'

/**
 * Runtime open-world culling & distance LOD manager.
 * - Uses true camera frustum culling on world chunks/props.
 * - Distance-culls distant dynamic agents & secondary foliage based on quality preset
 *   so Intel Iris Xe / integrated graphics stays smoothly playable.
 */
export class WorldOptimizer {
  constructor(camera) {
    this.camera = camera
    this.frustum = new THREE.Frustum()
    this.projScreenMatrix = new THREE.Matrix4()
    this.lodObjects = []
    this.maxPropDist = 230
    this.maxAgentDist = 140
    this.tmpSphere = new THREE.Sphere()
  }

  registerLODObject(obj, radius = 6, maxDist = 240) {
    this.lodObjects.push({ obj, radius, maxDist })
  }

  setQuality(preset) {
    if (preset === 'low') {
      this.maxPropDist = 160
      this.maxAgentDist = 90
    } else if (preset === 'high') {
      this.maxPropDist = 360
      this.maxAgentDist = 210
    } else {
      this.maxPropDist = 250
      this.maxAgentDist = 150
    }
  }

  update(trafficVehicles = [], pedestrians = []) {
    this.camera.updateMatrixWorld()
    this.projScreenMatrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix)

    const camPos = this.camera.position

    for (let i = 0; i < this.lodObjects.length; i++) {
      const entry = this.lodObjects[i]
      const dist = camPos.distanceTo(entry.obj.position)
      const cap = Math.min(entry.maxDist, this.maxPropDist)
      if (dist > cap) {
        entry.obj.visible = false
        continue
      }
      this.tmpSphere.set(entry.obj.position, entry.radius)
      entry.obj.visible = this.frustum.intersectsSphere(this.tmpSphere)
    }

    for (let i = 0; i < trafficVehicles.length; i++) {
      const v = trafficVehicles[i]
      if (!v.activeSlot) continue
      const d = camPos.distanceTo(v.mesh.position)
      v.mesh.visible = d <= this.maxAgentDist
    }

    for (let i = 0; i < pedestrians.length; i++) {
      const p = pedestrians[i]
      if (!p.userData.activeSlot) continue
      const d = camPos.distanceTo(p.position)
      p.visible = d <= this.maxAgentDist * 0.85
    }
  }
}
