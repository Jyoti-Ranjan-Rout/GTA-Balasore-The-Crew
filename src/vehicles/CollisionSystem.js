import * as THREE from 'three'

/**
 * 2D Oriented Bounding Box (OBB) collision system using the Separating Axis Theorem (SAT).
 * Handles accurate rotated-rectangle vehicle-to-vehicle collisions, building/wall sliding
 * collisions, and mass-weighted impulse resolution without unrealistic bouncing or sticking.
 */
export function getOBBCorners(x, z, rotY, halfW, halfL) {
  const cos = Math.cos(rotY)
  const sin = Math.sin(rotY)
  // Local right axis = (cos, -sin), local forward axis = (sin, cos)
  const rx = cos * halfW
  const rz = -sin * halfW
  const fx = sin * halfL
  const fz = cos * halfL
  return [
    { x: x - rx - fx, z: z - rz - fz },
    { x: x + rx - fx, z: z + rz - fz },
    { x: x + rx + fx, z: z + rz + fz },
    { x: x - rx + fx, z: z - rz + fz },
  ]
}

function projectCorners(corners, ax, az) {
  let min = corners[0].x * ax + corners[0].z * az
  let max = min
  for (let i = 1; i < corners.length; i++) {
    const p = corners[i].x * ax + corners[i].z * az
    if (p < min) min = p
    if (p > max) max = p
  }
  return { min, max }
}

/**
 * Tests two oriented 2D rectangles via SAT.
 * Returns { overlap, nx, nz } pointing from B toward A (push direction for A), or null.
 */
export function testOBBvsOBB(a, b) {
  const cornersA = getOBBCorners(a.x, a.z, a.rotY, a.halfW, a.halfL)
  const cornersB = getOBBCorners(b.x, b.z, b.rotY, b.halfW, b.halfL)

  const axes = [
    { x: Math.cos(a.rotY), z: -Math.sin(a.rotY) },
    { x: Math.sin(a.rotY), z: Math.cos(a.rotY) },
    { x: Math.cos(b.rotY), z: -Math.sin(b.rotY) },
    { x: Math.sin(b.rotY), z: Math.cos(b.rotY) },
  ]

  let minOverlap = Infinity
  let bestAx = 0
  let bestAz = 0

  for (const axis of axes) {
    const pa = projectCorners(cornersA, axis.x, axis.z)
    const pb = projectCorners(cornersB, axis.x, axis.z)
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min)
    if (overlap <= 0) return null
    if (overlap < minOverlap) {
      minOverlap = overlap
      bestAx = axis.x
      bestAz = axis.z
    }
  }

  // Ensure normal points from B -> A
  const dx = a.x - b.x
  const dz = a.z - b.z
  if (dx * bestAx + dz * bestAz < 0) {
    bestAx = -bestAx
    bestAz = -bestAz
  }
  return { overlap: minOverlap, nx: bestAx, nz: bestAz }
}

/**
 * Tests an OBB vehicle against an axis-aligned static Box3 collider.
 * Returns { overlap, nx, nz } pushing vehicle out of wall, or null.
 */
export function testOBBvsAABB(obb, box) {
  const aabbObb = {
    x: (box.min.x + box.max.x) * 0.5,
    z: (box.min.z + box.max.z) * 0.5,
    rotY: 0,
    halfW: (box.max.x - box.min.x) * 0.5,
    halfL: (box.max.z - box.min.z) * 0.5,
  }
  return testOBBvsOBB(obb, aabbObb)
}

/**
 * Resolves vehicle vs static world colliders and vehicle vs traffic vehicles.
 * Returns collision events array for particles/audio feedback.
 */
