import * as THREE from 'three'

export interface WaterAndParticlesController {
  update: (elapsed: number, reducedMotion: boolean) => void
}

function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(0x020611) },
      uDeepColor: { value: new THREE.Color(0x02050d) },
      uGlowColor: { value: new THREE.Color(0x00b7ff) },
      uAccentColor: { value: new THREE.Color(0x7dd3fc) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        vec3 pos = position;
        float w1 = sin(pos.x * 1.15 + uTime * 1.15) * 0.022;
        float w2 = cos(pos.z * 2.4 - uTime * 1.05) * 0.018;
        pos.y += w1 + w2;
        vWave = w1 + w2;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform vec3 uDeepColor;
      uniform vec3 uGlowColor;
      uniform vec3 uAccentColor;

      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        // Darker water surface with stretched horizontal specular reflections beneath the cube
        float channelFactor = exp(-abs(vWorldPos.x) * 0.48);
        float zReflect = exp(-abs(vWorldPos.z - 0.8) * 0.14);

        // Stretched horizontal specular bands (no uniform noise)
        float band1 = sin(vWorldPos.z * 8.4 - uTime * 2.1 + sin(vWorldPos.x * 0.65) * 0.9);
        float band2 = sin(vWorldPos.z * 14.2 - uTime * 2.8 + cos(vWorldPos.x * 0.4) * 0.6);
        float shimmer = smoothstep(0.45, 0.98, (band1 * 0.65 + band2 * 0.35) * 0.5 + 0.5);

        float spec = channelFactor * zReflect * (0.22 + 0.78 * shimmer);
        float horizonSheen = exp(-abs(vWorldPos.z + 8.0) * 0.12) * channelFactor * 0.18;

        vec3 color = mix(uDeepColor, uGlowColor, clamp(spec * 0.78 + horizonSheen, 0.0, 1.0));
        color += uAccentColor * pow(spec, 2.8) * 0.72;
        color += uGlowColor * max(vWave, 0.0) * 0.8;

        float fogDist = length(vWorldPos.xz);
        float fogFactor = 1.0 - exp(-pow(fogDist * 0.056, 2.0));
        color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  })
}

function createParticleTexture(): THREE.CanvasTexture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      1,
      size / 2,
      size / 2,
      size / 2,
    )
    grad.addColorStop(0, 'rgba(224, 242, 254, 1)')
    grad.addColorStop(0.35, 'rgba(56, 189, 248, 0.85)')
    grad.addColorStop(1, 'rgba(0, 183, 255, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createWaterAndParticles(
  scene: THREE.Scene,
  isLowPowerGpu = false,
): WaterAndParticlesController {
  const waterGeo = new THREE.PlaneGeometry(44, 44, 96, 96)
  waterGeo.rotateX(-Math.PI / 2)
  const waterMat = createWaterMaterial()
  const waterMesh = new THREE.Mesh(waterGeo, waterMat)
  waterMesh.position.set(0, -1.75, -4)
  scene.add(waterMesh)

  // Scattered distant light/particle sparkles near the horizon & waterline
  const count = isLowPowerGpu ? 120 : 220
  const positions = new Float32Array(count * 3)
  const basePositions = new Float32Array(count * 3)
  const phases = new Float32Array(count)

  for (let i = 0; i < count; i++) {
    const seed1 = Math.sin(i * 12.9898) * 43758.5453
    const seed2 = Math.sin(i * 78.233) * 43758.5453
    const seed3 = Math.sin(i * 45.164) * 43758.5453
    const r1 = seed1 - Math.floor(seed1)
    const r2 = seed2 - Math.floor(seed2)
    const r3 = seed3 - Math.floor(seed3)

    const x = (r1 - 0.5) * 24
    // Concentrated near waterline & distant horizon (-1.45 to +1.9)
    const y = -1.45 + Math.pow(r2, 1.4) * 3.35
    const z = -19 + r3 * 20

    positions[i * 3] = x
    positions[i * 3 + 1] = y
    positions[i * 3 + 2] = z

    basePositions[i * 3] = x
    basePositions[i * 3 + 1] = y
    basePositions[i * 3 + 2] = z
    phases[i] = r1 * Math.PI * 2
  }

  const particleGeo = new THREE.BufferGeometry()
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))

  const particleMat = new THREE.PointsMaterial({
    size: 0.14,
    map: createParticleTexture(),
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  })

  const particles = new THREE.Points(particleGeo, particleMat)
  scene.add(particles)

  const update = (elapsed: number, reducedMotion: boolean) => {
    if (reducedMotion) return

    waterMat.uniforms.uTime.value = elapsed

    const posAttr = particleGeo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < count; i++) {
      const phase = phases[i]
      posAttr.setY(
        i,
        basePositions[i * 3 + 1] + Math.sin(elapsed * 0.5 + phase) * 0.14,
      )
      posAttr.setX(
        i,
        basePositions[i * 3] + Math.cos(elapsed * 0.3 + phase) * 0.1,
      )
    }
    posAttr.needsUpdate = true
  }

  return { update }
}
