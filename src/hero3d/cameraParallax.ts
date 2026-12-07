import * as THREE from 'three'

export interface CameraParallaxState {
  pointerX: number
  pointerY: number
  scrollProgress: number
}

export interface CameraParallaxController {
  state: CameraParallaxState
  setPointer: (clientX: number, clientY: number) => void
  setScrollProgress: (progress: number) => void
  update: (camera: THREE.PerspectiveCamera, reducedMotion: boolean) => void
}

export function createCameraParallax(): CameraParallaxController {
  const state: CameraParallaxState = {
    pointerX: 0,
    pointerY: 0,
    scrollProgress: 0,
  }

  const basePos = new THREE.Vector3(0, 1.15, 11.4)
  const lookTarget = new THREE.Vector3(0, 0.25, 0)

  const setPointer = (clientX: number, clientY: number) => {
    const w = window.innerWidth || 1
    const h = window.innerHeight || 1
    state.pointerX = (clientX / w - 0.5) * 2
    state.pointerY = (clientY / h - 0.5) * 2
  }

  const setScrollProgress = (progress: number) => {
    state.scrollProgress = Math.max(0, Math.min(1, progress))
  }

  const update = (
    camera: THREE.PerspectiveCamera,
    reducedMotion: boolean,
  ) => {
    if (reducedMotion) {
      camera.position.copy(basePos)
      camera.lookAt(lookTarget)
      return
    }

    // Smooth camera push-in tied to page scroll + subtle cursor parallax
    const targetX = basePos.x + state.pointerX * 0.5
    const targetY =
      basePos.y - state.pointerY * 0.28 - state.scrollProgress * 0.7
    const targetZ = basePos.z - state.scrollProgress * 2.2

    camera.position.x += (targetX - camera.position.x) * 0.055
    camera.position.y += (targetY - camera.position.y) * 0.055
    camera.position.z += (targetZ - camera.position.z) * 0.055

    camera.lookAt(
      state.pointerX * 0.14,
      lookTarget.y - state.scrollProgress * 0.25,
      lookTarget.z,
    )
  }

  return {
    state,
    setPointer,
    setScrollProgress,
    update,
  }
}
