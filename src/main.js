import './style.css'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import {
  applySourcedPBRTextures,
  createPBRMaterialLibrary,
  ensureAOTextureUVs,
  loadSourcedPBRTextures,
  setTextureAnisotropy,
} from './world/PBRTextures.js'
import { batchGroupByMaterial } from './world/BatchOptimizer.js'
import {
  buildBSEEntranceGate,
  buildBSEAcademicBlock,
  buildBSECourtyard,
  buildIndianShopRow,
} from './world/BSEArchitecture.js'
import {
  buildInstancedFoliage,
  buildStreetlights,
  buildUtilityPolesAndCables,
  buildRoadInfrastructure,
  buildCampusTrees,
} from './world/VegetationAndProps.js'
import { CharacterAssetManager } from './world/CharacterAssets.js'
import { VehicleAssetManager } from './world/VehicleAssets.js'
import { RoadSplineTraffic } from './ai/TrafficSystem.js'
import { PedestrianSystem } from './ai/PedestrianSystem.js'
import { DayNightSystem } from './systems/DayNightSystem.js'
import { VehicleSuspension, sampleGroundHeight } from './vehicles/VehicleSuspension.js'
import { VehicleController } from './vehicles/VehicleController.js'
import { getVehicleSpec } from './vehicles/VehicleRegistry.js'
import { ParticleSystem } from './systems/ParticleSystem.js'
import { VolumetricExhaust } from './systems/VolumetricExhaust.js'
import { AudioSystem } from './systems/AudioSystem.js'
import { WorldOptimizer } from './world/WorldOptimizer.js'
import { createAtmosphereFXPass } from './systems/AtmosphereFXPass.js'
import { WaterRippleBasin } from './world/WaterRipples.js'

const CREW = [
  {
    name: 'BETU', role: 'THE LEADER', ability: 'Balanced / crew bonus',
    shirt: 0x1b2540, pants: 0x1e242c, health: 100, skin: 0xc28a66,
    build: 1.0, heightScale: 1.06, beard: true, headwear: true, hatColor: 0x171514, glasses: false, replaceShirtMap: false,
  },
  {
    name: 'DEBU', role: 'THE SPEED SPECIALIST', ability: 'Fast acceleration',
    shirt: 0x9e2d24, pants: 0x1f1f21, health: 85, skin: 0xc8926e,
    build: 0.96, heightScale: 1.02, beard: false, headwear: true, hatColor: 0x1c2026, glasses: false, replaceShirtMap: true,
  },
  {
    name: 'GUDDU', role: 'THE HEAVY HITTER', ability: 'Maximum health',
    shirt: 0x264a2e, pants: 0x1a221d, health: 130, skin: 0xa66f4e,
    build: 1.09, heightScale: 1.07, beard: true, headwear: true, hatColor: 0x141210, glasses: false, replaceShirtMap: true,
  },
  {
    name: 'YUVI', role: 'THE INTELLIGENT SPECIALIST', ability: 'Faster interactions',
    shirt: 0x23446e, pants: 0x18212b, health: 95, skin: 0xcc9672,
    build: 0.98, heightScale: 1.04, beard: false, headwear: true, hatColor: 0x181512, glasses: true, replaceShirtMap: true,
  },
]

const app = document.querySelector('#app')
app.innerHTML = `
  <div id="game"></div>
  <div id="menu" class="overlay">
    <div class="interface-shell">
      <div class="interface-status">
        <div class="status-ring"></div>
        <div class="status-bar"><div class="status-bar-fill"></div></div>
      </div>
      <div class="interface-diamonds">
        <i class="diamond solid"></i>
        <i class="diamond solid"></i>
        <i class="diamond outline"></i>
      </div>
      <div class="interface-brand">
        <span>APNA</span>
        <strong>BALASORE</strong>
        <small>THE CREW</small>
      </div>
      <div class="interface-menu">
        <div id="crewSelect" class="crew-select"></div>
        <div class="quality-row" aria-label="Graphics quality">
          <button class="quality-button" data-quality="low">LOW</button>
          <button class="quality-button" data-quality="medium">MEDIUM</button>
          <button class="quality-button" data-quality="high">HIGH</button>
        </div>
        <div class="quality-row ai-quality-row" aria-label="AI quality">
          <button class="quality-button ai-quality-button" data-ai-quality="low">AI LOW</button>
          <button class="quality-button ai-quality-button" data-ai-quality="medium">AI MED</button>
          <button class="quality-button ai-quality-button" data-ai-quality="high">AI HIGH</button>
        </div>
        <button id="newGame" class="menu-action menu-action-primary">NEW GAME</button>
        <button id="continueGame" class="menu-action">CONTINUE</button>
      </div>
      <div class="interface-chart">
        <svg viewBox="0 0 100 60" role="img" aria-label="Telemetry chart">
          <path d="M12 47 L34 34 L53 38 L72 12" fill="none" stroke="#aeb5bc" stroke-width="2"/>
          <circle cx="34" cy="34" r="5" fill="#ff6b45"/>
        </svg>
      </div>
      <div class="interface-slider">
        <div class="slider-ring"></div>
        <div class="slider-track"><div class="slider-fill"></div></div>
      </div>
    </div>
  </div>
  <div id="hud" class="hidden">
    <div class="top-left"><div id="zoneName">BSE CAMPUS</div><div id="districtName">BALASORE, ODISHA</div></div>
    <div class="wanted" id="wanted">☆☆☆☆☆</div>
    <div id="assetStatus" class="asset-status hidden">Loading 3D assets…</div>
    <div class="top-right">
      <div id="money">₹ 2,500</div>
      <canvas id="minimap" width="168" height="168"></canvas>
    </div>
    <div id="timeLabel" class="time-label">10:15 · DAYLIGHT</div>
    <div class="bottom-left"><div id="characterName">BETU</div><div id="characterRole">THE LEADER</div><div class="health"><div id="healthFill"></div></div></div>
    <div class="mission"><b id="missionName">FIRST CREW MEET</b><span id="missionObjective">Walk to the college courtyard</span></div>
    <div id="prompt" class="prompt hidden"></div>
    <div id="speed" class="speed hidden"><strong>0</strong><span>KM/H</span></div>
    <div id="cluster" class="cluster hidden">
      <div class="cluster-top">
        <span id="clusterState" class="cluster-state">OFF</span>
        <span id="clusterGear" class="cluster-gear">N</span>
      </div>
      <div class="rpm-track"><div id="rpmFill" class="rpm-fill"></div></div>
      <div class="cluster-lamps">
        <span id="lampBat" class="lamp">BAT</span>
        <span id="lampOil" class="lamp">OIL</span>
        <span id="lampChk" class="lamp">CHK</span>
        <span id="lampAbs" class="lamp">ABS</span>
        <span id="lampHl" class="lamp">HL</span>
        <span id="lampBrk" class="lamp">BRK</span>
      </div>
      <div class="cluster-hint">[I] IGNITION · [L] LIGHTS · [E] EXIT</div>
    </div>
    <div id="playerDebug" class="player-debug">
      <b>PLAYER DEBUG</b>
      <span id="debugPosition">POS 0, 0, 0</span>
      <span id="debugState">STATE idle</span>
      <span id="debugSpeed">SPEED 0.0 m/s</span>
      <span id="debugInput">INPUT none</span>
      <span id="debugCamera">CAMERA 180°</span>
      <span id="debugFPS">FPS 60</span>
      <span id="debugCalls">DRAW 0</span>
    </div>
    <div class="controls">WASD Move · Shift Sprint · Space Jump/Brake · E Enter/Exit · I Ignition · L Lights · 1–4 Crew · [ ] Time · N Mute</div>
  </div>
`

const crewSelect = document.querySelector('#crewSelect')
CREW.forEach((c, i) => {
  const card = document.createElement('div')
  card.className = i === 0 ? 'crew-card selected' : 'crew-card'
  card.innerHTML = `<div class="crew-avatar" style="--shirt:#${c.shirt.toString(16).padStart(6, '0')}">${c.name[0]}</div><b>${i + 1} ${c.name}</b><small>${c.role}</small>`
  crewSelect.appendChild(card)
  card.addEventListener('click', () => {
    crewSelect.querySelectorAll('.crew-card').forEach((item) => item.classList.remove('selected'))
    card.classList.add('selected')
    if (state.started) switchCharacter(i)
  })
})

document.querySelectorAll('.quality-button:not(.ai-quality-button)').forEach((button) => {
  button.addEventListener('click', () => applyGraphicsPreset(button.dataset.quality))
})

