import { mkdirSync, writeFileSync } from 'node:fs'

const int = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n)
  return b
}
const align = (buf, pad = 0) => Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4, pad)])
const block = (tag, bytes) => Buffer.concat([int(bytes.length), Buffer.from(tag), bytes])

// Preserve the game's transform hierarchy so each rigid part can be posed in Blender.
// Mirror the X axis to convert Babylon's left-handed scene into right-handed glTF.
export function exportDoctor(name, root, occlusion, fabric) {
  const nodes = [],
    meshes = [],
    accessors = [],
    bufferViews = [],
    parts = []
  let cursor = 0
  function add(data) {
    const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data.buffer)
    const idx = bufferViews.length
    bufferViews.push({ buffer: 0, byteLength: bytes.length, byteOffset: cursor })
    const part = align(bytes)
    parts.push(part)
    cursor += part.length
    return idx
  }
  function accessor(data, n, extra = {}) {
    const entry = {
      bufferView: add(data),
      componentType: data instanceof Uint16Array ? 5123 : 5126,
      count: data.length / n,
      type: ['', 'SCALAR', 'VEC2', 'VEC3', 'VEC4'][n],
      ...extra,
    }
    accessors.push(entry)
    return accessors.length - 1
  }
  const shades = Buffer.from(occlusion, 'base64'),
    starts = new Map()
  let ptr = 0
  for (const mesh of root.getChildMeshes()) {
    if (mesh.name === 'seated legs') continue
    starts.set(mesh, ptr)
    ptr += mesh.getTotalVertices()
  }
  if (ptr !== shades.length) throw Error('Vertex count mismatch')
  function part(node, side = '') {
    const id = nodes.length
    if (node.name === 'shoulder') side = node.position.x > 0 ? 'L' : 'R'
    const n = { name: node === root ? name : node.name + (side ? ' ' + side : '') }
    nodes.push(n)
    const [x, y, z] = node.position.asArray()
    n.translation = [-x, y, z]
    n.scale = node.scaling.asArray().map((s) => s * (node === root ? 0.46 : 1))
    if (node.getVerticesData) {
      const source = (k) => new Float32Array(node.getVerticesData(k))
      const p = source('position'),
        normal = source('normal'),
        cols = source('color'),
        uv = source('uv')
      const min = [Infinity, Infinity, Infinity],
        max = [-Infinity, -Infinity, -Infinity]
      for (let i = 0; i < p.length; i += 3) {
        p[i] *= -1
        normal[i] *= -1
        const len = Math.hypot(normal[i], normal[i + 1], normal[i + 2])
        if (!len) normal[i + 1] = 1
        for (let j = 0; j < 3; j++) {
          min[j] = Math.min(min[j], p[i + j])
          max[j] = Math.max(max[j], p[i + j])
          if (len) normal[i + j] /= len
        }
      }
      for (let i = 0; i < cols.length; i += 4) {
        const f = starts.has(node) ? shades[starts.get(node) + i / 4] / 255 : 1
        for (let j = 0; j < 3; j++) cols[i + j] = Math.pow(Math.min(1, Math.max(0, cols[i + j] * f)), 2.2)
      }
      const ids = node.getIndices()
      if (node.getTotalVertices() > 65535) throw Error('Mesh must be split before export')
      n.mesh = meshes.length
      meshes.push({
        name: n.name,
        primitives: [
          {
            attributes: {
              POSITION: accessor(p, 3, { min, max }),
              NORMAL: accessor(normal, 3),
              COLOR_0: accessor(cols, 4),
              TEXCOORD_0: accessor(uv, 2),
            },
            indices: accessor(Uint16Array.from(ids), 1),
            material: 0,
          },
        ],
      })
    }
    const children = node.getChildren()
    if (children.length) n.children = children.map((c) => part(c, side))
    return id
  }
  part(root)
  const png = add(fabric)
  const gltf = {
    asset: { version: '2.0', generator: 'Bad Doctor staff workshop' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes,
    accessors,
    materials: [
      {
        name: 'Wardrobe',
        doubleSided: true,
        pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.69 },
      },
    ],
    textures: [{ source: 0 }],
    images: [{ bufferView: png, mimeType: 'image/png' }],
    buffers: [{ byteLength: cursor }],
    bufferViews,
  }
  const json = block('JSON', align(Buffer.from(JSON.stringify(gltf)), 32))
  const bin = block('BIN\0', Buffer.concat(parts))
  mkdirSync('models', { recursive: true })
  const file = 'models/' + name.replace('. ', '-') + '.glb'
  writeFileSync(
    file,
    Buffer.concat([Buffer.from('glTF'), int(2), int(12 + json.length + bin.length), json, bin]),
  )
}
