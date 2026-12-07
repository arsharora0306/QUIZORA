import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'

export type ArchitecturalSceneMode =
  | 'monolith'
  | 'deterministic'
  | 'guard'
  | 'ambient'

interface ArchitecturalScene3DProps {
  mode?: ArchitecturalSceneMode
  subtle?: boolean
  className?: string
}

const MODE_COLORS: Record<ArchitecturalSceneMode, number> = {
  monolith: 0x00b7ff,
  deterministic: 0x38bdf8,
  guard: 0x0ea5e9,
  ambient: 0x0284c7,
}

export function ArchitecturalScene3D({
  mode = 'monolith',
  subtle = false,
  className = '',
}: ArchitecturalScene3DProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const modeRef = useRef<ArchitecturalSceneMode>(mode)
  const [webglUnavailable, setWebglUnavailable] = useState(false)

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    try {
      const hasGl =
        canvas.getContext('webgl2', { antialias: true }) ||
        canvas.getContext('webgl', { antialias: true })
      if (!hasGl) {
        setWebglUnavailable(true)
        return
      }
    } catch {
      setWebglUnavailable(true)
      return
    }

    let frameId = 0
    let disposed = false
    let isHidden = typeof document !== 'undefined' && document.hidden

    const reducedMotionQuery = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    )
    let reducedMotion = reducedMotionQuery?.matches ?? false
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches
    }
    reducedMotionQuery?.addEventListener('change', onMotionChange)

    const width = Math.max(container.clientWidth, 1)
    const height = Math.max(container.clientHeight, 1)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      setWebglUnavailable(true)
      return () => {
        reducedMotionQuery?.removeEventListener('change', onMotionChange)
      }
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height, false)
    renderer.outputColorSpace = THREE.SRGBColorSpace

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60)
    camera.position.set(0, 0.4, 6.2)

    const ambientLight = new THREE.AmbientLight(0x0ea5e9, 0.5)
    const pointLight = new THREE.PointLight(0x38bdf8, 8, 16)
    pointLight.position.set(2.5, 2.5, 4)
    scene.add(ambientLight, pointLight)

    const group = new THREE.Group()
    scene.add(group)

    // Core monolith cube
    const cubeGeo = new THREE.BoxGeometry(1.75, 1.75, 1.75)
    const cubeMat = new THREE.MeshStandardMaterial({
      color: 0x061329,
      emissive: new THREE.Color(MODE_COLORS[modeRef.current]),
      emissiveIntensity: subtle ? 0.35 : 0.72,
      roughness: 0.25,
      metalness: 0.78,
      transparent: true,
      opacity: subtle ? 0.45 : 0.9,
    })
    const cube = new THREE.Mesh(cubeGeo, cubeMat)
    group.add(cube)

    // Wireframe architectural shell
    const edgesGeo = new THREE.EdgesGeometry(cubeGeo)
    const edgesMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: subtle ? 0.35 : 0.88,
    })
    const wireframe = new THREE.LineSegments(edgesGeo, edgesMat)
    cube.add(wireframe)

    // Orbiting precision ring
    const ringGeo = new THREE.TorusGeometry(1.65, 0.015, 12, 64)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: subtle ? 0.22 : 0.55,
    })
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.rotation.x = Math.PI / 2.6
    group.add(ring)

    let pointerX = 0
    let pointerY = 0
    const onPointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1
      const h = window.innerHeight || 1
      pointerX = (e.clientX / w - 0.5) * 2
      pointerY = (e.clientY / h - 0.5) * 2
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })

    const onResize = () => {
      if (!container) return
      const w = Math.max(container.clientWidth, 1)
      const h = Math.max(container.clientHeight, 1)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(w, h, false)
    }

    const resizeObserver = new ResizeObserver(onResize)
    resizeObserver.observe(container)

    const startTime = performance.now()
    const targetColor = new THREE.Color()

    const animate = (now: number) => {
      if (disposed || isHidden) return
      const elapsed = (now - startTime) * 0.001

      targetColor.setHex(MODE_COLORS[modeRef.current])
      cubeMat.emissive.lerp(targetColor, 0.06)

      if (reducedMotion) {
        cube.rotation.set(0.35, Math.PI / 4, 0.1)
        ring.rotation.z = 0
      } else {
        const speed =
          modeRef.current === 'deterministic'
            ? 0.32
            : modeRef.current === 'guard'
              ? 0.14
              : 0.22
        cube.rotation.y = Math.PI / 4 + elapsed * speed + pointerX * 0.25
        cube.rotation.x = 0.35 - pointerY * 0.18
        ring.rotation.z = elapsed * 0.25
        ring.rotation.y = pointerX * 0.18
        group.position.y = Math.sin(elapsed * 0.9) * 0.1
      }

      renderer.render(scene, camera)
      frameId = window.requestAnimationFrame(animate)
    }

    const onVisibilityChange = () => {
      isHidden = document.hidden
      if (isHidden) {
        window.cancelAnimationFrame(frameId)
      } else if (!disposed) {
        window.cancelAnimationFrame(frameId)
        frameId = window.requestAnimationFrame(animate)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    if (!isHidden) {
      frameId = window.requestAnimationFrame(animate)
    }

    return () => {
      disposed = true
      window.cancelAnimationFrame(frameId)
      resizeObserver.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      reducedMotionQuery?.removeEventListener('change', onMotionChange)
      cubeGeo.dispose()
      cubeMat.dispose()
      edgesGeo.dispose()
      edgesMat.dispose()
      ringGeo.dispose()
      ringMat.dispose()
      renderer.dispose()
    }
  }, [subtle])

  if (webglUnavailable) {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none flex items-center justify-center bg-gradient-to-br from-[#04070D] via-[#08111E] to-[#04070D] ${className}`}
      >
        <div className="h-24 w-24 rotate-45 border border-sky-400/35 bg-sky-500/10 shadow-[0_0_40px_rgba(56,189,248,0.25)]" />
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden ${className}`}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  )
}