document.querySelectorAll('.ai-quality-button').forEach((button) => {
  button.addEventListener('click', () => {
    const aiQuality = button.dataset.aiQuality
    localStorage.setItem('apna-balasore-ai-quality', aiQuality)
    if (window.__trafficSystem) window.__trafficSystem.setQuality(aiQuality === 'low' ? 4 : aiQuality === 'high' ? 12 : 8)
    if (window.__pedestrianSystem) window.__pedestrianSystem.setQuality(aiQuality === 'low' ? 6 : aiQuality === 'high' ? 14 : 10)
    document.querySelectorAll('.ai-quality-button').forEach((item) => item.classList.toggle('active', item === button))
  })
})

// --- Renderer & Scene ---
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xc8d9e8)
scene.fog = new THREE.FogExp2(0xd8e1e8, 0.0022)

const camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.15, 950)
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
renderer.setSize(innerWidth, innerHeight)
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.0
document.querySelector('#game').appendChild(renderer.domElement)

// Atmospheric gradient sky dome with subtle solar disc glow
const skyGeometry = new THREE.SphereGeometry(820, 32, 16)
const skyMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x2e6eb5) },
    horizonColor: { value: new THREE.Color(0xcde0ef) },
    bottomColor: { value: new THREE.Color(0x7c8470) },
    sunDirection: { value: new THREE.Vector3(0.4, 0.65, 0.35).normalize() },
  },
  vertexShader: `
    varying vec3 vWorldDir;
    void main() {
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldDir = normalize(worldPosition.xyz);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec3 vWorldDir;
    uniform vec3 topColor;
    uniform vec3 horizonColor;
    uniform vec3 bottomColor;
    uniform vec3 sunDirection;
    void main() {
      vec3 dir = normalize(vWorldDir);
      float h = dir.y;
      vec3 color = mix(horizonColor, topColor, smoothstep(0.0, 0.65, max(h, 0.0)));
      color = mix(bottomColor, color, smoothstep(-0.18, 0.04, h));
      float sunAmt = max(dot(dir, normalize(sunDirection)), 0.0);
      color += vec3(1.0, 0.92, 0.76) * pow(sunAmt, 36.0) * 0.24;
      color += vec3(1.0, 0.96, 0.88) * smoothstep(0.9991, 0.9997, sunAmt) * 0.9;
      gl_FragColor = vec4(color, 1.0);
    }
  `,
})
const skyMesh = new THREE.Mesh(skyGeometry, skyMaterial)
scene.add(skyMesh)

// Build realistic outdoor sky-and-ground PMREM environment map for PBR reflections (cars, glass, chrome)
const envPmrem = new THREE.PMREMGenerator(renderer)
envPmrem.compileEquirectangularShader()
let currentEnvRT = null
function buildOutdoorEnvironmentMap() {
  const envScene = new THREE.Scene()
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), skyMaterial.clone())
  envScene.add(envSky)
  const groundBounce = new THREE.Mesh(
    new THREE.CircleGeometry(48, 24),
    new THREE.MeshBasicMaterial({ color: 0x6e735c }),
  )
  groundBounce.rotation.x = -Math.PI / 2
  groundBounce.position.y = -2
  envScene.add(groundBounce)
  const nextRT = envPmrem.fromScene(envScene, 0.04)
  if (currentEnvRT) currentEnvRT.dispose()
  currentEnvRT = nextRT
  scene.environment = nextRT.texture
}
buildOutdoorEnvironmentMap()

// Balanced coastal Odisha lighting
const hemi = new THREE.HemisphereLight(0xcce2f5, 0x7a7659, 1.05)
scene.add(hemi)

const sun = new THREE.DirectionalLight(0xfff1d6, 2.55)
sun.position.set(70, 120, 85)
sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024)
sun.shadow.camera.left = -95
sun.shadow.camera.right = 95
sun.shadow.camera.top = 95
sun.shadow.camera.bottom = -95
sun.shadow.camera.near = 10
sun.shadow.camera.far = 310
sun.shadow.bias = -0.0005
sun.shadow.normalBias = 0.04
scene.add(sun)
scene.add(sun.target)

// Selective subtle bloom + combined God Rays / Road Heat Haze / Speed Radial Blur pass (off on LOW)
const effectComposer = new EffectComposer(renderer)
const renderPass = new RenderPass(scene, camera)
effectComposer.addPass(renderPass)
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.07, 0.28, 1.18)
effectComposer.addPass(bloomPass)
const atmosphereFXPass = createAtmosphereFXPass()
effectComposer.addPass(atmosphereFXPass)
effectComposer.addPass(new OutputPass())

// Throttled CubeCamera dynamic reflection probe for clearcoat hero car on HIGH preset
const cubeRT = new THREE.WebGLCubeRenderTarget(128, {
  generateMipmaps: true,
  minFilter: THREE.LinearMipmapLinearFilter,
  type: THREE.HalfFloatType,
})
const heroCubeCamera = new THREE.CubeCamera(1.2, 420, cubeRT)
let lastCubeUpdate = 0
const lastCubePos = new THREE.Vector3(999, 0, 999)
const sunProjVec = new THREE.Vector3()

let graphicsProfile = 'medium'
let instancedShrubs = null

function applyGraphicsPreset(preset) {
  const profiles = {
    low: { pixelRatio: 1.0, shadowSize: 512, shadows: false, fog: 0.0022, bloom: 0, anisotropy: 1, density: 40, traffic: 4, peds: 6 },
    medium: { pixelRatio: 1.25, shadowSize: 1024, shadows: true, fog: 0.00125, bloom: 0.06, anisotropy: 4, density: 95, traffic: 8, peds: 10 },
    high: { pixelRatio: 1.5, shadowSize: 2048, shadows: true, fog: 0.00095, bloom: 0.1, anisotropy: 8, density: 145, traffic: 12, peds: 14 },
  }
  const p = profiles[preset] || profiles.medium
  graphicsProfile = preset
  renderer.setPixelRatio(Math.min(devicePixelRatio, p.pixelRatio))
  renderer.shadowMap.enabled = p.shadows
  sun.castShadow = p.shadows
  sun.shadow.mapSize.set(p.shadowSize, p.shadowSize)
  sun.shadow.map?.dispose()
  sun.shadow.map = null
  scene.fog.density = p.fog
  bloomPass.enabled = p.bloom > 0
  bloomPass.strength = p.bloom
  atmosphereFXPass.enabled = preset !== 'low'
  atmosphereFXPass.uniforms.uGodRayStrength.value = preset === 'high' ? 0.16 : 0.09
  atmosphereFXPass.uniforms.uHeatHazeStrength.value = preset === 'high' ? 0.0014 : 0.0008
  setTextureAnisotropy(scene, p.anisotropy)
  if (instancedShrubs) {
    instancedShrubs.count = Math.min(p.density, instancedShrubs.instanceMatrix.count)
    instancedShrubs.instanceMatrix.needsUpdate = true
  }
  if (window.__trafficSystem) window.__trafficSystem.setQuality(p.traffic)
  if (window.__pedestrianSystem) window.__pedestrianSystem.setQuality(p.peds)
  if (window.__particleSystem) window.__particleSystem.setQuality(preset)
  if (window.__volumetricExhaust) window.__volumetricExhaust.setQuality(preset)
  if (window.__worldOptimizer) window.__worldOptimizer.setQuality(preset)
  localStorage.setItem('apna-balasore-quality', preset)
  document.querySelectorAll('.quality-button:not(.ai-quality-button)').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.quality === preset)
  })
}

// --- PBR Material Library & World Construction ---
const mats = createPBRMaterialLibrary()
const colliders = []

loadSourcedPBRTextures(renderer).then((sourceSets) => {
  applySourcedPBRTextures(mats.roadMain, sourceSets.asphalt, [1.5, 44], 0xd8d6d0, 0.48, 0.42)
  applySourcedPBRTextures(mats.roadCross, sourceSets.asphalt, [44, 1.2], 0xd8d6d0, 0.48, 0.42)
  applySourcedPBRTextures(mats.creamPlaster, sourceSets.concrete, [18, 7], 0xf0e3c9, 0.28, 0.38)
  applySourcedPBRTextures(mats.shopPlaster, sourceSets.concrete, [5, 3], 0xe7d3b0, 0.28, 0.38)
  applySourcedPBRTextures(mats.sidewalk, sourceSets.concrete, [3, 300], 0xe0ddd5, 0.32, 0.5)
  ensureAOTextureUVs(scene)
  const quality = localStorage.getItem('apna-balasore-quality') || 'medium'
  setTextureAnisotropy(scene, quality === 'low' ? 1 : quality === 'high' ? 8 : 4)
}).catch((error) => {
  console.error('Failed to load local Poly Haven PBR maps; procedural materials remain active.', error)
})

