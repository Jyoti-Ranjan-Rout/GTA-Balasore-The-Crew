import * as THREE from 'three'

const POLYHAVEN_TEXTURES = {
  asphalt: {
    albedo: 'asphalt_albedo.jpg',
    normal: 'asphalt_normal_gl.jpg',
    roughness: 'asphalt_roughness.jpg',
    ao: 'asphalt_ao.jpg',
  },
  concrete: {
    albedo: 'concrete_albedo.jpg',
    normal: 'concrete_normal_gl.jpg',
    roughness: 'concrete_roughness.jpg',
    ao: 'concrete_ao.jpg',
  },
}

export async function loadSourcedPBRTextures(renderer) {
  const loader = new THREE.TextureLoader()
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  const loadTexture = async (file, colorSpace = THREE.NoColorSpace) => {
    const texture = await loader.loadAsync(`/assets/textures/polyhaven/${file}`)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.colorSpace = colorSpace
    texture.anisotropy = anisotropy
    return texture
  }

  const sets = await Promise.all(Object.entries(POLYHAVEN_TEXTURES).map(async ([name, files]) => {
    const [albedo, normal, roughness, ao] = await Promise.all([
      loadTexture(files.albedo, THREE.SRGBColorSpace),
      loadTexture(files.normal),
      loadTexture(files.roughness),
      loadTexture(files.ao),
    ])
    return [name, { albedo, normal, roughness, ao }]
  }))

  return Object.fromEntries(sets)
}

export function applySourcedPBRTextures(material, sourceMaps, repeat, tint, normalStrength, aoIntensity = 0.55) {
  const cloneMap = (texture) => {
    const clone = texture.clone()
    clone.repeat.set(repeat[0], repeat[1])
    clone.needsUpdate = true
    return clone
  }

  material.map = cloneMap(sourceMaps.albedo)
  material.normalMap = cloneMap(sourceMaps.normal)
  material.normalScale.set(normalStrength, normalStrength)
  material.roughnessMap = cloneMap(sourceMaps.roughness)
  material.aoMap = cloneMap(sourceMaps.ao)
  material.aoMapIntensity = aoIntensity
  material.color.setHex(tint)
  material.roughness = 0.94
  material.metalness = 0
  material.needsUpdate = true
}

export function ensureAOTextureUVs(scene) {
  scene.traverse((object) => {
    if (!object.isMesh || !object.geometry) return
    const materials = Array.isArray(object.material)
      ? object.material
      : object.material
        ? [object.material]
        : []
    if (!materials.some((material) => material.aoMap)) return

    const uv = object.geometry.getAttribute('uv')
    if (uv && !object.geometry.getAttribute('uv2')) {
      object.geometry.setAttribute('uv2', uv.clone())
    }
  })
}

function makeCanvas(size = 512) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return c
}

function seededNoise(seed = 1337) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/**
 * Generates a tangent-space normal map from a grayscale height canvas using Sobel filter.
 */
function heightCanvasToNormalTexture(heightCanvas, strength = 2.0, repeat = [1, 1]) {
  const w = heightCanvas.width
  const h = heightCanvas.height
  const hCtx = heightCanvas.getContext('2d')
  const src = hCtx.getImageData(0, 0, w, h).data

  const outCanvas = makeCanvas(w)
  const oCtx = outCanvas.getContext('2d')
  const dst = oCtx.createImageData(w, h)

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w
    const wy = ((y % h) + h) % h
    return src[(wy * w + wx) * 4] / 255
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1)
      const l = sample(x - 1, y)
      const bl = sample(x - 1, y + 1)
      const t = sample(x, y - 1)
      const b = sample(x, y + 1)
      const tr = sample(x + 1, y - 1)
      const r = sample(x + 1, y)
      const br = sample(x + 1, y + 1)

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength
      const dz = 1.0
      const len = Math.hypot(dx, dy, dz) || 1

      const idx = (y * w + x) * 4
      dst.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255)
      dst.data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255)
      dst.data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255)
      dst.data[idx + 3] = 255
    }
  }
  oCtx.putImageData(dst, 0, 0)
  const tex = new THREE.CanvasTexture(outCanvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat[0], repeat[1])
  tex.colorSpace = THREE.NoColorSpace
  tex.anisotropy = 4
  return tex
}

function finalizeTexture(canvas, isSRGB, repeat = [1, 1], wrap = true) {
  const tex = new THREE.CanvasTexture(canvas)
  if (wrap) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(repeat[0], repeat[1])
  }
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

