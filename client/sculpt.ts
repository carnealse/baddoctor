// Small lofts, tubes, and cloth panels are combined per bone to keep draw calls low.
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Vector3 as V } from '@babylonjs/core/Maths/math.vector'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Material } from '@babylonjs/core/Materials/material'

export const tau = 2 * Math.PI
type Point = [number, number, number]
type Profile = [y: number, rx: number, rz: number, z?: number, light?: number, x?: number]
const bend = (x: number, p: number) => Math.sign(x) * Math.pow(Math.abs(x), p)
export class Sculpt {
  private xyz: number[] = []
  private tris: number[] = []
  private uv: number[] = []
  private rgb: number[] = []
  private seed = 3441
  // An open cloth panel or a closed surface. Payload carries its local occlusion.
  surface(
    cols: number,
    rows: number,
    color: number,
    point: (u: number, v: number, i: number, j: number) => [number, number, number, number?],
    closed = false,
    reverse = false,
  ) {
    const offset = this.xyz.length / 3
    const stride = closed ? cols : cols + 1
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i < stride; i++) {
        const [x, y, z, t = 1] = point(i / cols, j / rows, i, j)
        this.vertex(x, y, z, color, t)
        if (!j || (i === cols && !closed)) continue
        const a = offset + (j - 1) * stride + i,
          b = offset + (j - 1) * stride + ((i + 1) % stride)
        if (reverse) this.tris.push(a, b, a + stride, b, b + stride, a + stride)
        else this.tris.push(a, a + stride, b, b, a + stride, b + stride)
      }
  }
  // Cardinal spline with a separate radius at every knot.
  curve(points: [number, number, number, number][], color: number, n = 9, steps = 4, tone = 1) {
    const path: Point[] = [],
      radii: number[] = []
    for (let k = 0; k < points.length - 1; k++) {
      const a = points[Math.max(0, k - 1)],
        b = points[k],
        c = points[k + 1],
        d = points[Math.min(k + 2, points.length - 1)]
      for (let i = 0; i < steps; i++) {
        const t = i / steps
        const at = (p: number) =>
          b[p] +
          0.5 *
            t *
            (c[p] -
              a[p] +
              t * (2 * a[p] - 5 * b[p] + 4 * c[p] - d[p] + t * (3 * (b[p] - c[p]) + d[p] - a[p])))
        path.push([at(0), at(1), at(2)])
        radii.push(Math.max(0.0001, at(3)))
      }
    }
    const [x, y, z, r] = points.at(-1)!
    path.push([x, y, z])
    radii.push(r)
    this.tube(path, radii, color, n, tone)
  }
  rand() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  private vertex(x: number, y: number, z: number, color: number, tone: number) {
    this.xyz.push(x, y, z)
    // Planar cloth coordinates in joint space, with a diagonal wrap over the sleeve.
    const plaid = color === 0xe7a239
    const cloth = plaid || color === 0xdaccb7 || color === 0xd9dbd0 || color === 0x342e2b
    if (cloth) this.uv.push((plaid ? 0.75 : 0.25) + 0.304 * (x + 0.26 * z), 0.32 + 0.339 * (y - 0.705 * z))
    else this.uv.push(0.25, 0.02)
    const k = tone / 255
    this.rgb.push((color >> 16) * k, ((color >> 8) & 255) * k, (color & 255) * k, 1)
  }
  private strip(start: number, n: number) {
    for (let j = 0; j < n; j++) {
      const a = start + j,
        b = start + ((j + 1) % n)
      this.tris.push(a, a + n, b, b, a + n, b + n)
    }
  }
  loft(rows: Profile[], color: number, n = 16, wrinkles = 0, power = 1) {
    const phase = this.rand() * tau
    for (const [i, [y, rx, rz, z = 0, t = 1, x = 0]] of rows.entries()) {
      const base = this.xyz.length / 3
      for (let j = 0; j < n; j++) {
        const a = (j * tau) / n
        const fold =
          wrinkles *
          (0.5 * Math.cos(a * 7 + y * 8) +
            0.4 * Math.sin(a * 4 - y * 11 + phase) +
            0.26 * (this.rand() - 0.5))
        const k = 1 + fold
        this.vertex(
          x + rx * k * bend(Math.sin(a), power),
          y + fold * 0.13,
          z + rz * k * bend(Math.cos(a), power),
          color,
          t * (1 + fold * 1.65),
        )
      }
      if (i) this.strip(base - n, n)
    }
  }
  oval(x: number, y: number, z: number, w: number, h: number, d: number, c: number, n = 12, light = 1) {
    const rings: Profile[] = []
    const bands = n > 10 ? 7 : 5
    for (let i = 0; i <= bands; i++) {
      const a = (i / bands - 0.5) * Math.PI
      rings.push([
        y + h * Math.sin(a),
        w * Math.cos(a),
        d * Math.cos(a),
        z,
        light * (0.87 + 0.13 * Math.sin(a)),
        x,
      ])
    }
    this.loft(rings, c, n)
  }
  block(x: number, y: number, z: number, w: number, h: number, d: number, c: number, e = 0.018) {
    const a = w / 2,
      b = h / 2,
      f = d / 2
    e = Math.min(a * 0.45, b * 0.8, f * 0.45, e)
    this.loft(
      [
        [y - b, 0, 0, z, 0.57, x],
        [y - b, a - e, f - e, z, 0.66, x],
        [y - b + e, a, f, z, 0.79, x],
        [y + b - e, a, f, z, 0.96, x],
        [y + b, a - e, f - e, z, 1.06, x],
        [y + b, 0, 0, z, 1, x],
      ],
      c,
      12,
      0,
      0.12,
    )
  }
  // Sweep a variable-radius tube along its tangent, retaining the previous normal.
  tube(path: Point[], radius: number | number[], color: number, n = 7, tone = 1) {
    let side = V.Right()
    for (let i = 0; i < path.length; i++) {
      const center = V.FromArray(path[i])
      const axis = V.FromArray(path[Math.min(i + 1, path.length - 1)])
        .subtract(V.FromArray(path[Math.max(i - 1, 0)]))
        .normalize()
      if (Math.abs(V.Dot(side, axis)) > 0.98) side = Math.abs(axis.y) > 0.9 ? V.Forward() : V.Up()
      const front = V.Cross(side, axis).normalize()
      side = V.Cross(axis, front).normalize()
      const r = typeof radius === 'number' ? radius : radius[i]
      const start = this.xyz.length / 3
      for (let j = 0; j < n; j++) {
        const a = (tau * j) / n
        const p = center.add(side.scale(r * Math.sin(a))).add(front.scale(r * Math.cos(a)))
        this.vertex(p.x, p.y, p.z, color, tone)
      }
      if (i) this.strip(start - n, n)
    }
  }
  patch(points: Point[], color: number, tone = 1) {
    const start = this.xyz.length / 3
    for (const [x, y, z] of points) this.vertex(x, y, z, color, tone)
    const a = V.FromArray(points[0]),
      b = V.FromArray(points[1]),
      c = V.FromArray(points[2])
    const flip = V.Cross(b.subtract(a), c.subtract(a)).z > 0
    for (let j = 1; j < points.length - 1; j++) {
      if (flip) this.tris.push(start, start + j + 1, start + j)
      else this.tris.push(start, start + j, start + j + 1)
    }
  }
  attach(name: string, parent: TransformNode, mat: Material) {
    const mesh = new Mesh(name, parent.getScene())
    const v = new VertexData(),
      normals: number[] = []
    VertexData.ComputeNormals(this.xyz, this.tris, normals)
    v.positions = this.xyz
    v.normals = normals
    v.indices = this.tris
    v.colors = this.rgb
    v.uvs = this.uv
    v.applyToMesh(mesh)
    mesh.parent = parent
    mesh.material = mat
    mesh.isPickable = false
    mesh.receiveShadows = true
    return mesh
  }
}