// Ground plane (natural olive-green coastal Odisha grass + soil mottling)
const ground = new THREE.Mesh(new THREE.BoxGeometry(580, 1, 740), mats.grass)
ground.position.set(0, -0.5, -80)
ground.receiveShadow = true
scene.add(ground)

// Main road & crossroad
const mainRoad = new THREE.Mesh(new THREE.BoxGeometry(18, 0.12, 520), mats.roadMain)
mainRoad.position.set(0, 0.02, -45)
mainRoad.receiveShadow = true
scene.add(mainRoad)

const crossRoad = new THREE.Mesh(new THREE.BoxGeometry(540, 0.1, 14), mats.roadCross)
crossRoad.position.set(0, 0.015, -145)
crossRoad.receiveShadow = true
scene.add(crossRoad)

// Sidewalks, curbs, speed breakers, crosswalk, lane markings
batchGroupByMaterial(buildRoadInfrastructure(scene, mats))

// Iconic triple-arch BSE Main Entrance Gate (ESTD-1998, key-002.jpg) + guard cabin + perimeter walls
batchGroupByMaterial(buildBSEEntranceGate(scene, mats, colliders))

// Multi-storey BSE Academic Blocks with recessed verandas, chhajja hoods, top arches & Syntex tanks (key-007.jpg)
batchGroupByMaterial(buildBSEAcademicBlock(scene, mats, colliders, { x: -46, z: -70, w: 36, d: 16, floors: 4, name: 'ACADEMIC BLOCK', faceRotY: 0 }))
batchGroupByMaterial(buildBSEAcademicBlock(scene, mats, colliders, { x: 46, z: -70, w: 36, d: 16, floors: 4, name: 'COMPUTER LAB', faceRotY: 0 }))
batchGroupByMaterial(buildBSEAcademicBlock(scene, mats, colliders, { x: -46, z: -206, w: 36, d: 16, floors: 3, name: 'WORKSHOP BLOCK', faceRotY: 0 }))
batchGroupByMaterial(buildBSEAcademicBlock(scene, mats, colliders, { x: 46, z: -206, w: 36, d: 16, floors: 3, name: 'CANTEEN & HALL', faceRotY: 0 }))

// Central interlocking-paver courtyard, croton beds, benches & shaded motorcycle stand (key-040.jpg)
batchGroupByMaterial(buildBSECourtyard(scene, mats))
// Interactive 2D wave-equation water ripple reflection basin beside the central courtyard entrance
const waterBasin = new WaterRippleBasin(scene, 0, -133, 3.2, mats)

// Ranipatna commercial roadside shops outside & beyond campus
batchGroupByMaterial(buildIndianShopRow(scene, mats, colliders, {
  x: -36, z: -26, faceRotY: Math.PI / 2,
  shops: [
    { title: 'SHREE CHAI', sub: 'TEA · SAMOSA · SNACKS', bg: '#7a2f22', fg: '#ffe38d' },
    { title: 'BSE XEROX', sub: 'PRINT · NOTES · BINDING', bg: '#1e4268', fg: '#ffffff' },
    { title: 'OM MEDICAL', sub: 'CHEMIST & DRUGGIST', bg: '#1e5c3e', fg: '#e9ffef' },
  ],
}))
batchGroupByMaterial(buildIndianShopRow(scene, mats, colliders, {
  x: 36, z: -26, faceRotY: -Math.PI / 2,
  shops: [
    { title: 'BALASORE BOOKS', sub: 'ENGINEERING · STATIONERY', bg: '#2c3d59', fg: '#ffd973' },
    { title: 'MAA TARA CAFE', sub: 'ODIA MEALS · TIFFIN', bg: '#8c3b1e', fg: '#fff1cc' },
    { title: 'CITY MOBILES', sub: 'RECHARGE · REPAIR', bg: '#3b2e5e', fg: '#e4d4ff' },
  ],
}))
batchGroupByMaterial(buildIndianShopRow(scene, mats, colliders, {
  x: -44, z: -262, faceRotY: 0,
  shops: [
    { title: 'RANIPATNA MART', sub: 'GROCERIES & DAILY NEEDS', bg: '#214d3d', fg: '#fff2ba' },
    { title: 'ODISHA CYCLES', sub: 'SALES & SERVICE', bg: '#6e2a24', fg: '#ffd58f' },
    { title: 'SUBHAM BAKERY', sub: 'CAKES · PASTRIES', bg: '#5a3622', fg: '#ffecd0' },
  ],
}))
batchGroupByMaterial(buildIndianShopRow(scene, mats, colliders, {
  x: 44, z: -262, faceRotY: 0,
  shops: [
    { title: 'KRISHNA ELECTRONICS', sub: 'FANS · LIGHTS · WIRES', bg: '#1d3a5c', fg: '#ffdc7d' },
    { title: 'APNA HARDWARE', sub: 'PAINTS & TOOLS', bg: '#4f3d28', fg: '#ffffff' },
    { title: 'ROYAL SALON', sub: 'HAIR & GROOMING', bg: '#2b2e36', fg: '#e6c16d' },
  ],
}))

// Branching mango/neem trees, coconut palms, crossed foliage shrubs, streetlights & utility poles/cables
batchGroupByMaterial(buildCampusTrees(scene, mats))
instancedShrubs = buildInstancedFoliage(scene, mats, 145)
const { group: streetlightGroup, lensMat: streetlightLensMat } = buildStreetlights(scene, mats)
batchGroupByMaterial(streetlightGroup)
batchGroupByMaterial(buildUtilityPolesAndCables(scene, mats))

// --- Traffic, Pedestrians, Day/Night, Suspension, Particles, Audio, Optimizer ---
const trafficSystem = new RoadSplineTraffic(scene, { maxVehicles: 8 })
const pedestrianSystem = new PedestrianSystem(scene, { count: 10 })
pedestrianSystem.setColliders(colliders)
const particleSystem = new ParticleSystem(scene, 320)
const volumetricExhaust = new VolumetricExhaust(scene, 240)
const audioSystem = new AudioSystem()
const worldOptimizer = new WorldOptimizer(camera)
window.__trafficSystem = trafficSystem
window.__pedestrianSystem = pedestrianSystem
window.__particleSystem = particleSystem
window.__volumetricExhaust = volumetricExhaust
window.__worldOptimizer = worldOptimizer

const vehicleSuspension = new VehicleSuspension()
const vehicleController = new VehicleController(vehicleSuspension)
const dayNightSystem = new DayNightSystem(scene, renderer, sun, hemi, skyMaterial, streetlightLensMat)

applyGraphicsPreset(localStorage.getItem('apna-balasore-quality') || 'medium')
const savedAi = localStorage.getItem('apna-balasore-ai-quality') || 'medium'
trafficSystem.setQuality(savedAi === 'low' ? 4 : savedAi === 'high' ? 12 : 8)
pedestrianSystem.setQuality(savedAi === 'low' ? 6 : savedAi === 'high' ? 14 : 10)
document.querySelectorAll('.ai-quality-button').forEach((btn) => {
  btn.classList.toggle('active', btn.dataset.aiQuality === savedAi)
})

// --- Mission Beacon (sleek subtle ground ring instead of giant thick torus!) ---
const missionTarget = new THREE.Group()
const ringOuter = new THREE.Mesh(
  new THREE.RingGeometry(1.4, 1.75, 40),
  new THREE.MeshBasicMaterial({ color: 0xffc400, side: THREE.DoubleSide, transparent: true, opacity: 0.82 }),
)
ringOuter.rotation.x = -Math.PI / 2
ringOuter.position.y = 0.14
missionTarget.add(ringOuter)
const ringBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(1.45, 1.45, 2.2, 28, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffc400, side: THREE.DoubleSide, transparent: true, opacity: 0.14, depthWrite: false }),
)
ringBeam.position.y = 1.24
missionTarget.add(ringBeam)
missionTarget.position.set(0, 0, -48)
scene.add(missionTarget)

// --- Player & Vehicle Asset Containers (populated asynchronously with GLB assets) ---
const characterManager = new CharacterAssetManager()
const vehicleManager = new VehicleAssetManager()

