import type { Scene } from '@babylonjs/core/scene'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder'
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 as V } from '@babylonjs/core/Maths/math.vector'
import { Sculpt, tau } from './sculpt'
import { joint } from './staff'

export const angle = (seat: number) => ((seat - 0.5) * tau) / 6
export const pos = (seat: number, r: number, h: number) =>
  new V(Math.sin(angle(seat)) * r, h, Math.cos(angle(seat)) * r)
export const seatRadius = 5.52
const steel = 0x768586,
  leather = 0x303e3f,
  black = 0x121a1b,
  brass = 0xb89861
function stool() {
  const s = new Sculpt()
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5,
      x = 0.664 * Math.sin(a),
      z = 0.664 * Math.cos(a)
    s.tube(
      [
        [0, 0.254, 0],
        [x * 0.7, 0.203, z * 0.7],
        [x, 0.167, z],
      ],
      [0.08, 0.054, 0.042],
      steel,
      8,
    )
    s.oval(x, 0.102, z, 0.092, 0.095, 0.088, black, 8)
  }
  s.loft(
    [
      [0.136, 0.14, 0.14],
      [0.332, 0.139, 0.139],
      [0.385, 0.091, 0.091],
      [0.732, 0.09, 0.09],
      [0.788, 0.345, 0.35],
    ],
    steel,
  )
  s.block(0, 0.783, -0.018, 1.23, 0.122, 1.101, black, 0.065)
  s.block(0, 0.882, -0.014, 1.245, 0.19, 1.116, leather, 0.09)
  for (const x of [-0.556, 0.556]) {
    s.tube(
      [
        [x * 0.74, 0.77, 0.25],
        [x * 0.74, 1.059, 0.53],
        [x * 0.75, 1.52, 0.636],
      ],
      0.042,
      steel,
    )
    s.tube(
      [
        [x * 0.86, 0.767, -0.24],
        [x, 1.211, -0.27],
        [x, 1.25, 0.351],
      ],
      0.032,
      steel,
    )
    s.block(x, 1.257, 0.018, 0.127, 0.098, 0.728, 0x1c282a, 0.037)
    s.oval(x * 0.751, 1.55, 0.642, 0.037, 0.041, 0.032, brass, 8)
  }
  s.loft(
    [
      [1.111, 0.387, 0.055, 0.48, 0.6],
      [1.166, 0.558, 0.128, 0.478, 0.82],
      [1.326, 0.595, 0.145, 0.51, 0.8],
      [1.58, 0.596, 0.151, 0.556],
      [1.682, 0.562, 0.142, 0.574],
      [1.751, 0.483, 0.101, 0.578, 1.05],
      [1.76, 0.018, 0.015, 0.58],
    ],
    leather,
    20,
    0.023,
    0.49,
  )
  for (const k of [-1, 1])
    s.tube(
      [
        [0.54 * k, 1.183, 0.533],
        [0.589 * k, 1.51, 0.589],
        [0.568 * k, 1.664, 0.59],
        [0.456 * k, 1.743, 0.613],
        [0, 1.768, 0.63],
      ],
      0.012,
      0x77847a,
      5,
    )
  s.block(0, 1.5, 0.708, 0.276, 0.082, 0.01, brass)
  s.block(0, 1.503, 0.715, 0.19, 0.021, 0.008, black)
  return s
}
// A translucent pool of ambient occlusion sits just under the table and stool feet.
function floorShadows(scene: Scene) {
  const ground = CreateGround('contact shadows', { width: 16, height: 16 }, scene)
  const mat = new StandardMaterial('floor occlusion', scene)
  const tex = new DynamicTexture('occlusion atlas', 1024, scene, false)
  const c = tex.getContext() as CanvasRenderingContext2D
  const shade = (x: number, z: number, r: number, opacity: number) => {
    const grad = c.createRadialGradient(x, z, 0, x, z, r)
    grad.addColorStop(0, 'rgba(0,6,8,' + opacity + ')')
    grad.addColorStop(0.55, 'rgba(0,6,8,' + opacity * 0.72 + ')')
    grad.addColorStop(1, 'rgba(0,6,8,0)')
    c.fillStyle = grad
    c.fillRect(x - r, z - r, 2 * r, 2 * r)
  }
  c.translate(512, 512)
  c.scale(64, 64)
  shade(0.18, -0.25, 6.58, 0.98)
  shade(0, 0, 5.52, 1)
  for (let i = 0; i < 6; i++) {
    const p = pos(i, seatRadius, 0)
    shade(p.x, -p.z, 1.21, 0.97)
    shade(p.x + 0.16, -p.z + 0.19, 1.55, 0.64)
    shade(p.x * 0.88, -p.z * 0.88 + 0.1, 1.13, 0.88)
  }
  tex.hasAlpha = true
  tex.update()
  mat.diffuseTexture = tex
  mat.disableLighting = true
  mat.emissiveColor = new Color3(0.003, 0.009, 0.013)
  mat.useAlphaFromDiffuseTexture = true
  ground.material = mat
  ground.isPickable = false
}
function chart() {
  const m = new Sculpt()
  m.block(0, 0.018, 0, 0.544, 0.03, 0.71, 0x694327)
  m.block(0, 0.041, 0, 0.5, 0.015, 0.66, 0xe8d8b1)
  m.block(-0.095, 0.053, -0.22, 0.191, 0.008, 0.044, 0x9f4334)
  m.block(0, 0.061, -0.32, 0.222, 0.032, 0.082, steel)
  for (let j = 0; j < 9; j++)
    m.block(-0.024, 0.053, -0.131 + j * 0.046, 0.27 + m.rand() * 0.14, 0.005, 0.011, 0x75695a)
  m.tube(
    [
      [0.195, 0.068, 0.247],
      [0.119, 0.074, 0.051],
      [0.064, 0.076, -0.123],
    ],
    [0.008, 0.018, 0.021],
    0x254864,
    6,
  )
  return m
}
function coffee() {
  const m = new Sculpt()
  m.loft(
    [
      [0, 0.096, 0.096],
      [0.27, 0.133, 0.133],
      [0.28, 0.137, 0.137],
      [0.289, 0.135, 0.135],
      [0.289, 0.122, 0.122],
      [0.239, 0.115, 0.115],
    ],
    0xe2d4b3,
  )
  m.loft(
    [
      [0.089, 0.112, 0.112],
      [0.131, 0.118, 0.118],
    ],
    0x8e3828,
  )
  m.loft(
    [
      [0.242, 0.117, 0.117],
      [0.242, 0, 0],
    ],
    0x281812,
  )
  return m
}
function vial() {
  const m = new Sculpt()
  m.loft(
    [
      [0, 0.079, 0.079],
      [0.017, 0.087, 0.087],
      [0.196, 0.087, 0.087],
      [0.213, 0.059, 0.059],
      [0.22, 0.061, 0.061],
    ],
    0x9a4916,
  )
  m.loft(
    [
      [0.05, 0.088, 0.088],
      [0.157, 0.088, 0.088],
    ],
    0xe4d8b5,
  )
  m.loft(
    [
      [0.211, 0.093, 0.093],
      [0.27, 0.093, 0.093],
      [0.274, 0, 0],
    ],
    0xbebaa6,
  )
  m.loft(
    [
      [0.115, 0.089, 0.089],
      [0.14, 0.089, 0.089],
    ],
    0xb1331e,
  )
  return m
}
export function theatre(scene: Scene, mat: StandardMaterial) {
  const room = joint(null, 'operating room', 0, 0, 0, scene)
  floorShadows(scene)
  const table = new Sculpt()
  table.loft(
    [
      [0.04, 2.93, 2.93],
      [0.11, 2.95, 2.95],
      [0.24, 2.66, 2.66],
      [0.25, 1.46, 1.46],
      [1.016, 1.456, 1.456],
      [1.12, 4.326, 4.326],
      [1.274, 4.416, 4.416],
    ],
    0x19292b,
    88,
  )
  table.loft(
    [
      [1.184, 4.62, 4.62],
      [1.205, 4.724, 4.724],
      [1.256, 4.772, 4.772],
      [1.418, 4.776, 4.776],
      [1.47, 4.749, 4.749],
      [1.489, 4.68, 4.68],
    ],
    0x37484a,
    112,
  )
  table.loft(
    [
      [1.273, 4.785, 4.785],
      [1.311, 4.785, 4.785],
    ],
    brass,
    112,
  )
  table.loft(
    [
      [1.399, 4.78, 4.78],
      [1.427, 4.78, 4.78],
    ],
    black,
    112,
  )
  for (let i = 0; i < 72; i++) {
    const a = (tau * i) / 72
    table.oval(Math.sin(a) * 4.777, 1.355, Math.cos(a) * 4.777, 0.021, 0.021, 0.021, steel, 5)
  }
  table.attach('industrial steel pedestal', room, mat)
  const top = CreateDisc('worn leather', { radius: 4.7, tessellation: 112 }, scene)
  top.rotation.x = Math.PI / 2
  top.position.y = 1.49
  top.receiveShadows = true
  const surface = new StandardMaterial('hide', scene)
  const hide = new Texture('/leather.webp', scene)
  hide.uScale = hide.vScale = 0.985
  hide.uOffset = hide.vOffset = 0.0075
  surface.diffuseTexture = hide
  surface.specularColor = Color3.FromHexString('#193031')
  surface.specularPower = 32
  surface.diffuseColor = new Color3(1.07, 1.22, 1.27)
  top.material = surface
  for (let i = 0; i < 6; i++) {
    const chair = stool().attach('vinyl swivel chair', room, mat)
    chair.position.copyFrom(pos(i, seatRadius, 0))
    chair.rotation.y = angle(i)
  }
  for (const [kind, a, r, turn] of [
    [chart, 0.99, 4.05, 0.15],
    [chart, 3.34, 3.96, -0.52],
    [chart, -1.05, 4.03, -0.36],
    [coffee, 2.01, 4.17, 0],
    [coffee, -2.87, 4, 0],
    [coffee, -0.88, 4.167, 0],
    [vial, 2.99, 4.15, 0],
    [vial, 2.91, 4.07, 0],
    [vial, -1.99, 4.07, 0],
  ] as const) {
    const prop = kind().attach('shift supplies', room, mat)
    prop.position.set(r * Math.sin(a), 1.5, r * Math.cos(a))
    prop.rotation.y = turn + a
  }
  const indicator = CreateTorus(
    'attending marker',
    { diameter: 1.74, thickness: 0.037, tessellation: 48 },
    scene,
  )
  const lamp = new StandardMaterial('indicator light', scene)
  lamp.disableLighting = true
  lamp.emissiveColor = Color3.FromHexString('#ffc659')
  indicator.material = lamp
  return indicator
}
