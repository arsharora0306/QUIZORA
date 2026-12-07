import * as THREE from 'three'

export interface CentralCubeController {
  group: THREE.Group
  update: (
    elapsed: number,
    pointerX: number,
    pointerY: number,
    scrollProgress: number,
    reducedMotion: boolean,
  ) => void
}

function createCubeFaceTexture(): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.fillStyle = '#041224'
    ctx.fillRect(0, 0, size, size)

    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      20,
      size / 2,
      size / 2,
      size * 0.55,
    )
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.36)')
    grad.addColorStop(0.55, 'rgba(0, 183, 255, 0.14)')
    grad.addColorStop(1, 'rgba(2, 6, 17, 0.0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)

    const step = 32
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)'
    ctx.lineWidth = 1.25
    for (let i = step; i < size; i += step) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i, size)
      ctx.stroke()

      ctx.beginPath()
      ctx.moveTo(0, i)
      ctx.lineTo(size, i)
      ctx.stroke()
    }

    for (let x = step; x < size; x += step) {
      for (let y = step; y < size; y += step) {
        const distFromCenter = Math.hypot(x - size / 2, y - size / 2)
        const alpha = Math.max(0.18, 0.85 - distFromCenter / (size * 0.65))
        ctx.fillStyle = `rgba(125, 211, 252, ${alpha.toFixed(2)})`
        ctx.beginPath()
        ctx.arc(x, y, 2.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    ctx.strokeStyle = 'rgba(0, 183, 255, 0.9)'
    ctx.lineWidth = 6
    ctx.strokeRect(3, 3, size - 6, size - 6)

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)'
    ctx.lineWidth = 2
    ctx.strokeRect(24, 24, size - 48, size - 48)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function createHaloTexture(): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      8,
      size / 2,
      size / 2,
      size / 2,
    )
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.65)')
    grad.addColorStop(0.35, 'rgba(0, 183, 255, 0.28)')
    grad.addColorStop(0.7, 'rgba(0, 183, 255, 0.06)')
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createCentralCube(scene: THREE.Scene): CentralCubeController {
  const group = new THREE.Group()
  group.position.set(0, 0.48, 0)

  const faceTexture = createCubeFaceTexture()
  const geometry = new THREE.BoxGeometry(2.35, 2.35, 2.35)
  const material = new THREE.MeshStandardMaterial({
    map: faceTexture,
    emissiveMap: faceTexture,
    emissive: new THREE.Color(0x00b7ff),
    emissiveIntensity: 1.48,
    roughness: 0.24,
    metalness: 0.72,
  })

  const cubeMesh = new THREE.Mesh(geometry, material)
  cubeMesh.rotation.set(0.34, Math.PI / 4, 0.12)
  group.add(cubeMesh)

  const edges = new THREE.EdgesGeometry(geometry)
  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.85,
  })
  const wireframe = new THREE.LineSegments(edges, lineMaterial)
  cubeMesh.add(wireframe)

  const haloMaterial = new THREE.SpriteMaterial({
    map: createHaloTexture(),
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const halo = new THREE.Sprite(haloMaterial)
  halo.scale.set(7.8, 7.8, 1)
  halo.position.set(0, 0, -0.45)
  group.add(halo)

  const coreLight = new THREE.PointLight(0x00b7ff, 24, 22, 1.35)
  coreLight.position.set(0, 0.1, 0.4)
  group.add(coreLight)

  scene.add(group)

  const baseY = 0.48

  const update = (
    elapsed: number,
    pointerX: number,
    pointerY: number,
    scrollProgress: number,
    reducedMotion: boolean,
  ) => {
    if (reducedMotion) {
      group.position.set(0, baseY, 0)
      cubeMesh.rotation.set(0.34, Math.PI / 4, 0.12)
      return
    }

    group.position.y = baseY + Math.sin(elapsed * 0.85) * 0.14 - scrollProgress * 0.25
    group.position.x += (pointerX * 0.3 - group.position.x) * 0.05

    const targetRotY =
      Math.PI / 4 + elapsed * 0.15 + pointerX * 0.24 + scrollProgress * 0.85
    const targetRotX =
      0.34 + Math.sin(elapsed * 0.45) * 0.05 - pointerY * 0.18 + scrollProgress * 0.22

    cubeMesh.rotation.y += (targetRotY - cubeMesh.rotation.y) * 0.06
    cubeMesh.rotation.x += (targetRotX - cubeMesh.rotation.x) * 0.06

    const pulse = 1 + Math.sin(elapsed * 1.4) * 0.08
    material.emissiveIntensity = 1.45 * pulse
    haloMaterial.opacity = 0.74 + Math.sin(elapsed * 1.4) * 0.08
  }

  return { group, update }
}