let characterIndex = 0
let player = new THREE.Group()
player.position.set(0, 0, -10)
player.rotation.y = Math.PI // Face -Z directly toward vehicle and BSE Gate
scene.add(player)

// --- Drivable Production GLB Vehicle Fleet (zero primitive box placeholders!) ---
const drivableVehicles = []
const SPAWN_FLEET = [
  { id: 'ferrari_coupe', x: 4.1, z: -22, rotY: 0 },
  { id: 'suv_g63_white', x: -5.2, z: -26, rotY: 0 },
  { id: 'sedan_m2', x: 5.2, z: -36, rotY: 0 },
  { id: 'suv_g63_black', x: -5.2, z: -40, rotY: 0 },
]

function registerDrivable(id, mesh, x, z, rotY = 0) {
  const spec = getVehicleSpec(id)
  mesh.position.set(x, 0.08, z)
  mesh.rotation.y = rotY
  scene.add(mesh)
  const entity = { id, spec, mesh, isParked: true }
  drivableVehicles.push(entity)
  return entity
}

// Empty anchor groups swapped immediately when production GLBs finish decoding
const ferrariEntity = registerDrivable('ferrari_coupe', new THREE.Group(), 4.1, -22, 0)
let vehicle = ferrariEntity.mesh
let activeVehicleEntity = null

// Subtle volumetric headlight cones (attached dynamically to whichever vehicle is driven)
const headlightCones = new THREE.Group()
const coneMat = new THREE.MeshBasicMaterial({
  color: 0xffeec4,
  transparent: true,
  opacity: 0.0,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
})
for (const side of [-0.68, 0.68]) {
  const coneGeo = new THREE.ConeGeometry(1.45, 9.5, 16, 1, true)
  coneGeo.rotateX(Math.PI / 2)
  coneGeo.translate(0, 0, -4.75)
  const cone = new THREE.Mesh(coneGeo, coneMat)
  cone.position.set(side, 0.62, -2.05)
  headlightCones.add(cone)
}

function attachHeroCarFX(car, isBike = false) {
  headlightCones.children.forEach((c, idx) => {
    c.visible = isBike ? idx === 0 : true
    c.position.x = isBike ? 0 : idx === 0 ? -0.68 : 0.68
    c.position.y = isBike ? 0.78 : 0.62
  })
  car.add(headlightCones)
}

const assetStatusEl = document.querySelector('#assetStatus')
async function loadGameAssets() {
  assetStatusEl.classList.remove('hidden')
  const [charsOk, carOk] = await Promise.all([
    characterManager.load(),
    vehicleManager.load(),
  ])

  if (charsOk) {
    rebuildPlayerMesh(characterIndex)
    pedestrianSystem.setCharacterManager(characterManager)
    pedestrianSystem.spawn()
    const q = localStorage.getItem('apna-balasore-ai-quality') || 'medium'
    pedestrianSystem.setQuality(q === 'low' ? 6 : q === 'high' ? 14 : 10)
  } else {
    console.warn('Character GLB unavailable; keeping empty placeholder.')
  }

  if (carOk) {
    // 1. Hero Ferrari 458 GLB
    const heroCar = vehicleManager.createHeroCoupe()
    if (heroCar) {
      const oldPos = ferrariEntity.mesh.position.clone()
      const oldRot = ferrariEntity.mesh.rotation.clone()
      scene.remove(ferrariEntity.mesh)
      ferrariEntity.mesh = heroCar
      vehicle = heroCar
      vehicle.position.copy(oldPos)
      vehicle.rotation.copy(oldRot)
      attachHeroCarFX(vehicle, false)
      scene.add(vehicle)
    }

    // 2. Remaining real production GLB SUVs & Coupe (zero BoxGeometry cars!)
    for (const entry of SPAWN_FLEET) {
      if (entry.id === 'ferrari_coupe') continue
      const spec = getVehicleSpec(entry.id)
      const glbMesh = vehicleManager.createGLBVehicle(entry.id, spec.paintColor ?? null)
      if (glbMesh) registerDrivable(entry.id, glbMesh, entry.x, entry.z, entry.rotY)
    }

    // 3. Upgrade city traffic to real authored GLB cars (left-side Indian driving!)
    trafficSystem.attachVehicleManager(vehicleManager)
    const tPreset = localStorage.getItem('apna-balasore-ai-quality') || 'medium'
    trafficSystem.setQuality(tPreset === 'low' ? 3 : tPreset === 'high' ? 6 : 4)
  }
  assetStatusEl.classList.add('hidden')
}

attachHeroCarFX(vehicle, false)
loadGameAssets()

function rebuildPlayerMesh(index) {
  const pos = player.position.clone()
  const rotY = player.rotation.y
  const vis = player.visible
  scene.remove(player)
  characterManager.disposeObject(player)
  const rig = characterManager.createHumanInstance(CREW[index])
  if (rig) {
    player = rig
    player.position.copy(pos)
    player.rotation.y = rotY
    player.visible = vis
    scene.add(player)
  }
}

// --- Gameplay State & Controls ---
const state = {
  started: false,
  inVehicle: false,
  yaw: Math.PI,
  cameraYaw: Math.PI, // Look down -Z straight toward hero car, buildings & BSE Entrance Gate!
  cameraPitch: 0.14,
  verticalVelocity: 0,
  grounded: true,
  jumpRequested: false,
  speed: 0,
  vehicleSteer: 0,
  carVx: 0,
  carVz: 0,
  carAngularVel: 0,
  rpmNorm: 0,
  gear: 1,
  engineState: 'OFF', // OFF -> IGN_ON -> STARTING -> RUNNING -> STOPPING -> OFF
  engineTimer: 0,
  headlightsOn: false,
  lastStartHintTime: 0,
  money: 2500,
  health: 100,
  missionStage: 0,
  unlocked: ['BSE Campus'],
  wanted: 0,
  moveVelocity: new THREE.Vector2(),
  movementState: 'idle',
}

const keys = {}
addEventListener('keydown', (e) => {
  keys[e.code] = true
  if (/^Digit[1-4]$/.test(e.code)) switchCharacter(Number(e.code.slice(-1)) - 1)
  if (e.code === 'KeyE') {
    if (state.inVehicle) exitVehicle()
    else enterVehicle()
  }
  if (e.code === 'KeyI' && !e.repeat && state.inVehicle) toggleIgnition()
  if (e.code === 'KeyL' && !e.repeat && state.inVehicle) {
    state.headlightsOn = !state.headlightsOn
    notify(`Headlights ${state.headlightsOn ? 'ON' : 'OFF'}`)
  }
  if (e.code === 'KeyF') exitVehicle()
  if (e.code === 'KeyM') toggleMap()
  if (e.code === 'KeyH') document.querySelector('#playerDebug').classList.toggle('hidden')
  if (e.code === 'KeyN') {
    const muted = audioSystem.toggleMute()
    notify(muted ? 'Audio muted' : 'Audio enabled')
  }
  if (e.code === 'BracketLeft') {
    dayNightSystem.setTime(dayNightSystem.time - 0.75)
    buildOutdoorEnvironmentMap()
    notify(`Time ${dayNightSystem.getLabel()}`)
  }
  if (e.code === 'BracketRight') {
    dayNightSystem.setTime(dayNightSystem.time + 0.75)
    buildOutdoorEnvironmentMap()
    notify(`Time ${dayNightSystem.getLabel()}`)
  }
  if (e.code === 'KeyP') {
    dayNightSystem.setPaused(!dayNightSystem.paused)
    notify(dayNightSystem.paused ? 'In-game time paused' : 'In-game time resumed')
  }
  if (e.code === 'KeyT') {
    const speeds = [0.018, 0.25, 1.2]
    const current = speeds.indexOf(dayNightSystem.speed)
    dayNightSystem.setSpeed(speeds[(current + 1) % speeds.length])
    notify(`Time speed ×${dayNightSystem.speed}`)
  }
  if (e.code === 'Space' && !e.repeat && !state.inVehicle) state.jumpRequested = true
  audioSystem.unlock()
})
addEventListener('keyup', (e) => { keys[e.code] = false })