export function resolveVehicleCollisions(playerCar, trafficVehicles, staticColliders) {
  const events = []
  const pObb = {
    x: playerCar.position.x,
    z: playerCar.position.z,
    rotY: playerCar.rotation.y,
    halfW: playerCar.halfW,
    halfL: playerCar.halfL,
  }

  // 1. Player vehicle vs Static Building / Gate / Wall AABBs
  for (let i = 0; i < staticColliders.length; i++) {
    const box = staticColliders[i]
    // Broad-phase quick reject
    if (
      pObb.x + 3.5 < box.min.x || pObb.x - 3.5 > box.max.x ||
      pObb.z + 3.5 < box.min.z || pObb.z - 3.5 > box.max.z
    ) continue

    const hit = testOBBvsAABB(pObb, box)
    if (!hit) continue

    // Separate cleanly outside wall
    playerCar.position.x += hit.nx * (hit.overlap + 0.02)
    playerCar.position.z += hit.nz * (hit.overlap + 0.02)
    pObb.x = playerCar.position.x
    pObb.z = playerCar.position.z

    const vn = playerCar.vx * hit.nx + playerCar.vz * hit.nz
    if (vn < 0) {
      const restitution = 0.14
      const impulse = -(1 + restitution) * vn
      playerCar.vx += hit.nx * impulse
      playerCar.vz += hit.nz * impulse
      // Scrub tangential scrape speed
      playerCar.vx *= 0.88
      playerCar.vz *= 0.88
      if (Math.abs(vn) > 1.2) {
        events.push({
          x: playerCar.position.x - hit.nx * playerCar.halfW,
          y: 0.65,
          z: playerCar.position.z - hit.nz * playerCar.halfW,
          impulse: Math.abs(vn),
          type: 'wall',
        })
      }
    }
  }

  // 2. Player vehicle vs Traffic vehicles (mass-weighted momentum & separation)
  for (let i = 0; i < trafficVehicles.length; i++) {
    const t = trafficVehicles[i]
    if (!t.mesh.visible) continue
    // Broad-phase radius check
    const dx = pObb.x - t.mesh.position.x
    const dz = pObb.z - t.mesh.position.z
    if (dx * dx + dz * dz > 36) continue

    const tObb = {
      x: t.mesh.position.x,
      z: t.mesh.position.z,
      rotY: t.mesh.rotation.y,
      halfW: t.halfW ?? t.spec?.halfW ?? 0.92,
      halfL: t.halfL ?? t.spec?.halfL ?? 2.1,
    }
    const hit = testOBBvsOBB(pObb, tObb)
    if (!hit) continue

    const mA = playerCar.mass || 1450
    const mB = t.mass ?? t.spec?.mass ?? 1150
    const totalM = mA + mB
    const shareA = mB / totalM
    const shareB = mA / totalM

    // Separate both vehicles cleanly so they never stay stuck inside each other
    const push = hit.overlap + 0.04
    playerCar.position.x += hit.nx * push * shareA
    playerCar.position.z += hit.nz * push * shareA
    pObb.x = playerCar.position.x
    pObb.z = playerCar.position.z

    t.offsetX = (t.offsetX || 0) - hit.nx * push * shareB
    t.offsetZ = (t.offsetZ || 0) - hit.nz * push * shareB
    t.mesh.position.x -= hit.nx * push * shareB
    t.mesh.position.z -= hit.nz * push * shareB

    // Compute relative velocity along impact normal
    const tVx = t.vx || 0
    const tVz = t.vz || 0
    const rvx = playerCar.vx - tVx
    const rvz = playerCar.vz - tVz
    const vn = rvx * hit.nx + rvz * hit.nz

    if (vn < 0) {
      const restitution = 0.2
      const j = (-(1 + restitution) * vn) / (1 / mA + 1 / mB)
      playerCar.vx += (hit.nx * j) / mA
      playerCar.vz += (hit.nz * j) / mA
      // Slight recovery pause + knockback on traffic vehicle (parked vehicles absorb push without drifting forever)
      if (!t.isParked) {
        t.impactVx = (t.impactVx || 0) - (hit.nx * j) / mB
        t.impactVz = (t.impactVz || 0) - (hit.nz * j) / mB
        t.stunTimer = Math.max(t.stunTimer || 0, 1.4)
        t.currentSpeed = Math.min(t.currentSpeed || 0, 0.002)
      }

      // Gentle yaw kick on glancing hits (avoid spinning wildly!)
      const forwardX = -Math.sin(playerCar.rotation.y)
      const forwardZ = -Math.cos(playerCar.rotation.y)
      const cross = forwardX * hit.nz - forwardZ * hit.nx
      playerCar.angularVel = (playerCar.angularVel || 0) + THREE.MathUtils.clamp(cross * Math.abs(vn) * 0.04, -0.8, 0.8)

      if (Math.abs(vn) > 1.0) {
        events.push({
          x: (pObb.x + tObb.x) * 0.5,
          y: 0.72,
          z: (pObb.z + tObb.z) * 0.5,
          impulse: Math.abs(vn),
          type: 'vehicle',
        })
      }
    }
  }

  return events
}
