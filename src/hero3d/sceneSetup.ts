import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

export interface SceneContext {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  composer: EffectComposer
  bloomPass: UnrealBloomPass
  isLowPowerGpu: boolean
  resize: (width: number, height: number) => void
  dispose: () => void
}

export const HERO_BG_HEX = 0x020611

function detectLowPowerGpu(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
    if (debugInfo) {
      const rendererName = String(
        gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '',
      ).toLowerCase()
      if (
        rendererName.includes('swiftshader') ||
        rendererName.includes('llvmpipe') ||
        rendererName.includes('software') ||
        rendererName.includes('intel(r) uhd') ||
        rendererName.includes('intel hd')
      ) {
        return true
      }
    }
  } catch {
    // Ignore extension query errors
  }
  return typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4
}

export function createSceneContext(
  canvas: HTMLCanvasElement,
  initialWidth: number,
  initialHeight: number,
): SceneContext {
  const width = Math.max(initialWidth, 1)
  const height = Math.max(initialHeight, 1)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(HERO_BG_HEX)
  scene.fog = new THREE.FogExp2(HERO_BG_HEX, 0.044)

  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100)
  camera.position.set(0, 1.15, 11.4)
  camera.lookAt(0, 0.25, 0)

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  })

  const gl = renderer.getContext()
  const isLowPowerGpu = detectLowPowerGpu(gl)
  const maxRatio = isLowPowerGpu ? 1.5 : 2
  const pixelRatio = Math.min(window.devicePixelRatio || 1, maxRatio)

  renderer.setPixelRatio(pixelRatio)
  renderer.setSize(width, height, false)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.outputColorSpace = THREE.SRGBColorSpace

  // Subtle midnight-navy ambient + hemisphere fill so silhouettes stay deep
  const ambientLight = new THREE.AmbientLight(0x061329, 0.5)
  const hemiLight = new THREE.HemisphereLight(0x122b4d, 0x020611, 0.42)
  scene.add(ambientLight, hemiLight)

  // Post-processing with soft bloom for the electric-blue cube & cyan highlights
  const composer = new EffectComposer(renderer)
  const renderPass = new RenderPass(scene, camera)
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(
      isLowPowerGpu ? Math.floor(width * 0.5) : width,
      isLowPowerGpu ? Math.floor(height * 0.5) : height,
    ),
    isLowPowerGpu ? 0.52 : 0.72,
    0.58,
    0.22,
  )
  const outputPass = new OutputPass()
  composer.addPass(renderPass)
  composer.addPass(bloomPass)
  composer.addPass(outputPass)

  const resize = (nextWidth: number, nextHeight: number) => {
    const safeW = Math.max(nextWidth, 1)
    const safeH = Math.max(nextHeight, 1)
    const nextRatio = Math.min(window.devicePixelRatio || 1, maxRatio)

    camera.aspect = safeW / safeH
    camera.updateProjectionMatrix()

    renderer.setPixelRatio(nextRatio)
    renderer.setSize(safeW, safeH, false)
    composer.setPixelRatio(nextRatio)
    composer.setSize(safeW, safeH)
    bloomPass.setSize(
      isLowPowerGpu ? Math.floor(safeW * 0.5) : safeW,
      isLowPowerGpu ? Math.floor(safeH * 0.5) : safeH,
    )
  }

  const dispose = () => {
    scene.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.Points ||
        obj instanceof THREE.LineSegments
      ) {
        obj.geometry.dispose()
        const materials = Array.isArray(obj.material)
          ? obj.material
          : [obj.material]
        for (const mat of materials) {
          if (!mat) continue
          for (const value of Object.values(mat)) {
            if (value instanceof THREE.Texture) {
              value.dispose()
            }
          }
          mat.dispose()
        }
      } else if (obj instanceof THREE.Sprite) {
        if (obj.material.map) {
          obj.material.map.dispose()
        }
        obj.material.dispose()
      }
    })
    composer.dispose()
    renderer.dispose()
  }

  return {
    scene,
    camera,
    renderer,
    composer,
    bloomPass,
    isLowPowerGpu,
    resize,
    dispose,
  }
}