let draggingCamera = false
let previousPointerX = 0
let previousPointerY = 0
renderer.domElement.addEventListener('pointerdown', (event) => {
  draggingCamera = true
  previousPointerX = event.clientX
  previousPointerY = event.clientY
  try {
    renderer.domElement.setPointerCapture(event.pointerId)
  } catch { /* ignore capture issues */ }
  // Safe pointer lock attempt (embedded/preview iframes reject with WrongDocumentError)
  if (state.started && document.pointerLockElement !== renderer.domElement && renderer.domElement.requestPointerLock) {
    try {
      const p = renderer.domElement.requestPointerLock()
      if (p && typeof p.catch === 'function') p.catch(() => {})
    } catch { /* ignore */ }
  }
})
renderer.domElement.addEventListener('pointermove', (event) => {
  if (document.pointerLockElement === renderer.domElement) {
    state.cameraYaw -= event.movementX * 0.0028
    state.cameraPitch = THREE.MathUtils.clamp(state.cameraPitch + event.movementY * 0.0018, -0.1, 0.55)
    return
  }
  if (!draggingCamera) return
  const dx = event.clientX - previousPointerX
  const dy = event.clientY - previousPointerY
  previousPointerX = event.clientX
  previousPointerY = event.clientY
  state.cameraYaw -= dx * 0.0042
  state.cameraPitch = THREE.MathUtils.clamp(state.cameraPitch + dy * 0.0024, -0.1, 0.55)
})
renderer.domElement.addEventListener('pointerup', (event) => {
  draggingCamera = false
  try {
    if (renderer.domElement.hasPointerCapture(event.pointerId)) {
      renderer.domElement.releasePointerCapture(event.pointerId)
    }
  } catch { /* ignore */ }
})

function switchCharacter(index) {
  if (index < 0 || index >= CREW.length || state.inVehicle) return
  characterIndex = index
  if (characterManager.ready) rebuildPlayerMesh(index)
  state.health = CREW[index].health
  document.querySelector('#characterName').textContent = CREW[index].name
  document.querySelector('#characterRole').textContent = CREW[index].role
  document.querySelector('#healthFill').style.width = `${Math.min(100, state.health)}%`
  crewSelect.querySelectorAll('.crew-card').forEach((item, idx) => item.classList.toggle('selected', idx === index))
  notify(`${CREW[index].name} · ${CREW[index].ability}`)
}

function getNearestVehicle(pos) {
  let best = null
  let bestDist = Infinity
  for (let i = 0; i < drivableVehicles.length; i++) {
    const entity = drivableVehicles[i]
    const d = pos.distanceTo(entity.mesh.position)
    if (d < entity.spec.interactDist && d < bestDist) {
      bestDist = d
      best = entity
    }
  }
  // Allow entering nearby city traffic GLB cars too!
  for (let i = 0; i < trafficSystem.vehicles.length; i++) {
    const entity = trafficSystem.vehicles[i]
    if (!entity.activeSlot || !entity.mesh.visible) continue
    const d = pos.distanceTo(entity.mesh.position)
    if (d < (entity.spec?.interactDist || 5.8) && d < bestDist) {
      bestDist = d
      best = entity
    }
  }
  return best
}

function toggleIgnition() {
  audioSystem.unlock()
  if (state.engineState === 'OFF') {
    state.engineState = 'IGN_ON'
    state.engineTimer = 0
    audioSystem.playIgnitionChime()
    notify('IGNITION ON · Press I again to start engine')
  } else if (state.engineState === 'IGN_ON') {
    state.engineState = 'STARTING'
    state.engineTimer = 1.15
    audioSystem.playStarterCrank()
    notify('Starting engine…')
  } else if (state.engineState === 'RUNNING') {
    state.engineState = 'STOPPING'
    state.engineTimer = 0.55
    audioSystem.playEngineShutdown()
    notify('Stopping engine…')
  }
}

function updateInstrumentCluster(isBike, braking) {
  const clusterEl = document.querySelector('#cluster')
  if (!clusterEl) return
  clusterEl.classList.toggle('hidden', !state.inVehicle)
  if (!state.inVehicle) return

  const stateEl = document.querySelector('#clusterState')
  const gearEl = document.querySelector('#clusterGear')
  const rpmEl = document.querySelector('#rpmFill')

  const labels = { OFF: 'OFF', IGN_ON: 'IGN ON', STARTING: 'STARTING', RUNNING: 'RUNNING', STOPPING: 'STOPPING' }
  stateEl.textContent = labels[state.engineState] || 'OFF'
  stateEl.className = 'cluster-state ' + state.engineState.toLowerCase().replace('_', '-')

  const gearLabel = state.engineState !== 'RUNNING'
    ? 'N'
    : state.gear === 0
      ? 'R'
      : Math.abs(state.speed) < 0.25
        ? 'N'
        : isBike ? `G${state.gear}` : `${state.gear}`
  gearEl.textContent = gearLabel
  rpmEl.style.width = `${Math.round(THREE.MathUtils.clamp(state.rpmNorm, 0, 1) * 100)}%`

  const selfTest = state.engineState === 'IGN_ON' || state.engineState === 'STARTING'
  const hlActive = state.headlightsOn || dayNightSystem.getPhase() === 'NIGHT'
  document.querySelector('#lampBat').className = 'lamp' + (selfTest ? ' on-red' : '')
  document.querySelector('#lampOil').className = 'lamp' + (selfTest ? ' on-red' : '')
  document.querySelector('#lampChk').className = 'lamp' + (selfTest ? ' on-amber' : '')
  document.querySelector('#lampAbs').className = 'lamp' + (selfTest ? ' on-amber' : '')
  document.querySelector('#lampHl').className = 'lamp' + (hlActive ? ' on-blue' : '')
  document.querySelector('#lampBrk').className = 'lamp' + (braking ? ' on-red' : '')
}

function enterVehicle() {
  if (state.inVehicle) return
  const nearest = getNearestVehicle(player.position)
  if (!nearest) return
  if (nearest.isTraffic) {
    trafficSystem.detachForPlayer(nearest)
    drivableVehicles.push(nearest)
  }
  activeVehicleEntity = nearest
  activeVehicleEntity.isParked = false
  vehicle = nearest.mesh
  state.inVehicle = true
  state.engineState = 'OFF'
  state.engineTimer = 0
  state.rpmNorm = 0
  vehicleController.reset()
  attachHeroCarFX(vehicle, nearest.spec.type === 'bike')
  // Keep crew character visible on bikes (seated rider), hidden inside closed cars
  player.visible = nearest.spec.type === 'bike'
  document.querySelector('#speed').classList.remove('hidden')
  document.querySelector('#cluster').classList.remove('hidden')
  notify(`${nearest.spec.name} · Press I for ignition`)
}

function exitVehicle() {
  if (!state.inVehicle || !activeVehicleEntity) return
  const ent = activeVehicleEntity
  ent.isParked = true
  // Turn interior dash/screen lights off & cut engine cleanly on exit
  if (ent.mesh.userData.dashMat) ent.mesh.userData.dashMat.emissiveIntensity = 0
  if (ent.mesh.userData.screenMat) ent.mesh.userData.screenMat.emissiveIntensity = 0
  if (state.engineState === 'RUNNING' || state.engineState === 'STARTING') {
    audioSystem.playEngineShutdown()
  }
  state.engineState = 'OFF'
  state.engineTimer = 0
  state.rpmNorm = 0
  audioSystem.updateVehicleAudio(false, 0, 0, 0)

  const vPos = ent.mesh.position.clone()
  const vRotY = ent.mesh.rotation.y
  if (ent.spec.type === 'bike') {
    ent.mesh.rotation.z = 0
    ent.mesh.rotation.x = 0
  }
  vehicleController.reset()
  state.carVx = 0
  state.carVz = 0
  state.carAngularVel = 0
  state.speed = 0
  state.inVehicle = false
  activeVehicleEntity = null

  player.visible = true
  player.rotation.set(0, vRotY + Math.PI, 0)
  const sideOffset = new THREE.Vector3(ent.spec.exitOffset, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), vRotY)
  player.position.copy(vPos).add(sideOffset)
  player.position.y = Math.max(0, sampleGroundHeight(player.position.x, player.position.z) - 0.08)
  document.querySelector('#speed').classList.add('hidden')
  document.querySelector('#cluster').classList.add('hidden')
}

function isBlocked(x, z) {
  if (x < -245 || x > 245 || z > 220 || z < -420) return true
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i]
    if (x > c.min.x && x < c.max.x && z > c.min.z && z < c.max.z) return true
  }
  return false
}

function notify(text) {
  let n = document.querySelector('.notification')
  if (!n) {
    n = document.createElement('div')
    n.className = 'notification'
    document.querySelector('#hud').appendChild(n)
  }
  n.textContent = text
  n.classList.add('show')
  clearTimeout(notify.timer)
  notify.timer = setTimeout(() => n.classList.remove('show'), 2600)
}

