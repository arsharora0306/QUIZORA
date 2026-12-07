import { useEffect, useRef, useState } from 'react'
import { createCameraParallax } from '../hero3d/cameraParallax'
import { createCentralCube } from '../hero3d/centralCube'
import { createSceneContext } from '../hero3d/sceneSetup'
import { createTerrainRidges } from '../hero3d/terrainRidges'
import { createWaterAndParticles } from '../hero3d/waterAndParticles'
import { WebGLFallback } from './WebGLFallback'

function hasWebGLSupport(canvas: HTMLCanvasElement): boolean {
  try {
    return Boolean(
      canvas.getContext('webgl2', { antialias: true }) ||
        canvas.getContext('webgl', { antialias: true }),
    )
  } catch {
    return false
  }
}

export function SciFiHeroCanvas() {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [webglFailed, setWebglFailed] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    if (!hasWebGLSupport(canvas)) {
      setWebglFailed(true)
      return
    }

    let frameId = 0
    let disposed = false
    let isTabHidden = typeof document !== 'undefined' && document.hidden

    const reducedMotionQuery = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    )
    let reducedMotion = reducedMotionQuery?.matches ?? false

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches
    }
    reducedMotionQuery?.addEventListener('change', handleMotionChange)

    const initialWidth = container.clientWidth || window.innerWidth
    const initialHeight = container.clientHeight || window.innerHeight

    let context: ReturnType<typeof createSceneContext> | null = null
    try {
      context = createSceneContext(canvas, initialWidth, initialHeight)
    } catch {
      setWebglFailed(true)
      return () => {
        reducedMotionQuery?.removeEventListener('change', handleMotionChange)
      }
    }

    const cube = createCentralCube(context.scene)
    createTerrainRidges(context.scene)
    const waterAndParticles = createWaterAndParticles(
      context.scene,
      context.isLowPowerGpu,
    )
    const parallax = createCameraParallax()

    const onResize = () => {
      if (!container || !context) return
      const w = container.clientWidth || window.innerWidth
      const h = container.clientHeight || window.innerHeight
      context.resize(w, h)
    }

    const resizeObserver = new ResizeObserver(onResize)
    resizeObserver.observe(container)
    window.addEventListener('resize', onResize, { passive: true })

    const onPointerMove = (event: PointerEvent) => {
      parallax.setPointer(event.clientX, event.clientY)
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })

    const onScroll = () => {
      const scrollable = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1,
      )
      parallax.setScrollProgress(window.scrollY / scrollable)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()

    const startTime = performance.now()

    const animate = (now: number) => {
      if (disposed || !context || isTabHidden) return
      const elapsed = (now - startTime) * 0.001

      cube.update(
        elapsed,
        parallax.state.pointerX,
        parallax.state.pointerY,
        parallax.state.scrollProgress,
        reducedMotion,
      )
      waterAndParticles.update(elapsed, reducedMotion)
      parallax.update(context.camera, reducedMotion)

      context.composer.render()
      frameId = window.requestAnimationFrame(animate)
    }

    const onVisibilityChange = () => {
      isTabHidden = document.hidden
      if (isTabHidden) {
        window.cancelAnimationFrame(frameId)
      } else if (!disposed) {
        window.cancelAnimationFrame(frameId)
        frameId = window.requestAnimationFrame(animate)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    if (!isTabHidden) {
      frameId = window.requestAnimationFrame(animate)
    }

    return () => {
      disposed = true
      window.cancelAnimationFrame(frameId)
      resizeObserver.disconnect()
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      reducedMotionQuery?.removeEventListener('change', handleMotionChange)
      context?.dispose()
    }
  }, [])

  if (webglFailed) {
    return <WebGLFallback />
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full bg-[#020611]"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  )
}