function createAsphaltSet(repeat = [2, 48]) {
  const size = 512
  const rand = seededNoise(101)
  const albedo = makeCanvas(size)
  const height = makeCanvas(size)
  const rough = makeCanvas(size)
  const aCtx = albedo.getContext('2d')
  const hCtx = height.getContext('2d')
  const rCtx = rough.getContext('2d')

  // Warm dusty Indian charcoal asphalt base
  aCtx.fillStyle = '#383a3d'
  aCtx.fillRect(0, 0, size, size)
  hCtx.fillStyle = '#808080'
  hCtx.fillRect(0, 0, size, size)
  rCtx.fillStyle = '#d4d4d4'
  rCtx.fillRect(0, 0, size, size)

  // Low-frequency dusty weathering bands & tire tracks
  for (let i = 0; i < 42; i++) {
    const x = rand() * size
    const w = 18 + rand() * 55
    const g = aCtx.createLinearGradient(x - w, 0, x + w, 0)
    const dark = rand() > 0.45
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(0.5, dark ? 'rgba(22,23,25,0.12)' : 'rgba(130,118,98,0.10)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    aCtx.fillStyle = g
    aCtx.fillRect(x - w, 0, w * 2, size)
  }

  // Polished tire-path strips (slightly darker and smoother)
  for (const cx of [size * 0.28, size * 0.72]) {
    const g = aCtx.createLinearGradient(cx - 56, 0, cx + 56, 0)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(0.5, 'rgba(18,19,21,0.22)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    aCtx.fillStyle = g
    aCtx.fillRect(cx - 56, 0, 112, size)

    const rg = rCtx.createLinearGradient(cx - 56, 0, cx + 56, 0)
    rg.addColorStop(0, 'rgba(180,180,180,0)')
    rg.addColorStop(0.5, 'rgba(120,120,120,0.45)')
    rg.addColorStop(1, 'rgba(180,180,180,0)')
    rCtx.fillStyle = rg
    rCtx.fillRect(cx - 56, 0, 112, size)
  }

  // Edge dust shoulder staining
  for (const [edge, dir] of [[0, 1], [size, -1]]) {
    const g = aCtx.createLinearGradient(edge, 0, edge + dir * 64, 0)
    g.addColorStop(0, 'rgba(128,112,88,0.34)')
    g.addColorStop(1, 'rgba(128,112,88,0)')
    aCtx.fillStyle = g
    aCtx.fillRect(dir > 0 ? 0 : size - 64, 0, 64, size)
  }

  // Fine stone aggregate grain across albedo, height & roughness
  const aImg = aCtx.getImageData(0, 0, size, size)
  const hImg = hCtx.getImageData(0, 0, size, size)
  const rImg = rCtx.getImageData(0, 0, size, size)
  for (let i = 0; i < aImg.data.length; i += 4) {
    const n = (rand() - 0.5)
    const grain = n * 28
    const speck = rand() > 0.985 ? 24 : 0
    aImg.data[i] = Math.max(0, Math.min(255, aImg.data[i] + grain + speck))
    aImg.data[i + 1] = Math.max(0, Math.min(255, aImg.data[i + 1] + grain + speck * 0.95))
    aImg.data[i + 2] = Math.max(0, Math.min(255, aImg.data[i + 2] + grain + speck * 0.85))
    const hv = Math.max(0, Math.min(255, 128 + n * 70 + speck))
    hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv
    const rv = Math.max(90, Math.min(250, rImg.data[i] + n * 42))
    rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rv
  }
  aCtx.putImageData(aImg, 0, 0)
  hCtx.putImageData(hImg, 0, 0)
  rCtx.putImageData(rImg, 0, 0)

  // Hairline tar cracks
  aCtx.strokeStyle = 'rgba(18,18,20,0.55)'
  hCtx.strokeStyle = 'rgba(40,40,40,0.75)'
  for (let c = 0; c < 6; c++) {
    let x = rand() * size
    let y = rand() * size
    aCtx.lineWidth = hCtx.lineWidth = 1 + rand() * 1.4
    aCtx.beginPath()
    hCtx.beginPath()
    aCtx.moveTo(x, y)
    hCtx.moveTo(x, y)
    for (let s = 0; s < 12; s++) {
      x += (rand() - 0.5) * 44
      y += rand() * 28
      aCtx.lineTo(x, y)
      hCtx.lineTo(x, y)
    }
    aCtx.stroke()
    hCtx.stroke()
  }

  return {
    map: finalizeTexture(albedo, true, repeat),
    normalMap: heightCanvasToNormalTexture(height, 2.2, repeat),
    roughnessMap: finalizeTexture(rough, false, repeat),
  }
}

function createGrassGroundSet(repeat = [24, 30]) {
  const size = 512
  const rand = seededNoise(202)
  const albedo = makeCanvas(size)
  const height = makeCanvas(size)
  const rough = makeCanvas(size)
  const aCtx = albedo.getContext('2d')
  const hCtx = height.getContext('2d')
  const rCtx = rough.getContext('2d')

  // Natural muted coastal Odisha grass (olive-green + dry sandy earth patches)
  aCtx.fillStyle = '#56643d'
  aCtx.fillRect(0, 0, size, size)
  hCtx.fillStyle = '#808080'
  hCtx.fillRect(0, 0, size, size)
  rCtx.fillStyle = '#eaeaea'
  rCtx.fillRect(0, 0, size, size)

  // Soft low-frequency mottling (dry grass, damp dark green, exposed sandy soil)
  for (let i = 0; i < 95; i++) {
    const x = rand() * size
    const y = rand() * size
    const rad = 24 + rand() * 78
    const pick = rand()
    const col = pick < 0.36
      ? 'rgba(116,104,70,0.28)'   // dry straw/soil
      : pick < 0.7
        ? 'rgba(62,78,42,0.32)'   // lush olive patch
        : 'rgba(104,92,66,0.20)'  // dusty earth
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = aCtx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad)
        g.addColorStop(0, col)
        g.addColorStop(1, 'rgba(0,0,0,0)')
        aCtx.fillStyle = g
        aCtx.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2)
      }
    }
  }

  // Fine blade strokes
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size
    const y = rand() * size
    const len = 3 + rand() * 7
    const ang = (rand() - 0.5) * 1.4
    const pick = rand()
    aCtx.strokeStyle = pick < 0.35
      ? 'rgba(122,126,74,0.42)'
      : pick < 0.72
        ? 'rgba(58,74,38,0.45)'
        : 'rgba(148,130,86,0.30)'
    aCtx.lineWidth = 1
    aCtx.beginPath()
    aCtx.moveTo(x, y)
    aCtx.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len)
    aCtx.stroke()

    hCtx.strokeStyle = pick > 0.5 ? 'rgba(185,185,185,0.45)' : 'rgba(90,90,90,0.4)'
    hCtx.beginPath()
    hCtx.moveTo(x, y)
    hCtx.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len)
    hCtx.stroke()
  }

  // Subtle grain
  const aImg = aCtx.getImageData(0, 0, size, size)
  for (let i = 0; i < aImg.data.length; i += 4) {
    const n = (rand() - 0.5) * 14
    aImg.data[i] = Math.max(0, Math.min(255, aImg.data[i] + n))
    aImg.data[i + 1] = Math.max(0, Math.min(255, aImg.data[i + 1] + n))
    aImg.data[i + 2] = Math.max(0, Math.min(255, aImg.data[i + 2] + n))
  }
  aCtx.putImageData(aImg, 0, 0)

  return {
    map: finalizeTexture(albedo, true, repeat),
    normalMap: heightCanvasToNormalTexture(height, 1.8, repeat),
    roughnessMap: finalizeTexture(rough, false, repeat),
  }
}