function updateMission(dt) {
  if (!missionTarget.visible) return
  ringOuter.rotation.z += dt * 0.9
  if (state.missionStage === 0) {
    const dx = player.position.x - missionTarget.position.x
    const dz = player.position.z - missionTarget.position.z
    if (Math.hypot(dx, dz) < 5.5) {
      state.missionStage = 1
      state.money += 500
      missionTarget.position.set(vehicle.position.x, 0, vehicle.position.z)
      document.querySelector('#missionName').textContent = 'THE FIRST DRIVE'
      document.querySelector('#missionObjective').textContent = 'Press E to enter the blue coupe'
      document.querySelector('#money').textContent = `₹ ${state.money.toLocaleString('en-IN')}`
      notify('MISSION PASSED · +₹500 · RANIPATNA UNLOCKED')
      state.unlocked.push('Ranipatna')
    }
  } else if (state.missionStage === 1) {
    missionTarget.position.set(vehicle.position.x, 0, vehicle.position.z)
    if (state.inVehicle) {
      state.missionStage = 2
      missionTarget.visible = false
      document.querySelector('#missionName').textContent = 'CREW FREE ROAM'
      document.querySelector('#missionObjective').textContent = 'Explore BSE Campus & Ranipatna'
      notify('Ranipatna locality unlocked')
      document.querySelector('#zoneName').textContent = 'RANIPATNA'
    }
  }
}

