// Bake soft contact shading into each joint's vertex colors, once at build time.
// The hemisphere is sampled by software depth maps. Runtime needs no AO pass.
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { doctor, joint } from './client/staff'
import { doctors } from './shared'

function bake(pos: number[], norm: number[], tris: number[]) {
  const size = 392,
    zoom = size / 3.3,
    count = pos.length / 3
  const x = new Float32Array(count),
    y = x.slice(),
    z = x.slice(),
    light = x.slice(),
    weight = x.slice()
  const depth = new Float32Array(size * size)
  const samples = 52
  for (let i = 0; i < samples; i++) {
    const a = i * 2.399963,
      b = 1 - (2 * i + 1) / samples,
      c = Math.sqrt(1 - b * b)
    const sn = Math.sin(a),
      cs = Math.cos(a)
    depth.fill(-1e5)
    for (let p = 0, k = 0; p < count; p++, k += 3) {
      const u = pos[k],
        v = pos[k + 1] - 1.95,
        w = pos[k + 2] - 0.35
      x[p] = size / 2 + zoom * (u * cs - w * sn)
      y[p] = size / 2 + zoom * (v * c - b * (u * sn + w * cs))
      z[p] = v * b + c * (u * sn + w * cs)
    }
    for (let k = 0; k < tris.length; k += 3) {
      const p = tris[k],
        q = tris[k + 1],
        r = tris[k + 2]
      const ax = x[p],
        ay = y[p],
        az = z[p],
        bx = x[q] - ax,
        by = y[q] - ay,
        bz = z[q] - az
      const cx = x[r] - ax,
        cy = y[r] - ay,
        cz = z[r] - az,
        det = bx * cy - by * cx
      if (Math.abs(det) < 0.002) continue
      const xmin = Math.max(0, Math.ceil(Math.min(ax, x[q], x[r]))),
        xmax = Math.min(size - 1, Math.max(ax, x[q], x[r]))
      const ymin = Math.max(0, Math.ceil(Math.min(ay, y[q], y[r]))),
        ymax = Math.min(size - 1, Math.max(ay, y[q], y[r]))
      for (let j = ymin; j <= ymax; j++)
        for (let l = xmin; l <= xmax; l++) {
          const s = ((l - ax) * cy - (j - ay) * cx) / det,
            t = ((j - ay) * bx - (l - ax) * by) / det
          if (s < 0 || t < 0 || s + t > 1) continue
          const idx = j * size + l
          depth[idx] = Math.max(depth[idx], az + bz * s + cz * t)
        }
    }
    for (let p = 0, k = 0; p < count; p++, k += 3) {
      const d = norm[k + 1] * b + c * (norm[k] * sn + norm[k + 2] * cs)
      if (d <= 0) continue
      const w = d * (1 + 0.32 * b)
      weight[p] += w
      const dz = depth[Math.round(x[p]) + size * Math.round(y[p])] - z[p]
      if (dz > 0.008 / (d + 0.28)) light[p] += w * Math.min(1, 0.24 / dz)
    }
  }
  const data = Buffer.alloc(count)
  for (let i = 0; i < count; i++) data[i] = Math.round(255 * (1 - (0.61 * light[i]) / (weight[i] || 1)))
  return data.toString('base64')
}

export function lighting(emit?: (name: string, root: ReturnType<typeof joint>, ao: string) => void) {
  const e = new NullEngine(),
    scene = new Scene(e)
  const mat = new StandardMaterial('test', scene)
  const data = doctors.map((_, id) => {
    const root = joint(null, 'rest', 0, 0, 0, scene)
    const rig = doctor(root, id, mat)
    rig.body.position.y = 1
    const pos: number[] = [],
      norm: number[] = [],
      indices: number[] = []
    for (const mesh of root.getChildMeshes()) {
      if (mesh.name === 'seated legs') continue
      const m = mesh.computeWorldMatrix(true).m
      const p = mesh.getVerticesData('position')!,
        n = mesh.getVerticesData('normal')!
      const start = pos.length / 3
      for (let i = 0; i < p.length; i += 3)
        for (let k = 0; k < 3; k++) {
          pos.push(m[k] * p[i] + m[k + 4] * p[i + 1] + m[k + 8] * p[i + 2] + m[k + 12])
          norm.push(m[k] * n[i] + m[k + 4] * n[i + 1] + m[k + 8] * n[i + 2])
        }
      for (const v of mesh.getIndices()!) indices.push(start + v)
    }
    if (!pos.every(Number.isFinite) || !norm.every(Number.isFinite)) throw Error('Bad geometry ' + id)
    const ao = bake(pos, norm, indices)
    if (id >= 6) emit?.(doctors[id].name, root, ao)
    root.dispose()
    return ao
  })
  scene.dispose()
  e.dispose()
  return data
}
