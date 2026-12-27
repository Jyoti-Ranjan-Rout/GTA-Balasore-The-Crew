import * as THREE from 'three'

export function createIndianBuildingMaterials() {
  return {
    plaster: new THREE.MeshStandardMaterial({ color: 0xd6c6a5, roughness: 0.88, metalness: 0.01 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x9b4534, roughness: 0.82 }),
    rail: new THREE.MeshStandardMaterial({ color: 0x6b2f24, roughness: 0.72, metalness: 0.06 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x263542,
      roughness: 0.16,
      metalness: 0.12,
      clearcoat: 0.55,
    }),
  }
}

export function createModularBuilding(scene, options = {}) {
  const {
    position = [0, 0, 0],
    width = 36,
    depth = 18,
    floors = 3,
    colorMode = 'campus',
    mats = null,
  } = options
  const local = mats || createIndianBuildingMaterials()
  const wallMat = colorMode === 'shop' ? (local.shopPlaster || local.plaster) : (local.creamPlaster || local.plaster)
  const trimMat = local.terracotta || local.trim
  const winMat = local.grilledWindow || local.glass
  const group = new THREE.Group()

  const floorH = 3.4
  const h = floors * floorH
  const walls = new THREE.Mesh(new THREE.BoxGeometry(width, h, depth), wallMat)
  walls.position.y = h / 2
  walls.castShadow = true
  walls.receiveShadow = true
  group.add(walls)

  for (let floor = 0; floor < floors; floor++) {
    const y = 1.9 + floor * floorH
    const columns = 2 + Math.floor(width / 5.4)
    for (let column = 0; column < columns; column++) {
      const x = -width / 2 + 3.0 + column * ((width - 6.0) / Math.max(1, columns - 1))
      const win = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.5), winMat)
      win.position.set(x, y, depth / 2 + 0.04)
      win.userData.nightEmissive = true
      group.add(win)
      const hood = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 0.55), trimMat)
      hood.position.set(x, y + 0.82, depth / 2 + 0.25)
      group.add(hood)
      if (floor > 0) {
        const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.16, 0.65), wallMat)
        ledge.position.set(x, y - 0.92, depth / 2 + 0.3)
        group.add(ledge)
      }
    }
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, 0.35, depth + 0.8), wallMat)
  roof.position.y = h + 0.175
  roof.castShadow = true
  group.add(roof)
  const cap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.9, 0.14, depth + 0.9), trimMat)
  cap.position.y = h + 0.4
  group.add(cap)

  group.position.set(...position)
  scene.add(group)
  return group
}