function updatePlayer(dt) {
  if (state.inVehicle && activeVehicleEntity) {
    const ent = activeVehicleEntity
    const isBike = ent.spec.type === 'bike'
    const rawThrottle = Number(Boolean(keys.KeyW))
    const rawBrakeRev = Number(Boolean(keys.KeyS))
    const handbrake = Boolean(keys.Space)
    const steerInput = Number(Boolean(keys.KeyD)) - Number(Boolean(keys.KeyA))

    // --- 5-State Engine Ignition Machine (OFF -> IGN_ON -> STARTING -> RUNNING -> STOPPING -> OFF) ---
    if (state.engineState === 'STARTING') {
      state.engineTimer -= dt
      state.rpmNorm = THREE.MathUtils.lerp(state.rpmNorm, 0.32 + Math.sin(performance.now() * 0.045) * 0.08, 1 - Math.exp(-12 * dt))
      if (state.engineTimer <= 0) {
        state.engineState = 'RUNNING'
        state.rpmNorm = 0.16
        notify(`${ent.spec.name} · Engine RUNNING`)
      }
    } else if (state.engineState === 'STOPPING') {
      state.engineTimer -= dt
      state.rpmNorm = THREE.MathUtils.lerp(state.rpmNorm, 0, 1 - Math.exp(-9 * dt))
      if (state.engineTimer <= 0) {
        state.engineState = 'OFF'
        state.rpmNorm = 0
        notify('Engine OFF')
      }
    } else if (state.engineState === 'OFF' || state.engineState === 'IGN_ON') {
      state.rpmNorm = THREE.MathUtils.lerp(state.rpmNorm, 0, 1 - Math.exp(-8 * dt))
      if (rawThrottle && performance.now() - state.lastStartHintTime > 2600) {
        state.lastStartHintTime = performance.now()
        notify(state.engineState === 'OFF' ? 'Press I for Ignition ON' : 'Press I again to start engine')
      }
    }

    const engineRunning = state.engineState === 'RUNNING'
    const throttleInput = engineRunning ? rawThrottle : 0
    const reverseBrakeInput = engineRunning ? rawBrakeRev : (rawBrakeRev ? 1 : 0)

    // Gather all other vehicles (traffic + other parked cars & bikes) for SAT OBB collisions
    const otherVehicles = []
    for (let i = 0; i < trafficSystem.vehicles.length; i++) otherVehicles.push(trafficSystem.vehicles[i])
    for (let i = 0; i < drivableVehicles.length; i++) {
      if (drivableVehicles[i] !== ent) otherVehicles.push(drivableVehicles[i])
    }

    const hits = vehicleController.update(
      ent,
      {
        throttle: throttleInput,
        brakeReverse: engineRunning ? reverseBrakeInput : 0,
        steerInput,
        handbrake: handbrake || (!engineRunning && rawBrakeRev),
        isSpeedCrew: characterIndex === 1,
      },
      dt,
      otherVehicles,
      colliders,
      isBike ? player : null,
    )

    state.speed = vehicleController.speed
    state.carVx = vehicleController.vx
    state.carVz = vehicleController.vz
    state.gear = vehicleController.gear
    if (engineRunning) {
      state.rpmNorm = vehicleController.rpmNorm
    }
    state.vehicleSteer = vehicleController.steer

    // Subtle physical engine vibration on cranking & running idle
    if (state.engineState === 'STARTING') {
      ent.mesh.position.y += Math.sin(performance.now() * 0.08) * 0.016
      ent.mesh.rotation.z += Math.cos(performance.now() * 0.07) * 0.008
    } else if (engineRunning) {
      const vib = 0.003 + state.rpmNorm * 0.004
      ent.mesh.position.y += Math.sin(performance.now() * 0.05) * vib
    }

    // Interior dashboard & infotainment screen glow linked to ignition state
    const dashActive = state.engineState !== 'OFF'
    if (ent.mesh.userData.dashMat) {
      ent.mesh.userData.dashMat.emissiveIntensity = dashActive ? (state.engineState === 'STARTING' ? 2.2 : 1.4) : 0.0
    }
    if (ent.mesh.userData.screenMat) {
      ent.mesh.userData.screenMat.emissiveIntensity = dashActive ? 1.1 : 0.0
    }

    // Independent headlights (L) + reactive brake lamps (S/Space) + reverse white strip!
    const hlOn = state.headlightsOn || dayNightSystem.getPhase() === 'NIGHT'
    const braking = (rawBrakeRev && state.speed > 0.4) || handbrake
    if (ent.mesh.userData.headlightMat) {
      ent.mesh.userData.headlightMat.emissiveIntensity = hlOn ? 2.4 : 0.15
    }
    if (ent.mesh.userData.taillightMat) {
      ent.mesh.userData.taillightMat.emissiveIntensity = braking ? 3.2 : hlOn ? 1.4 : 0.25
    }
    if (ent.mesh.userData.reverseMat) {
      ent.mesh.userData.reverseMat.emissiveIntensity = engineRunning && state.gear === 0 ? 2.4 : 0.0
    }

    if (hits.length > 0) {
      for (const h of hits) {
        particleSystem.emitCollisionSparks(h.x, h.y, h.z, h.impulse)
        audioSystem.playCollision(h.impulse)
      }
    }

    // Real Volumetric Exhaust Smoke originating strictly at actual pipe nozzle(s)!
    const fwdX = -Math.sin(ent.mesh.rotation.y)
    const fwdZ = -Math.cos(ent.mesh.rotation.y)
    const rightX = Math.cos(ent.mesh.rotation.y)
    const rightZ = -Math.sin(ent.mesh.rotation.y)
    const rearDir = new THREE.Vector3(-fwdX, 0.06, -fwdZ).normalize()
    const localTips = ent.mesh.userData.exhaustTips || [new THREE.Vector3(0.45, 0.36, ent.spec.halfL)]
    ent.mesh.updateMatrixWorld(true)
    const worldTips = localTips.map((lt) => lt.clone().applyMatrix4(ent.mesh.matrixWorld))
    volumetricExhaust.emitFromVehicle(
      worldTips, rearDir, state.carVx, state.carVz,
      state.engineState, state.rpmNorm, throttleInput, dt,
    )

    // Tire smoke only on slide / hard braking
    const tailX = ent.mesh.position.x - fwdX * (ent.spec.halfL * 0.96)
    const tailZ = ent.mesh.position.z - fwdZ * (ent.spec.halfL * 0.96)
    if (vehicleController.slipAmount > 0.35) {
      const latSpread = isBike ? 0 : ent.spec.halfW * 0.78
      particleSystem.emitTireSmoke(tailX + rightX * latSpread, 0.1, tailZ + rightZ * latSpread, vehicleController.slipAmount)
      if (!isBike) {
        particleSystem.emitTireSmoke(tailX - rightX * latSpread, 0.1, tailZ - rightZ * latSpread, vehicleController.slipAmount)
      }
    }

    audioSystem.updateVehicleAudio(engineRunning, state.rpmNorm, throttleInput, vehicleController.slipAmount, isBike)
    updateInstrumentCluster(isBike, braking)

    // Subtle speed FOV kick
    const absSpd = Math.abs(state.speed)
    const targetFov = 56 + THREE.MathUtils.clamp((absSpd / ent.spec.maxSpeed) * 9, 0, 9)
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-5 * dt))
    camera.updateProjectionMatrix()

    state.yaw = ent.mesh.rotation.y + Math.PI
    if (!draggingCamera) {
      let deltaYaw = state.yaw - state.cameraYaw
      deltaYaw = Math.atan2(Math.sin(deltaYaw), Math.cos(deltaYaw))
      state.cameraYaw += deltaYaw * (1 - Math.exp(-3.6 * dt))
    }
    document.querySelector('#speed strong').textContent = Math.round(Math.abs(state.speed * 3.6))
    if (!isBike) player.position.copy(ent.mesh.position)
    state.movementState = !engineRunning
      ? `engine ${state.engineState}`
      : Math.abs(state.speed) > 0.4
        ? `${isBike ? 'riding' : 'driving'} · ${state.gear ? 'G' + state.gear : 'GR'}`
        : isBike ? 'balanced' : 'idle'
  } else {
    audioSystem.updateVehicleAudio(false, 0, 0, 0)
    if (Math.abs(camera.fov - 56) > 0.1) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, 56, 1 - Math.exp(-6 * dt))
      camera.updateProjectionMatrix()
    }

    let moveForward = 0
    let moveSide = 0
    if (keys.KeyW) moveForward += 1
    if (keys.KeyS) moveForward -= 1
    if (keys.KeyD) moveSide += 1
    if (keys.KeyA) moveSide -= 1

    const running = Boolean(keys.ShiftLeft || keys.ShiftRight)
    if (moveForward || moveSide) {
      const mag = Math.hypot(moveForward, moveSide)
      moveForward /= mag
      moveSide /= mag
      const targetSpeed = running ? 6.4 : 3.1
      const forwardX = Math.sin(state.cameraYaw)
      const forwardZ = Math.cos(state.cameraYaw)
      const rightX = -forwardZ
      const rightZ = forwardX
      const desiredX = (forwardX * moveForward + rightX * moveSide) * targetSpeed
      const desiredZ = (forwardZ * moveForward + rightZ * moveSide) * targetSpeed
      const blend = 1 - Math.exp(-(running ? 14 : 11) * dt)
      state.moveVelocity.x = THREE.MathUtils.lerp(state.moveVelocity.x, desiredX, blend)
      state.moveVelocity.y = THREE.MathUtils.lerp(state.moveVelocity.y, desiredZ, blend)
    } else {
      const blend = 1 - Math.exp(-13 * dt)
      state.moveVelocity.x = THREE.MathUtils.lerp(state.moveVelocity.x, 0, blend)
      state.moveVelocity.y = THREE.MathUtils.lerp(state.moveVelocity.y, 0, blend)
      if (state.moveVelocity.length() < 0.08) state.moveVelocity.set(0, 0)
    }

    // Collision-aware movement & immediate velocity zeroing on blocked axes
    const prevX = player.position.x
    const prevZ = player.position.z
    const nx = prevX + state.moveVelocity.x * dt
    const nz = prevZ + state.moveVelocity.y * dt
    if (!isBlocked(nx, prevZ)) player.position.x = nx
    else state.moveVelocity.x = 0
    if (!isBlocked(player.position.x, nz)) player.position.z = nz
    else state.moveVelocity.y = 0

    // Measure actual ground speed so animation NEVER walks in place against a wall!
    const actualSpeed = Math.hypot(player.position.x - prevX, player.position.z - prevZ) / Math.max(dt, 0.008)
    let turnRate = 0
    if (actualSpeed > 0.18) {
      const targetYaw = Math.atan2(state.moveVelocity.x, state.moveVelocity.y)
      let angleDelta = targetYaw - player.rotation.y
      angleDelta = Math.atan2(Math.sin(angleDelta), Math.cos(angleDelta))
      turnRate = angleDelta * 10
      player.rotation.y += angleDelta * (1 - Math.exp(-13 * dt))
      state.yaw = player.rotation.y
    }

    const groundY = sampleGroundHeight(player.position.x, player.position.z)
    if (state.jumpRequested && state.grounded) {
      state.verticalVelocity = 6.2
      state.grounded = false
    }
    state.jumpRequested = false
    if (!state.grounded) {
      state.verticalVelocity -= 18 * dt
      player.position.y += state.verticalVelocity * dt
      if (player.position.y <= groundY) {
        player.position.y = groundY
        state.verticalVelocity = 0
        state.grounded = true
      }
    } else {
      // Smoothly glue grounded character onto exact road/sidewalk height (NO hopping!)
      player.position.y = THREE.MathUtils.lerp(player.position.y, groundY, 1 - Math.exp(-18 * dt))
      state.verticalVelocity = 0
    }

    state.movementState = !state.grounded
      ? 'jumping'
      : actualSpeed > 4.2
        ? 'sprinting'
        : actualSpeed > 0.2
          ? 'walking'
          : 'idle'

    // Speed-synchronized Animation State Machine + Foot-Grounding IK + footstep audio
    if (player.userData.updateLocomotion) {
      const movingBack = moveForward < 0 && moveSide === 0
      const footStrike = player.userData.updateLocomotion(dt, actualSpeed, turnRate, state.grounded, groundY, movingBack)
      state.movementState = player.userData.fsmState || state.movementState
      if (footStrike && actualSpeed > 0.5) {
        audioSystem.playFootstep(actualSpeed > 4.2)
        if (actualSpeed > 4.2) particleSystem.emitFootDust(player.position.x, groundY, player.position.z)
      }
    }
  }

  const target = state.inVehicle && activeVehicleEntity ? activeVehicleEntity.mesh.position : player.position
  if (target.z < -230) document.querySelector('#districtName').textContent = 'RANIPATNA · LOCALITY'
  else if (target.z < -118) document.querySelector('#districtName').textContent = 'BSE CAMPUS · COURTYARD'
  else document.querySelector('#districtName').textContent = 'BALASORE, ODISHA'

  // Keep shadow frustum centered near the player for crisp high-resolution local shadows
  sun.target.position.set(target.x, 0, target.z - 18)
  sun.target.updateMatrixWorld()

  // Smooth third-person camera framing adapted per vehicle spec (bikes closer, SUVs wider!)
  const camCfg = state.inVehicle && activeVehicleEntity ? activeVehicleEntity.spec.camera : null
  let cameraDistance = camCfg ? camCfg.distance : 5.6
  if (!state.inVehicle) {
    for (let distance = 1.6; distance <= cameraDistance; distance += 0.5) {
      const sampleX = target.x - Math.sin(state.cameraYaw) * distance
      const sampleZ = target.z - Math.cos(state.cameraYaw) * distance
      if (isBlocked(sampleX, sampleZ)) {
        cameraDistance = Math.max(2.4, distance - 0.8)
        break
      }
    }
  }
  const pitchHeight = Math.sin(state.cameraPitch) * cameraDistance + (camCfg ? camCfg.height : 1.72)
  const desired = new THREE.Vector3(
    target.x - Math.sin(state.cameraYaw) * cameraDistance,
    Math.max(1.15, target.y + pitchHeight),
    target.z - Math.cos(state.cameraYaw) * cameraDistance,
  )
  camera.position.lerp(desired, 1 - Math.pow(0.001, dt))
  camera.lookAt(target.x, target.y + (camCfg ? camCfg.lookHeight : 1.48), target.z)

  const prompt = document.querySelector('#prompt')
  if (!state.inVehicle) {
    const nearest = getNearestVehicle(player.position)
    if (nearest) {
      prompt.textContent = `E  ${nearest.spec.type === 'bike' ? 'RIDE' : 'DRIVE'} ${nearest.spec.name}`
      prompt.classList.remove('hidden')
    } else {
      prompt.classList.add('hidden')
    }
  } else {
    prompt.textContent = `E / F  EXIT ${activeVehicleEntity.spec.name}`
    prompt.classList.remove('hidden')
  }
}