function createCreamPlasterSet(repeat = [2, 2], baseHex = '#ddd0b2') {
  const size = 512
  const rand = seededNoise(303 + baseHex.charCodeAt(1))
  const albedo = makeCanvas(size)
  const height = makeCanvas(size)
  const rough = makeCanvas(size)
  const aCtx = albedo.getContext('2d')
  const hCtx = height.getContext('2d')
  const rCtx = rough.getContext('2d')

  aCtx.fillStyle = baseHex
  aCtx.fillRect(0, 0, size, size)
  hCtx.fillStyle = '#808080'
  hCtx.fillRect(0, 0, size, size)
  rCtx.fillStyle = '#dcdcdc'
  rCtx.fillRect(0, 0, size, size)

  // Stucco blotches
  for (let i = 0; i < 60; i++) {
    const x = rand() * size
    const y = rand() * size
    const rad = 20 + rand() * 85
    const dark = rand() > 0.5
    const g = aCtx.createRadialGradient(x, y, 0, x, y, rad)
    g.addColorStop(0, dark ? 'rgba(92,80,62,0.06)' : 'rgba(255,248,232,0.06)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    aCtx.fillStyle = g
    aCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }

  // Subtle vertical monsoon weathering streaks
  for (let i = 0; i < 28; i++) {
    const x = rand() * size
    const y = rand() * size * 0.4
    const h = 80 + rand() * 240
    const w = 6 + rand() * 22
    const g = aCtx.createLinearGradient(x, y, x, y + h)
    g.addColorStop(0, 'rgba(72,66,54,0.11)')
    g.addColorStop(1, 'rgba(72,66,54,0)')
    aCtx.fillStyle = g
    aCtx.fillRect(x - w / 2, y, w, h)
  }

  const aImg = aCtx.getImageData(0, 0, size, size)
  const hImg = hCtx.getImageData(0, 0, size, size)
  const rImg = rCtx.getImageData(0, 0, size, size)
  for (let i = 0; i < aImg.data.length; i += 4) {
    const n = (rand() - 0.5) * 14
    aImg.data[i] = Math.max(0, Math.min(255, aImg.data[i] + n))
    aImg.data[i + 1] = Math.max(0, Math.min(255, aImg.data[i + 1] + n))
    aImg.data[i + 2] = Math.max(0, Math.min(255, aImg.data[i + 2] + n))
    const hv = Math.max(0, Math.min(255, 128 + n * 3.0))
    hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv
    const rv = Math.max(150, Math.min(252, 220 + n * 2.0))
    rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rv
  }
  aCtx.putImageData(aImg, 0, 0)
  hCtx.putImageData(hImg, 0, 0)
  rCtx.putImageData(rImg, 0, 0)

  return {
    map: finalizeTexture(albedo, true, repeat),
    normalMap: heightCanvasToNormalTexture(height, 1.4, repeat),
    roughnessMap: finalizeTexture(rough, false, repeat),
  }
}

/**
 * Matches the real BSE courtyard pavers seen in key-007.jpg and key-002.jpg:
 * warm terracotta-red, dusty mauve-brown and pale grey interlocking diamond/cross tiles.
 */
function createCourtyardPaverSet(repeat = [10, 12]) {
  const size = 512
  const rand = seededNoise(404)
  const albedo = makeCanvas(size)
  const height = makeCanvas(size)
  const rough = makeCanvas(size)
  const aCtx = albedo.getContext('2d')
  const hCtx = height.getContext('2d')
  const rCtx = rough.getContext('2d')

  // Sandy grout base
  aCtx.fillStyle = '#9e9283'
  aCtx.fillRect(0, 0, size, size)
  hCtx.fillStyle = '#404040'
  hCtx.fillRect(0, 0, size, size)
  rCtx.fillStyle = '#f0f0f0'
  rCtx.fillRect(0, 0, size, size)

  const cell = 64
  for (let row = 0; row < size / cell; row++) {
    for (let col = 0; col < size / cell; col++) {
      const cx = col * cell + cell / 2
      const cy = row * cell + cell / 2
      const isAccent = (row + col) % 2 === 0
      const jitter = Math.round((rand() - 0.5) * 14)

      if (isAccent) {
        aCtx.fillStyle = `rgb(${152 + jitter},${124 + jitter},${116 + jitter})`
      } else {
        aCtx.fillStyle = `rgb(${176 + jitter},${166 + jitter},${154 + jitter})`
      }
      aCtx.fillRect(col * cell + 2, row * cell + 2, cell - 4, cell - 4)

      // Subtle diamond motif inside each paver matching key-007.jpg
      aCtx.fillStyle = isAccent
        ? `rgb(${132 + jitter},${106 + jitter},${99 + jitter})`
        : `rgb(${194 + jitter},${184 + jitter},${170 + jitter})`
      aCtx.beginPath()
      aCtx.moveTo(cx, cy - 16)
      aCtx.lineTo(cx + 16, cy)
      aCtx.lineTo(cx, cy + 16)
      aCtx.lineTo(cx - 16, cy)
      aCtx.closePath()
      aCtx.fill()

      hCtx.fillStyle = '#c8c8c8'
      hCtx.fillRect(col * cell + 3, row * cell + 3, cell - 6, cell - 6)
      hCtx.fillStyle = '#dcdcdc'
      hCtx.beginPath()
      hCtx.moveTo(cx, cy - 16)
      hCtx.lineTo(cx + 16, cy)
      hCtx.lineTo(cx, cy + 16)
      hCtx.lineTo(cx - 16, cy)
      hCtx.closePath()
      hCtx.fill()

      const rv = Math.round(195 + rand() * 35)
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`
      rCtx.fillRect(col * cell + 2, row * cell + 2, cell - 4, cell - 4)
    }
  }

  // Dusty weathering & foot-traffic speckle
  const aImg = aCtx.getImageData(0, 0, size, size)
  for (let i = 0; i < aImg.data.length; i += 4) {
    const n = (rand() - 0.5) * 16
    aImg.data[i] = Math.max(0, Math.min(255, aImg.data[i] + n))
    aImg.data[i + 1] = Math.max(0, Math.min(255, aImg.data[i + 1] + n))
    aImg.data[i + 2] = Math.max(0, Math.min(255, aImg.data[i + 2] + n))
  }
  aCtx.putImageData(aImg, 0, 0)

  return {
    map: finalizeTexture(albedo, true, repeat),
    normalMap: heightCanvasToNormalTexture(height, 2.5, repeat),
    roughnessMap: finalizeTexture(rough, false, repeat),
  }
}

/**
 * Sidewalk concrete slabs with expansion joints and subtle grit.
 */
function createSidewalkSet(repeat = [1, 30]) {
  const size = 512
  const rand = seededNoise(505)
  const albedo = makeCanvas(size)
  const height = makeCanvas(size)
  const aCtx = albedo.getContext('2d')
  const hCtx = height.getContext('2d')

  aCtx.fillStyle = '#aba69a'
  aCtx.fillRect(0, 0, size, size)
  hCtx.fillStyle = '#a8a8a8'
  hCtx.fillRect(0, 0, size, size)

  // Expansion joints
  aCtx.strokeStyle = 'rgba(65,62,54,0.65)'
  hCtx.strokeStyle = '#383838'
  aCtx.lineWidth = hCtx.lineWidth = 4
  for (let y = 0; y < size; y += 128) {
    aCtx.beginPath(); aCtx.moveTo(0, y); aCtx.lineTo(size, y); aCtx.stroke()
    hCtx.beginPath(); hCtx.moveTo(0, y); hCtx.lineTo(size, y); hCtx.stroke()
  }
  for (let x = 0; x < size; x += 256) {
    aCtx.beginPath(); aCtx.moveTo(x, 0); aCtx.lineTo(x, size); aCtx.stroke()
    hCtx.beginPath(); hCtx.moveTo(x, 0); hCtx.lineTo(x, size); hCtx.stroke()
  }

  // Moss/dirt edge stain
  for (let i = 0; i < 40; i++) {
    const x = rand() * size
    const y = rand() * size
    const rad = 14 + rand() * 44
    const g = aCtx.createRadialGradient(x, y, 0, x, y, rad)
    g.addColorStop(0, rand() > 0.35 ? 'rgba(84,78,62,0.16)' : 'rgba(64,78,44,0.14)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    aCtx.fillStyle = g
    aCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }

  const aImg = aCtx.getImageData(0, 0, size, size)
  const hImg = hCtx.getImageData(0, 0, size, size)
  for (let i = 0; i < aImg.data.length; i += 4) {
    const n = (rand() - 0.5) * 18
    aImg.data[i] = Math.max(0, Math.min(255, aImg.data[i] + n))
    aImg.data[i + 1] = Math.max(0, Math.min(255, aImg.data[i + 1] + n))
    aImg.data[i + 2] = Math.max(0, Math.min(255, aImg.data[i + 2] + n))
    const hv = Math.max(0, Math.min(255, hImg.data[i] + n * 2))
    hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv
  }
  aCtx.putImageData(aImg, 0, 0)
  hCtx.putImageData(hImg, 0, 0)

  return {
    map: finalizeTexture(albedo, true, repeat),
    normalMap: heightCanvasToNormalTexture(height, 2.0, repeat),
  }
}

/**
 * Fibrous tropical tree bark (mango / neem / banyan).
 */
function createBarkSet(repeat = [2, 3]) {
  const size = 256
  const rand = seededNoise(606)
  const albedo = makeCanvas(size)
  const height = makeCanvas(size)
  const aCtx = albedo.getContext('2d')
  const hCtx = height.getContext('2d')

  aCtx.fillStyle = '#4e4033'
  aCtx.fillRect(0, 0, size, size)
  hCtx.fillStyle = '#707070'
  hCtx.fillRect(0, 0, size, size)

  for (let i = 0; i < 160; i++) {
    const x = rand() * size
    const w = 2 + rand() * 7
    const dark = rand() > 0.42
    aCtx.fillStyle = dark ? 'rgba(42,32,24,0.52)' : 'rgba(110,94,76,0.34)'
    aCtx.fillRect(x, 0, w, size)
    hCtx.fillStyle = dark ? 'rgba(38,38,38,0.65)' : 'rgba(195,195,195,0.55)'
    hCtx.fillRect(x, 0, w, size)
  }
  // Horizontal bark ridges & subtle lichen
  for (let i = 0; i < 80; i++) {
    aCtx.fillStyle = rand() > 0.15 ? 'rgba(36,28,22,0.3)' : 'rgba(92,102,74,0.22)'
    aCtx.fillRect(rand() * size, rand() * size, 12 + rand() * 24, 2 + rand() * 4)
  }

  return {
    map: finalizeTexture(albedo, true, repeat),
    normalMap: heightCanvasToNormalTexture(height, 2.8, repeat),
  }
}

/**
 * Alpha-cutout tropical mango/neem leaf cluster texture for realistic branching canopies.
 */
function createLeafClusterTexture(tint = 'mango') {
  const size = 256
  const rand = seededNoise(tint === 'mango' ? 707 : tint === 'shrub' ? 808 : 909)
  const c = makeCanvas(size)
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, size, size)

  // Thin twig core
  ctx.strokeStyle = '#3f3528'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(size * 0.5, size * 0.94)
  ctx.quadraticCurveTo(size * 0.48, size * 0.55, size * 0.52, size * 0.12)
  ctx.stroke()

  const palette = tint === 'croton'
    ? ['#5c2820', '#7e3022', '#495a2a', '#9c6e26', '#6b2520']
    : tint === 'shrub'
      ? ['#2f4926', '#3d5c2f', '#4e6c36', '#283e20', '#5a763a']
      : ['#2b4622', '#355628', '#426630', '#4f7334', '#263d1e']

  const leafCount = tint === 'shrub' ? 46 : 58
  for (let i = 0; i < leafCount; i++) {
    const cx = size * 0.5 + (rand() - 0.5) * size * 0.72
    const cy = size * 0.5 + (rand() - 0.5) * size * 0.72
    const dist = Math.hypot(cx - size * 0.5, cy - size * 0.5)
    if (dist > size * 0.44) continue
    const ang = Math.atan2(cy - size * 0.5, cx - size * 0.5) + (rand() - 0.5) * 0.9
    const lw = (tint === 'mango' ? 10 : 8) + rand() * 8
    const ll = (tint === 'mango' ? 28 : 20) + rand() * 18

    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(ang)
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)]
    ctx.beginPath()
    ctx.ellipse(ll * 0.4, 0, ll * 0.55, lw * 0.42, 0, 0, Math.PI * 2)
    ctx.fill()

    // Leaf midrib highlight
    ctx.strokeStyle = 'rgba(130,156,88,0.32)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(ll * 0.85, 0)
    ctx.stroke()
    ctx.restore()
  }

  return finalizeTexture(c, true, [1, 1], false)
}

/**
 * Alpha-cutout feathered coconut palm frond texture.
 */
function createPalmFrondTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 512
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, c.width, c.height)

  // Central rachis stem
  ctx.strokeStyle = '#536234'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(128, 505)
  ctx.lineTo(128, 12)
  ctx.stroke()

  const pairs = 28
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1)
    const y = 490 - t * 465
    const reach = Math.sin(t * Math.PI * 0.92 + 0.14) * 116
    for (const side of [-1, 1]) {
      ctx.fillStyle = i % 2 === 0 ? '#3a5728' : '#4a6932'
      ctx.beginPath()
      ctx.moveTo(128, y)
      ctx.quadraticCurveTo(128 + side * reach * 0.6, y - 10, 128 + side * reach, y - 24 - (1 - t) * 14)
      ctx.quadraticCurveTo(128 + side * reach * 0.5, y + 6, 128, y + 7)
      ctx.closePath()
      ctx.fill()
    }
  }
  return finalizeTexture(c, true, [1, 1], false)
}

/**
 * Window grille + dark glass interior texture for realistic Indian college rooms.
 */
function createGrilledWindowTexture() {
  const size = 256
  const c = makeCanvas(size)
  const ctx = c.getContext('2d')

  // Deep cool-dark room interior gradient with faint sky reflection
  const g = ctx.createLinearGradient(0, 0, 0, size)
  g.addColorStop(0, '#2a3946')
  g.addColorStop(0.55, '#192229')
  g.addColorStop(1, '#12161a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)

  // Subtle diagonal glass reflection
  ctx.fillStyle = 'rgba(170,205,230,0.12)'
  ctx.beginPath()
  ctx.moveTo(20, 0); ctx.lineTo(100, 0); ctx.lineTo(35, size); ctx.lineTo(0, size); ctx.closePath(); ctx.fill()

  // Diamond iron security grille (seen in BSE key-002.jpg!)
  ctx.strokeStyle = '#1b1d20'
  ctx.lineWidth = 4
  for (let i = -size; i < size * 2; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + size, size); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(i, size); ctx.lineTo(i + size, 0); ctx.stroke()
  }

  // Wooden window frame + center mullion
  ctx.strokeStyle = '#4e2e20'
  ctx.lineWidth = 18
  ctx.strokeRect(0, 0, size, size)
  ctx.lineWidth = 10
  ctx.beginPath(); ctx.moveTo(size / 2, 0); ctx.lineTo(size / 2, size); ctx.stroke()

  return finalizeTexture(c, true, [1, 1], false)
}

/**
 * Yellow-and-black painted Indian roadside curb blocks.
 */
function createCurbStripeTexture(repeat = [12, 1]) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const ctx = c.getContext('2d')
  const rand = seededNoise(999)
  ctx.fillStyle = '#252627'
  ctx.fillRect(0, 0, 256, 64)
  ctx.fillStyle = '#c8a33a'
  ctx.fillRect(0, 0, 128, 64)

  // Chipped weathered paint speckles
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(130,122,108,0.34)' : 'rgba(30,28,24,0.28)'
    ctx.fillRect(rand() * 256, rand() * 64, 2 + rand() * 5, 2 + rand() * 4)
  }
  return finalizeTexture(c, true, repeat)
}

/**
 * Corrugated tin roof / shop shutter texture.
 */
function createShutterTexture(base = '#55606b') {
  const size = 256
  const c = makeCanvas(size)
  const height = makeCanvas(size)
  const ctx = c.getContext('2d')
  const hCtx = height.getContext('2d')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, size, size)
  hCtx.fillStyle = '#808080'
  hCtx.fillRect(0, 0, size, size)
  for (let y = 0; y < size; y += 10) {
    ctx.fillStyle = 'rgba(20,24,28,0.35)'
    ctx.fillRect(0, y, size, 3)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.fillRect(0, y + 3, size, 2)
    hCtx.fillStyle = '#404040'
    hCtx.fillRect(0, y, size, 3)
    hCtx.fillStyle = '#c4c4c4'
    hCtx.fillRect(0, y + 4, size, 4)
  }
  return {
    map: finalizeTexture(c, true, [1, 1]),
    normalMap: heightCanvasToNormalTexture(height, 2.2, [1, 1]),
  }
}

export function createPBRMaterialLibrary() {
  const asphalt = createAsphaltSet([1.5, 44])
  const crossAsphalt = createAsphaltSet([1.2, 36])
  const grass = createGrassGroundSet([22, 28])
  const creamPlaster = createCreamPlasterSet([3, 2], '#ded0b1')
  const paleGatePlaster = createCreamPlasterSet([2, 2], '#dedbd0')
  const terracotta = createCreamPlasterSet([2, 1], '#9a4233')
  const warmShopPlaster = createCreamPlasterSet([2, 1], '#c8b89a')
  const pavers = createCourtyardPaverSet([9, 11])
  const sidewalk = createSidewalkSet([1, 28])
  const bark = createBarkSet([2, 3])
  const leafMango = createLeafClusterTexture('mango')
  const leafShrub = createLeafClusterTexture('shrub')
  const leafCroton = createLeafClusterTexture('croton')
  const palmFrond = createPalmFrondTexture()
  const grilledWindow = createGrilledWindowTexture()
  const curbStripe = createCurbStripeTexture([28, 1])
  const shutter = createShutterTexture('#5d6770')

  // Shared sunlight direction uniform updated live by DayNightSystem for backlit leaf translucency!
  const sunDirUniform = { value: new THREE.Vector3(0.4, 0.72, 0.35).normalize() }
  const applyLeafTranslucency = (mat, tintHex = 0x89b842, strength = 0.42) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDir = sunDirUniform
      shader.uniforms.uTransColor = { value: new THREE.Color(tintHex) }
      shader.uniforms.uTransStrength = { value: strength }
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform vec3 uSunDir;
           uniform vec3 uTransColor;
           uniform float uTransStrength;`,
        )
        .replace(
          '#include <dithering_fragment>',
          `vec3 vDir = normalize(vViewPosition);
           vec3 lDir = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
           float backAmt = pow(max(dot(vDir, -lDir), 0.0), 2.8);
           gl_FragColor.rgb += uTransColor * backAmt * uTransStrength * diffuseColor.rgb;
           #include <dithering_fragment>`,
        )
    }
    mat.customProgramCacheKey = () => `leaf-sss-${strength}`
    return mat
  }

  // Selective Parallax Offset / Steep Relief depth on interlocking courtyard pavers
  const paversMat = new THREE.MeshStandardMaterial({
    map: pavers.map,
    normalMap: pavers.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: pavers.roughnessMap,
    roughness: 0.86,
    metalness: 0.02,
  })
  paversMat.onBeforeCompile = (shader) => {
    shader.uniforms.uPomScale = { value: 0.012 }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uPomScale;`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
           vec2 pOffset = normalize(vViewPosition).xy * uPomScale;
           vec4 sampledDiffuseColor = texture2D( map, vMapUv - pOffset * 0.5 );
           diffuseColor *= sampledDiffuseColor;
         #endif`,
      )
  }
  paversMat.customProgramCacheKey = () => 'pavers-pom'

  const library = {
    sunDirUniform,
    textures: {
      leafMango,
      leafShrub,
      leafCroton,
      palmFrond,
      grilledWindow,
    },
    roadMain: new THREE.MeshStandardMaterial({
      map: asphalt.map,
      normalMap: asphalt.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: asphalt.roughnessMap,
      roughness: 0.94,
      metalness: 0.02,
    }),
    roadCross: new THREE.MeshStandardMaterial({
      map: crossAsphalt.map,
      normalMap: crossAsphalt.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: crossAsphalt.roughnessMap,
      roughness: 0.94,
      metalness: 0.02,
    }),
    grass: new THREE.MeshStandardMaterial({
      map: grass.map,
      normalMap: grass.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: grass.roughnessMap,
      roughness: 0.98,
      metalness: 0.0,
    }),
    soil: new THREE.MeshStandardMaterial({
      color: 0x6f5943,
      roughness: 0.98,
      metalness: 0.0,
    }),
    creamPlaster: new THREE.MeshStandardMaterial({
      map: creamPlaster.map,
      normalMap: creamPlaster.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: creamPlaster.roughnessMap,
      roughness: 0.88,
      metalness: 0.01,
    }),
    gatePlaster: new THREE.MeshStandardMaterial({
      map: paleGatePlaster.map,
      normalMap: paleGatePlaster.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: paleGatePlaster.roughnessMap,
      roughness: 0.9,
      metalness: 0.01,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      map: terracotta.map,
      normalMap: terracotta.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.82,
      metalness: 0.02,
    }),
    shopPlaster: new THREE.MeshStandardMaterial({
      map: warmShopPlaster.map,
      normalMap: warmShopPlaster.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.9,
      metalness: 0.01,
    }),
    pavers: paversMat,
    sidewalk: new THREE.MeshStandardMaterial({
      map: sidewalk.map,
      normalMap: sidewalk.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.9,
      metalness: 0.01,
    }),
    concreteDark: new THREE.MeshStandardMaterial({
      color: 0x6c6b64,
      roughness: 0.92,
      metalness: 0.02,
    }),
    curbStripe: new THREE.MeshStandardMaterial({
      map: curbStripe,
      roughness: 0.88,
      metalness: 0.02,
    }),
    whitePaint: new THREE.MeshStandardMaterial({
      color: 0xe3dfd3,
      roughness: 0.82,
      metalness: 0.01,
    }),
    darkWood: new THREE.MeshStandardMaterial({
      color: 0x4b2f20,
      roughness: 0.78,
      metalness: 0.03,
    }),
    corridorShadow: new THREE.MeshStandardMaterial({
      color: 0x2a2621,
      roughness: 0.95,
      metalness: 0.0,
    }),
    grilledWindow: new THREE.MeshStandardMaterial({
      map: grilledWindow,
      roughness: 0.35,
      metalness: 0.25,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x6d93a8,
      roughness: 0.12,
      metalness: 0.1,
      clearcoat: 0.6,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.78,
    }),
    ironDark: new THREE.MeshStandardMaterial({
      color: 0x24282c,
      roughness: 0.48,
      metalness: 0.72,
    }),
    gateIron: new THREE.MeshStandardMaterial({
      color: 0x6b2f24,
      roughness: 0.52,
      metalness: 0.58,
    }),
    steelGalv: new THREE.MeshStandardMaterial({
      color: 0x6d747b,
      roughness: 0.42,
      metalness: 0.78,
    }),
    shutter: new THREE.MeshStandardMaterial({
      map: shutter.map,
      normalMap: shutter.normalMap,
      roughness: 0.55,
      metalness: 0.55,
    }),
    bark: new THREE.MeshStandardMaterial({
      map: bark.map,
      normalMap: bark.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.96,
      metalness: 0.0,
    }),
    leafMango: applyLeafTranslucency(new THREE.MeshStandardMaterial({
      map: leafMango,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.8,
      metalness: 0.0,
    }), 0x8dbd48, 0.45),
    leafShrub: applyLeafTranslucency(new THREE.MeshStandardMaterial({
      map: leafShrub,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
    }), 0x88b44c, 0.36),
    leafCroton: applyLeafTranslucency(new THREE.MeshStandardMaterial({
      map: leafCroton,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.76,
      metalness: 0.0,
    }), 0xc47d2a, 0.32),
    palmFrond: applyLeafTranslucency(new THREE.MeshStandardMaterial({
      map: palmFrond,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.76,
      metalness: 0.0,
    }), 0x8cb84a, 0.48),
  }

  return library
}

export function setTextureAnisotropy(scene, anisotropy) {
  scene.traverse((obj) => {
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : []
    for (const m of mats) {
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
        if (m[k] && m[k].anisotropy !== anisotropy) {
          m[k].anisotropy = anisotropy
          m[k].needsUpdate = true
        }
      }
    }
  })
}
