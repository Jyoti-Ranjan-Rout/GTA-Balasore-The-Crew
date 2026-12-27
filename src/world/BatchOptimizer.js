import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Merges static non-skinned meshes that share the exact same Material instance
 * inside a container Group into one combined Mesh per material.
 * Dramatically cuts draw calls for architecture, trees, palms, streetlights & props
 * so integrated GPUs stay locked at smooth 60 FPS.
 */
export function batchGroupByMaterial(root) {
  root.updateMatrixWorld(true)
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert()

  const buckets = new Map()
  const toRemove = []

  root.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh) return
    if (Array.isArray(obj.material)) return
    if (obj.userData?.noBatch || obj.userData?.nightEmissive) return
    if (!obj.geometry?.attributes?.position) return

    const key = obj.material.uuid
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = {
        material: obj.material,
        geometries: [],
        castShadow: false,
        receiveShadow: false,
      }
      buckets.set(key, bucket)
    }

    const cloned = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()
    // Ensure consistent attribute set so mergeGeometries never fails
    if (!cloned.attributes.normal) cloned.computeVertexNormals()
    const hasUv = Boolean(cloned.attributes.uv)
    if (!hasUv) {
      const count = cloned.attributes.position.count
      cloned.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
    }
    for (const attr of Object.keys(cloned.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
        cloned.deleteAttribute(attr)
      }
    }

    const relMatrix = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld)
    cloned.applyMatrix4(relMatrix)
    bucket.geometries.push(cloned)
    bucket.castShadow = bucket.castShadow || obj.castShadow
    bucket.receiveShadow = bucket.receiveShadow || obj.receiveShadow
    toRemove.push(obj)
  })

  if (toRemove.length === 0) return root

  const mergedMeshes = []
  for (const bucket of buckets.values()) {
    if (bucket.geometries.length < 2) {
      bucket.geometries.forEach((g) => g.dispose())
      continue
    }
    const merged = mergeGeometries(bucket.geometries, false)
    bucket.geometries.forEach((g) => g.dispose())
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, bucket.material)
    mesh.castShadow = bucket.castShadow
    mesh.receiveShadow = bucket.receiveShadow
    mergedMeshes.push(mesh)
  }

  // Only remove originals for materials that actually got merged
  const mergedMatUuids = new Set(mergedMeshes.map((m) => m.material.uuid))
  for (const obj of toRemove) {
    if (mergedMatUuids.has(obj.material.uuid) && obj.parent) {
      obj.parent.remove(obj)
      obj.geometry.dispose()
    }
  }
  for (const m of mergedMeshes) {
    root.add(m)
  }
  return root
}
