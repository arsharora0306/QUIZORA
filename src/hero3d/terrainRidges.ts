import * as THREE from 'three'

function computeRidgeHeight(x: number, z: number, side: -1 | 1): number {
  const distFromCenter = Math.max(0, side * x - 1.85)
  const slope = Math.pow(distFromCenter * 0.44, 1.38) * 1.7

  const waveA = Math.sin(x * 0.75 + z * 0.45) * 0.58
  const waveB = Math.cos(x * 1.45 - z * 0.85) * 0.3
  const waveC = Math.sin(z * 0.32) * 0.35

  const fadeNearChannel = Math.min(1, distFromCenter / 2.1)
  return slope + (waveA + waveB + waveC) * fadeNearChannel - 1.9
}

function createSideRidge(side: -1 | 1): THREE.Mesh {
  const width = 18
  const depth = 32
  const geometry = new THREE.PlaneGeometry(width, depth, 56, 72)
  geometry.rotateX(-Math.PI / 2)

  const positions = geometry.attributes.position
  const offsetX = side * 10.5

  for (let i = 0; i < positions.count; i++) {
    const localX = positions.getX(i)
    const worldX = localX + offsetX
    const worldZ = positions.getZ(i)
    const y = computeRidgeHeight(worldX, worldZ, side)
    positions.setY(i, y)
  }

  geometry.computeVertexNormals()

  const material = new THREE.MeshStandardMaterial({
    color: 0x040812,
    roughness: 0.78,
    metalness: 0.28,
    flatShading: true,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(offsetX, 0, -2.5)
  return mesh
}

export function createTerrainRidges(scene: THREE.Scene): THREE.Group {
  const group = new THREE.Group()

  const leftRidge = createSideRidge(-1)
  const rightRidge = createSideRidge(1)
  group.add(leftRidge, rightRidge)

  // Stronger cyan/blue rim illumination catching the inner slopes facing the cube
  const leftRimLight = new THREE.SpotLight(0x38bdf8, 68, 26, Math.PI / 4.2, 0.58, 1.25)
  leftRimLight.position.set(0.8, 2.0, 2.4)
  leftRimLight.target.position.set(-5.2, 0.1, -1.5)

  const rightRimLight = new THREE.SpotLight(0x00b7ff, 68, 26, Math.PI / 4.2, 0.58, 1.25)
  rightRimLight.position.set(-0.8, 2.0, 2.4)
  rightRimLight.target.position.set(5.2, 0.1, -1.5)

  // Crisp horizon rim highlight while outer slopes fall into dark #020611 silhouettes
  const backRim = new THREE.DirectionalLight(0x0ea5e9, 0.75)
  backRim.position.set(0, 4.2, -13)

  group.add(
    leftRimLight,
    leftRimLight.target,
    rightRimLight,
    rightRimLight.target,
    backRim,
  )

  scene.add(group)
  return group
}