function updateMinimap() {
  const canvas = document.querySelector('#minimap')
  const ctx = canvas.getContext('2d')
  const w = canvas.width
  const h = canvas.height
  const cx = w / 2
  const cy = h / 2
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(12,18,22,.84)'
  ctx.fillRect(0, 0, w, h)

  // Roads
  ctx.strokeStyle = '#535e63'
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.moveTo(cx, 6)
  ctx.lineTo(cx, h - 6)
  ctx.moveTo(6, cy - 28)
  ctx.lineTo(w - 6, cy - 28)
  ctx.stroke()

  // Campus buildings footprint rectangles
  ctx.fillStyle = 'rgba(218,198,158,0.52)'
  ctx.fillRect(cx - 28, cy - 12, 16, 8)
  ctx.fillRect(cx + 12, cy - 12, 16, 8)
  ctx.fillRect(cx - 28, cy - 48, 16, 8)
  ctx.fillRect(cx + 12, cy - 48, 16, 8)

  const mapX = (wx) => cx + wx * 0.28
  const mapY = (wz) => cy + (wz + 100) * 0.34

  // Mission marker
  if (missionTarget.visible) {
    ctx.fillStyle = '#ef5d45'
    ctx.beginPath()
    ctx.arc(mapX(missionTarget.position.x), mapY(missionTarget.position.z), 4.5, 0, Math.PI * 2)
    ctx.fill()
  }

  // Drivable vehicles fleet dots (cyan = cars, orange = bikes)
  for (let i = 0; i < drivableVehicles.length; i++) {
    const ent = drivableVehicles[i]
    ctx.fillStyle = ent.spec.type === 'bike' ? '#ff9d45' : '#63c5ff'
    ctx.beginPath()
    ctx.arc(mapX(ent.mesh.position.x), mapY(ent.mesh.position.z), 2.8, 0, Math.PI * 2)
    ctx.fill()
  }

  // Player dot
  const pos = state.inVehicle ? vehicle.position : player.position
  ctx.fillStyle = '#ffc400'
  ctx.beginPath()
  ctx.arc(mapX(pos.x), mapY(pos.z), 5, 0, Math.PI * 2)
  ctx.fill()
}

function toggleMap() {
  notify('BSE CAMPUS → COURTYARD → RANIPATNA')
}

function updatePlayerDebug() {
  const pos = state.inVehicle ? vehicle.position : player.position
  const speed = state.inVehicle ? Math.abs(state.speed) : state.moveVelocity.length()
  const inputNames = []
  if (keys.KeyW) inputNames.push('W')
  if (keys.KeyS) inputNames.push('S')
  if (keys.KeyA) inputNames.push('A')
  if (keys.KeyD) inputNames.push('D')
  if (keys.ShiftLeft || keys.ShiftRight) inputNames.push('SHIFT')
  if (keys.Space) inputNames.push('SPACE')
  document.querySelector('#debugPosition').textContent =
    `POS ${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}`
  document.querySelector('#debugState').textContent = `STATE ${state.movementState}`
  document.querySelector('#debugSpeed').textContent = `SPEED ${speed.toFixed(1)} m/s`
  document.querySelector('#debugInput').textContent = `INPUT ${inputNames.join('+') || 'none'}`
  document.querySelector('#debugCamera').textContent =
    `CAM ${THREE.MathUtils.radToDeg(state.cameraYaw).toFixed(0)}°`
}

document.querySelector('#newGame').addEventListener('click', startGame)
document.querySelector('#continueGame').addEventListener('click', startGame)
function startGame() {
  state.started = true
  audioSystem.unlock()
  document.querySelector('#menu').classList.add('hidden')
  document.querySelector('#hud').classList.remove('hidden')
  notify('Welcome to Balasore · Explore BSE Campus')
}

// Initial hero camera framing right behind BETU looking down -Z at car + BSE Gate
camera.position.set(0, 2.55, -4.4)
camera.lookAt(0, 1.5, -24)

let last = performance.now()
let fpsSampleStarted = performance.now()
let fpsFrames = 0
let lastDrawCalls = 0
let lastEnvTime = dayNightSystem.time
renderer.info.autoReset = false

function animate(time) {
  requestAnimationFrame(animate)
  const dt = Math.min((time - last) / 1000, 0.05)
  last = time

  if (state.started) {
    updatePlayer(dt)
    updateMission(dt)
    trafficSystem.update(dt, state.inVehicle ? vehicle.position : player.position)
    pedestrianSystem.update(dt, time, state.inVehicle ? vehicle.position : player.position)
    particleSystem.update(dt)
    volumetricExhaust.update(dt)
    worldOptimizer.update(trafficSystem.vehicles, pedestrianSystem.people)
    updateMinimap()
    updatePlayerDebug()
  } else {
    trafficSystem.update(dt * 0.5)
    pedestrianSystem.update(dt * 0.5, time)
    player.userData.mixer?.update(dt)
  }

  dayNightSystem.update(dt)
  // Keep backlit leaf translucency shader synced to moving sun direction
  if (mats.sunDirUniform) {
    mats.sunDirUniform.value.copy(sun.position).normalize()
  }
  // Step interactive water ripple basin simulation
  waterBasin.update(dt, state.inVehicle ? vehicle.position : player.position, time)

  // Refresh HDR-like PMREM reflections & headlight volumetric cones when time shifts meaningfully
  if (Math.abs(dayNightSystem.time - lastEnvTime) > 1.2) {
    lastEnvTime = dayNightSystem.time
    buildOutdoorEnvironmentMap()
  }
  const phase = dayNightSystem.getPhase()
  const hlActive = state.headlightsOn || phase === 'NIGHT'
  const coneOpacity = hlActive ? (phase === 'NIGHT' ? 0.16 : 0.08) : (phase === 'GOLDEN HOUR' ? 0.04 : 0.0)
  coneMat.opacity = THREE.MathUtils.lerp(coneMat.opacity, state.inVehicle ? coneOpacity : coneOpacity * 0.45, dt * 4)

  // Update AtmosphereFXPass (God rays, daylight road heat haze, high-speed radial motion blur)
  if (atmosphereFXPass.enabled) {
    atmosphereFXPass.uniforms.uTime.value = time * 0.001
    sunProjVec.copy(sun.position).normalize().multiplyScalar(500).add(camera.position).project(camera)
    atmosphereFXPass.uniforms.uSunScreen.value.set(
      THREE.MathUtils.clamp(sunProjVec.x * 0.5 + 0.5, 0.0, 1.0),
      THREE.MathUtils.clamp(sunProjVec.y * 0.5 + 0.5, 0.0, 1.0),
    )
    const heatScale = phase === 'DAYLIGHT' ? 1.0 : phase === 'GOLDEN HOUR' ? 0.45 : 0.0
    atmosphereFXPass.uniforms.uHeatHazeStrength.value = (graphicsProfile === 'high' ? 0.0014 : 0.0008) * heatScale
    const speedBlur = graphicsProfile === 'high' && state.inVehicle
      ? THREE.MathUtils.clamp((Math.abs(state.speed) - 14) / 28, 0, 0.032)
      : 0
    atmosphereFXPass.uniforms.uMotionBlur.value = speedBlur
  }

  // Throttled dynamic CubeCamera clearcoat reflection update on HIGH preset (zero recursion)
  if (graphicsProfile === 'high' && vehicle && time - lastCubeUpdate > 1400 && vehicle.position.distanceTo(lastCubePos) > 4.0) {
    lastCubeUpdate = time
    lastCubePos.copy(vehicle.position)
    heroCubeCamera.position.set(vehicle.position.x, vehicle.position.y + 1.25, vehicle.position.z)
    const wasVis = vehicle.visible
    vehicle.visible = false
    heroCubeCamera.update(renderer, scene)
    vehicle.visible = wasVis
    vehicle.traverse((o) => {
      if (o.isMesh && o.material?.isMeshPhysicalMaterial && o.material.clearcoat > 0.5) {
        o.material.envMap = cubeRT.texture
        o.material.needsUpdate = true
      }
    })
  }

  const timeLabel = document.querySelector('#timeLabel')
  if (timeLabel) {
    timeLabel.textContent = `${dayNightSystem.getLabel()} · ${phase}`
  }

  renderer.info.reset()
  if (graphicsProfile === 'low') {
    renderer.render(scene, camera)
    lastDrawCalls = renderer.info.render.calls
  } else {
    effectComposer.render()
    lastDrawCalls = renderer.info.render.calls
  }

  fpsFrames++
  if (time - fpsSampleStarted >= 750) {
    const fps = Math.round((fpsFrames * 1000) / (time - fpsSampleStarted))
    document.querySelector('#debugFPS').textContent = `FPS ${fps}`
    document.querySelector('#debugCalls').textContent = `DRAW ${lastDrawCalls}`
    fpsFrames = 0
    fpsSampleStarted = time
  }
}
animate(performance.now())

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
  effectComposer.setSize(innerWidth, innerHeight)
  bloomPass.resolution.set(innerWidth, innerHeight)
})
