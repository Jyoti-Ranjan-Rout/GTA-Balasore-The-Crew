import * as THREE from 'three'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'

/**
 * Single lightweight post-processing pass combining:
 * 1. Subtle screen-space sun God Rays (radial scatter around projected sun direction).
 * 2. Localized road/horizon Heat Haze distortion during bright daylight.
 * 3. Controlled speed-gated radial Motion Blur (HIGH preset, fast vehicles only;
 *    never blurs HUD since HUD is HTML DOM above canvas).
 */
export function createAtmosphereFXPass() {
  const shader = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uSunScreen: { value: new THREE.Vector2(0.5, 0.72) },
      uGodRayStrength: { value: 0.14 },
      uHeatHazeStrength: { value: 0.0014 },
      uMotionBlur: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform vec2 uSunScreen;
      uniform float uGodRayStrength;
      uniform float uHeatHazeStrength;
      uniform float uMotionBlur;
      varying vec2 vUv;

      void main() {
        vec2 uv = vUv;

        // 1. Localized road/lower-horizon heat haze (masked strictly away from sky & upper frame)
        if (uHeatHazeStrength > 0.0001) {
          float hazeMask = smoothstep(0.05, 0.25, uv.y) * smoothstep(0.62, 0.36, uv.y);
          float wave = sin(uv.y * 85.0 - uTime * 7.5 + sin(uv.x * 24.0 + uTime * 2.1)) * 0.5;
          uv.x += wave * uHeatHazeStrength * hazeMask;
          uv.y += cos(uv.x * 52.0 - uTime * 5.0) * uHeatHazeStrength * 0.35 * hazeMask;
        }

        vec4 base = texture2D(tDiffuse, uv);

        // 2. Speed-gated edge radial motion blur (center stays sharp!)
        if (uMotionBlur > 0.001) {
          vec2 dir = uv - vec2(0.5, 0.48);
          float edge = smoothstep(0.14, 0.72, length(dir));
          vec3 accum = base.rgb;
          float stepAmt = uMotionBlur * edge;
          accum += texture2D(tDiffuse, uv - dir * stepAmt * 0.4).rgb;
          accum += texture2D(tDiffuse, uv - dir * stepAmt * 0.8).rgb;
          accum += texture2D(tDiffuse, uv - dir * stepAmt * 1.2).rgb;
          base.rgb = accum * 0.25;
        }

        // 3. Lightweight screen-space radial sun God Rays
        if (uGodRayStrength > 0.001) {
          vec2 delta = (uv - uSunScreen) * 0.055;
          vec2 sampleUv = uv;
          float illumination = 0.0;
          float weight = 0.32;
          for (int i = 0; i < 6; i++) {
            sampleUv -= delta;
            vec3 s = texture2D(tDiffuse, clamp(sampleUv, 0.0, 1.0)).rgb;
            float lum = dot(s, vec3(0.299, 0.587, 0.114));
            illumination += smoothstep(0.76, 1.0, lum) * weight;
            weight *= 0.78;
          }
          base.rgb += vec3(1.0, 0.9, 0.7) * illumination * uGodRayStrength;
        }

        gl_FragColor = base;
      }
    `,
  }
  return new ShaderPass(shader)
}
