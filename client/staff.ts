import { nightHead, accessories, features } from './night'
import { Sculpt, tau } from './sculpt'
import { TransformNode as Node } from '@babylonjs/core/Meshes/transformNode'
import type { Material } from '@babylonjs/core/Materials/material'
import type { Scene } from '@babylonjs/core/scene'

export function joint(parent: Node | null, name: string, x = 0, y = 0, z = 0, scene?: Scene) {
  const bone = new Node(name, scene || parent!.getScene())
  bone.position.set(x, y, z)
  bone.parent = parent
  return bone
}
const skinTone = [
  0xd6956e, 0xf1b590, 0x895139, 0xdd9770, 0x96563f, 0xc08665, 0x232333, 0x91af75, 0xc9b1b1, 0x2b2428,
  0xd88b5a,
]
const shirt = [
  0x902c23, 0x156378, 0x3b9886, 0x206e8d, 0x6f426e, 0x2a3439, 0x201f28, 0x184534, 0x53172a, 0x221b1c,
  0x18a9a0,
]
const hairTone = [
  0xb7bab4, 0xb83a19, 0x261e1d, 0x4b3122, 0x632842, 0x161c1d, 0x131517, 0x212817, 0x191621, 0x1c1c20,
  0x60311d,
]
const dark = 0x171919,
  steel = 0xb1b6ae,
  ivory = 0xe3e1cd,
  brass = 0xcb9753
function portrait(id: number) {
  if (id >= 6) return nightHead(id, skinTone[id], hairTone[id])
  const m = new Sculpt(),
    skin = skinTone[id],
    hair = hairTone[id],
    female = id === 1 || id === 4
  features(m, id, skin, id === 0 ? 0x736559 : hair)
  for (const s of [-1, 1]) {
    if (id === 0 || female || id === 5) {
      const tint = id === 4 ? brass : dark
      if (id === 5) m.oval(s * 0.101, -0.008, 0.249, 0.106, 0.066, 0.038, 0x0d1010)
      const rim: [number, number, number][] = []
      for (let j = 0; j <= 18; j++) {
        const a = (j * tau) / 18
        rim.push([
          s * (0.102 + 0.091 * Math.cos(a)),
          -0.014 + 0.065 * Math.sin(a) + (id === 1 ? 0.036 * Math.cos(a) : 0),
          0.274 - 0.036 * Math.cos(a),
        ])
      }
      m.tube(rim, id === 1 || id === 5 ? 0.014 : 0.009, tint, 5)
      m.tube(
        [
          [0, 0, 0.284],
          [s * 0.035, 0.01, 0.286],
        ],
        0.012,
        tint,
      )
      m.tube(
        [
          [s * 0.19, 0.01, 0.24],
          [s * 0.237, 0.009, 0.015],
          [s * 0.245, -0.035, -0.063],
        ],
        0.011,
        tint,
      )
    }
    if (id === 0 || id === 2 || id === 3) {
      m.curve(
        [
          [0, -0.126, 0.279, 0.011],
          [s * 0.061, -0.119, 0.268, 0.017],
          [s * 0.118, -0.113, 0.238, 0.009],
          [s * 0.142, -0.145, 0.214, 0.002],
        ],
        hair,
        10,
      )
      m.curve(
        [
          [s * 0.214, -0.05, 0.04, 0.014],
          [s * 0.188, -0.162, 0.113, 0.023],
          [s * 0.125, -0.237, 0.167, 0.034],
          [0, -0.277, 0.223, 0.036],
        ],
        id === 0 ? 0x988c80 : hair,
        10,
      )
    }
  }
  if (id === 2 || id === 5) {
    const y = id === 5 ? 0 : -0.16
    m.loft(
      [
        [-0.336 + y, 0.06, 0.05, 0.109, 0.54],
        [-0.296 + y, 0.176, 0.181, 0.087, 0.71],
        [-0.201 + y, 0.221, 0.255, 0.059, 0.9],
        [-0.128 + y, 0.233, 0.304, 0.028, 1],
        [-0.064 + y, 0.224, 0.256, 0.067, 1.1],
      ],
      id === 2 ? 0x7ebcac : 0x20272b,
      16,
      0.073,
      0.83,
    )
    for (const s of [-1, 1])
      m.tube(
        [
          [0.17 * s, -0.109 + y, 0.244],
          [0.253 * s, -0.027, 0.014],
          [0.233 * s, -0.105, -0.06],
        ],
        0.009,
        ivory,
        5,
      )
    if (id === 5) {
      m.oval(0, -0.14, 0.342, 0.112, 0.045, 0.012, ivory)
      for (let i = -3; i <= 3; i++) m.oval(i * 0.024, -0.195, 0.319, 0.01, 0.044, 0.012, ivory, 6)
      m.oval(0, -0.125, 0.352, 0.026, 0.028, 0.012, dark, 6)
    }
  }
  if (id !== 2) {
    m.oval(0, 0.083, -0.094, 0.242, 0.254, 0.223, hair, 16)
    for (let i = 0; i < 26; i++) {
      const a = 0.96 + (i * 4.37) / 25
      m.tube(
        [
          [0.159 * Math.sin(a), 0.22, 0.19 * Math.cos(a)],
          [0.235 * Math.sin(a), 0.071, 0.273 * Math.cos(a)],
          [0.238 * Math.sin(a + 0.13), -0.04, 0.273 * Math.cos(a + 0.13)],
          [0.212 * Math.sin(a + 0.24), -0.16 - m.rand() * 0.092, 0.218 * Math.cos(a + 0.24)],
        ],
        [0.038, 0.044, 0.03, 0.001],
        hair,
        6,
        0.55 + m.rand() * 0.44,
      )
    }
  }
  if (id === 0 || id === 1) {
    // Swept locks and pinned bun.
    m.oval(0, 0.222, -0.029, 0.263, 0.164, 0.266, hair, 17)
    for (let i = 0; i < 38; i++) {
      const a = (tau * i) / 38,
        x = Math.sin(a),
        z = Math.cos(a),
        k = m.rand()
      m.curve(
        [
          [0.22 * x, 0.099 + 0.05 * z, 0.229 * z, 0.012],
          [0.244 * x, 0.228, 0.277 * z - 0.02, 0.043],
          [0.182 * x + 0.052, 0.319 + 0.072 * k, 0.229 * z - 0.088, 0.042],
          [0.117 * x + 0.061, 0.33, 0.124 * z - 0.181, 0.037],
          [id === 0 ? 0.32 * x : 0.025, 0.225 + 0.17 * k, 0.199 * z - 0.19, 0.001],
        ],
        hair,
        8,
        4,
        0.68 + 0.42 * k,
      )
    }
    if (id === 1) {
      m.oval(-0.027, 0.318, -0.237, 0.198, 0.178, 0.165, hair, 15)
      for (let j = 0; j < 12; j++) {
        const a = (tau * j) / 12
        m.oval(
          0.134 * Math.sin(a) - 0.025,
          0.353,
          0.117 * Math.cos(a) - 0.235,
          0.074,
          0.132,
          0.066,
          hair,
          8,
          0.68 + 0.55 * m.rand(),
        )
      }
    }
  }
  if (id === 4) {
    for (let j = 0; j < 94; j++) {
      const a = j * 2.4,
        t = (j / 93) * 1.37 - 0.37,
        k = Math.sqrt(1 - t * t),
        r = 0.064 + m.rand() * 0.054
      m.oval(
        0.276 * k * Math.cos(a),
        0.16 + 0.249 * t,
        0.268 * k * Math.sin(a) - 0.054,
        r,
        r,
        r,
        hair,
        7,
        0.57 + 0.8 * m.rand(),
      )
    }
  }
  if (id === 3 || id === 5) {
    const cap = id === 3 ? 0x308492 : 0x172329
    m.loft(
      [
        [0.072, 0.244, 0.277],
        [0.092, 0.261, 0.295],
        [0.121, 0.25, 0.275],
        [0.192, 0.29, 0.317, -0.014],
        [0.3, 0.253, 0.276, -0.042],
        [0.349, 0.17, 0.17, -0.034],
        [0.357, 0, 0],
      ],
      cap,
      22,
      0.043,
      0.85,
    )
    for (const s of [-1, 1])
      m.tube(
        [
          [0, 0.1, -0.264],
          [s * 0.074, 0.045, -0.312],
          [s * 0.083, -0.149, -0.287],
          [s * 0.125, -0.229, -0.295],
        ],
        0.024,
        cap,
        6,
      )
  }
  if (id === 0 || id === 5) {
    m.loft(
      [
        [0.089, 0.273, 0.303],
        [0.148, 0.28, 0.315],
      ],
      dark,
      22,
    )
    m.oval(0.029, 0.193, 0.317, 0.142, 0.141, 0.029, 0x394246, 18)
    m.oval(0.029, 0.193, 0.328, 0.126, 0.126, 0.028, steel, 18, 1.3)
    m.oval(0.029, 0.193, 0.356, 0.031, 0.031, 0.011, dark, 10)
  }
  return m
}
function uniform(id: number, coat: number, scrubs: boolean) {
  const m = new Sculpt()
  const under = shirt[id]
  m.loft(
    [
      [-0.16, 0.32, 0.235, 0, 0.46],
      [0.038, 0.423, 0.323, 0, 0.64],
      [0.13, 0.408, 0.297, 0, 0.75],
      [0.163, 0.435, 0.29, 0.008, 0.81],
      [0.23, 0.389, 0.269, 0.02, 0.73],
      [0.276, 0.406, 0.27, 0.028, 0.94],
      [0.368, 0.36, 0.255, 0.031, 0.87],
      [0.5, 0.361, 0.248, 0.056],
      [0.708, 0.407, 0.27, 0.087],
      [0.832, 0.439, 0.262, 0.104],
      [1.001, 0.49, 0.242, 0.108],
      [1.065, 0.453, 0.22, 0.114],
      [1.123, 0.261, 0.207, 0.134, 0.89],
      [1.172, 0.185, 0.154, 0.139, 0.52],
      [1.174, 0, 0, 0.134, 0.6],
    ],
    coat,
    28,
    0.049,
    0.88,
  )
  m.loft(
    [
      [1.028, 0.183, 0.154, 0.137, 0.47],
      [1.216, 0.154, 0.159, 0.197, 0.73],
      [1.354, 0.16, 0.156, 0.225, 0.65],
    ],
    skinTone[id],
    15,
  )
  // Inset shirt, neckline and folded lapels follow the chest instead of intersecting it.
  const panel = [
    [0.52, 0.008, 0.344],
    [0.661, 0.067, 0.378],
    [0.82, 0.126, 0.399],
    [0.934, 0.163, 0.393],
    [1.035, 0.188, 0.378],
    [1.101, 0.193, 0.366],
    [1.148, 0.153, 0.344],
  ]
  m.surface(14, panel.length - 1, under, (u, t, i, j) => {
    const [y, w, z] = panel[j],
      k = 2 * u - 1
    return [k * w, y, z - 0.032 * k * k, 0.84 + 0.12 * Math.cos(k * 8 + 0.4)]
  })
  if (id !== 6 && id !== 9 && id !== 8) {
    m.surface(12, 4, skinTone[id], (u, v) => {
      const k = u * 2 - 1
      return [k * 0.114 * v, 1.01 + v * 0.146, 0.396 - 0.043 * v - 0.011 * k * k * v, 0.8 - 0.16 * v]
    })
  }
  for (const s of [-1, 1]) {
    if (!scrubs) {
      const edge = [
        [0.512, 0.006, 0.01, 0.346],
        [0.655, 0.05, 0.119, 0.384],
        [0.805, 0.105, 0.235, 0.403],
        [0.913, 0.135, 0.297, 0.397],
        [0.974, 0.152, 0.233, 0.391],
        [1.043, 0.159, 0.312, 0.381],
        [1.12, 0.149, 0.24, 0.37],
        [1.165, 0.145, 0.186, 0.335],
      ]
      m.surface(
        8,
        edge.length - 1,
        coat,
        (u, v, i, j) => {
          const [y, start, end, z] = edge[j]
          return [
            s * (start + u * (end - start)),
            y,
            z - 0.059 * u * u + 0.01 * Math.sin(u * 3),
            1.02 + 0.06 * Math.sin(u * 3) - 0.08 * u,
          ]
        },
        false,
        s < 0,
      )
      m.tube(
        edge.map(([y, start, end, z]) => [s * end, y, z - 0.056]),
        0.006,
        coat,
        7,
        0.64,
      )
      m.tube(
        edge.map(([y, start, end, z]) => [s * start, y, z + 0.001]),
        0.005,
        coat,
        7,
        1.07,
      )
      m.tube(
        [
          [s * 0.161, 1.149, 0.226],
          [s * 0.167, 1.176, 0.025],
          [s * 0.115, 1.142, -0.058],
          [0, 1.127, -0.074],
        ],
        0.043,
        coat,
        8,
        0.99,
      )
    }
    if (id < 6) {
      m.curve(
        [
          [s * 0.179, 1.151, 0.143, 0.023],
          [s * 0.221, 1.123, 0.324, 0.03],
          [s * 0.249, 0.99, 0.378, 0.026],
          [s * 0.215, 0.797, 0.402, 0.021],
          [s * 0.102, 0.668, 0.39, 0.014],
        ],

        dark,
      )
      m.oval(s * 0.105, 0.671, 0.371, 0.021, 0.024, 0.018, steel)
      m.tube(
        [
          [s * 0.197, 1.148, 0.132],
          [s * 0.153, 1.16, -0.024],
          [0, 1.177, -0.073],
        ],
        0.023,
        dark,
      )
    }
    // Shoulder seams and folds on the backs of the coats.
    m.tube(
      [
        [s * 0.44, 0.955, 0.006],
        [s * 0.304, 1.012, -0.096],
        [s * 0.147, 1.043, -0.132],
        [0, 1.031, -0.137],
      ],
      0.009,
      coat,
      5,
      0.63,
    )
    m.tube(
      [
        [s * 0.36, 0.79, -0.049],
        [s * 0.29, 0.636, -0.117],
        [s * 0.191, 0.433, -0.192],
        [s * 0.204, 0.275, -0.239],
      ],
      [0.035, 0.026, 0.015, 0.004],
      coat,
      5,
      0.89,
    )
  }
  if (id < 6) {
    m.tube(
      [
        [0.105, 0.668, 0.36],
        [0.155, 0.55, 0.357],
        [0.24, 0.618, 0.335],
      ],
      0.025,
      dark,
    )
    m.oval(0.249, 0.612, 0.332, 0.061, 0.06, 0.02, steel, 12)
  } else {
    const tube = id === 10 ? brass : id === 9 ? 0x8a5338 : dark
    m.curve(
      [
        [0.244, 0.79, 0.399, 0.019],
        [0.215, 0.708, 0.414, 0.019],
        [0.154, 0.664, 0.401, 0.017],
        [0.16, 0.606, 0.39, 0.017],
        [0.224, 0.575, 0.39, 0.017],
      ],
      tube,
    )
    m.oval(0.234, 0.586, 0.395, 0.068, 0.068, 0.027, tube, 20)
    m.oval(0.234, 0.586, 0.416, 0.055, 0.055, 0.017, id === 9 ? brass : steel, 20)
    m.oval(0.234, 0.586, 0.43, 0.033, 0.033, 0.009, dark, 16)
    for (const k of [-1, 1])
      m.curve(
        [
          [-0.246, 0.79, 0.398, 0.012],
          [-0.241 + k * 0.063, 0.736, 0.405, 0.009],
          [-0.241 + k * 0.076, 0.633, 0.397, 0.009],
          [-0.241 + k * 0.044, 0.59, 0.399, 0.014],
        ],
        steel,
      )
  }
  m.block(-0.221, 0.747, 0.354, 0.166, 0.108, 0.022, ivory, 0.004)
  m.block(-0.221, 0.779, 0.37, 0.165, 0.028, 0.01, under, 0.003)
  m.block(-0.227, 0.735, 0.369, 0.103, 0.011, 0.016, dark, 0.004)
  m.block(-0.24, 0.708, 0.369, 0.071, 0.007, 0.013, dark, 0.003)
  for (let i = 0; i < 4; i++) m.oval(0.015, 0.173 + 0.12 * i, 0.324, 0.015, 0.018, 0.014, steel, 6)
  // Collar seam and upper welt pocket on the back-facing seats.
  for (const s of [-1, 1]) {
    m.curve(
      [
        [s * 0.439, 1.023, 0.006, 0.002],
        [s * 0.332, 1.024, -0.086, 0.006],
        [s * 0.23, 1.063, -0.116, 0.005],
        [s * 0.092, 1.071, -0.124, 0.003],
      ],
      coat,
      7,
      3,
      0.78,
    )
  }
  m.curve(
    [
      [0, 1.012, -0.143, 0.004],
      [0, 0.83, -0.167, 0.006],
      [0, 0.7, -0.19, 0.005],
      [0, 0.475, -0.206, 0.004],
    ],
    coat,
    6,
    3,
    0.78,
  )
  accessories(m, id, coat)
  return m
}
declare const STAFF_AO: string[]
function applyLight(base: Node, id: number) {
  if (typeof STAFF_AO === 'undefined') return
  const baked = atob(STAFF_AO[id])
  let ptr = 0
  for (const mesh of base.getChildMeshes()) {
    if (mesh.name === 'seated legs') continue
    const colors = mesh.getVerticesData('color')!
    for (let i = 0; i < colors.length; i += 4) {
      const shade = baked.charCodeAt(ptr++) / 255
      colors[i] *= shade
      colors[i + 1] *= shade
      colors[i + 2] *= shade
    }
    mesh.setVerticesData('color', colors)
  }
}
export function doctor(base: Node, id: number, mat: Material) {
  const scrubs = id === 2 || id === 3,
    coat = scrubs
      ? shirt[id]
      : id === 5
        ? 0x3a4548
        : id === 9
          ? 0x342e2b
          : id === 10
            ? 0xe7a239
            : id >= 6
              ? 0xdaccb7
              : 0xd9dbd0
  const body = joint(base, 'spine', 0, 0.975, 0),
    head = joint(body, 'neck', 0, 1.509, 0.253)
  head.scaling.setAll(1.045)
  const stocky = id === 2 || id === 0 || id === 10
  body.scaling.set(stocky ? 1.08 : id === 7 ? 0.925 : 0.99, id === 1 || id === 4 || id === 7 ? 0.969 : 1, 1)
  portrait(id).attach('face', head, mat)
  uniform(id, coat, scrubs).attach('coat and stethoscope', body, mat)
  const legs = new Sculpt()
  const arms = []
  for (const s of [-1, 1]) {
    const legColor = scrubs ? shirt[id] : id === 10 ? 0x533b30 : id >= 6 ? 0x24212b : 0x243142
    legs.tube(
      [
        [0.21 * s, 1.008, -0.22],
        [0.217 * s, 1.019, 0.106],
        [0.25 * s, 0.975, 0.74],
        [0.257 * s, 0.93, 0.915],
        [0.272 * s, 0.75, 0.929],
        [0.264 * s, 0.416, 0.886],
        [0.291 * s, 0.241, 0.866],
        [0.291 * s, 0.174, 0.885],
      ],
      [0.164, 0.217, 0.175, 0.171, 0.139, 0.133, 0.14, 0.121],
      legColor,
      14,
      0.75,
    )
    legs.oval(s * 0.285, 0.131, 1.013, 0.159, 0.128, 0.303, 0x141e21)
    legs.oval(s * 0.285, 0.064, 1.031, 0.165, 0.052, 0.315, 0x475459)
    const arm = joint(body, 'shoulder', s * 0.434, 0.981, 0.086)
    arm.scaling.set(0.91, 1, 0.95)
    const fore = joint(arm, 'elbow', s * 0.114, -0.496, 0.386)
    const hand = joint(fore, 'palm', s * -0.181, 0.056, 0.715)
    const upper = new Sculpt(),
      lower = new Sculpt(),
      palm = new Sculpt()
    const foreColor = scrubs ? skinTone[id] : coat
    upper.loft(
      [
        [-0.575, 0.11, 0.112, 0.361, 0.62, s * 0.114],
        [-0.521, 0.155, 0.16, 0.352, 0.76, s * 0.119],
        [-0.46, 0.162, 0.166, 0.311, 0.76, s * 0.132],
        [-0.413, 0.178, 0.172, 0.289, 0.97, s * 0.143],
        [-0.37, 0.16, 0.187, 0.245, 0.85, s * 0.132],
        [-0.269, 0.172, 0.208, 0.174, 0.92, s * 0.11],
        [-0.22, 0.184, 0.189, 0.146, 0.91, s * 0.103],
        [-0.145, 0.169, 0.189, 0.088, 1, s * 0.065],
        [-0.028, 0.167, 0.189, 0.036, 1, s * 0.03],
        [0.071, 0.139, 0.156, 0, 1.03, 0],
        [0.117, 0.102, 0.118, 0.004, 1.04, -s * 0.028],
        [0.128, 0, 0, 0, 1, -s * 0.035],
      ],
      coat,
      16,
      0.032,
    )
    if (id === 10) {
      lower.oval(-s * 0.15, 0.052, 0.566, 0.117, 0.113, 0.052, brass, 15)
      if (s === 1) {
        lower.oval(-0.155, 0.161, 0.558, 0.082, 0.03, 0.081, brass, 18)
        lower.oval(-0.155, 0.181, 0.558, 0.061, 0.019, 0.061, 0x163a40, 16)
      }
      palm.oval(0.025 * s, 0.027, 0.177, 0.036, 0.024, 0.034, brass)
    }
    // Darts and folds at the shoulder and elbow.
    upper.curve(
      [
        [0, 0.108, -0.074, 0.002],
        [s * 0.085, 0.081, 0.072, 0.006],
        [s * 0.113, 0.012, 0.172, 0.006],
        [s * 0.122, -0.087, 0.225, 0.001],
      ],
      coat,
      6,
      3,
      0.7,
    )
    upper.curve(
      [
        [s * 0.001, -0.319, 0.288, 0.002],
        [s * 0.094, -0.327, 0.391, 0.012],
        [s * 0.19, -0.353, 0.408, 0.01],
        [s * 0.27, -0.404, 0.33, 0.002],
      ],
      coat,
      7,
      3,
      0.83,
    )
    upper.curve(
      [
        [s * 0.03, -0.238, 0.339, 0.001],
        [s * 0.135, -0.246, 0.356, 0.009],
        [s * 0.231, -0.27, 0.309, 0.001],
      ],
      coat,
      7,
      3,
      0.91,
    )
    upper.attach('sleeve', arm, mat)
    lower.tube(
      [
        [0, 0, -0.087],
        [0, 0.006, 0.023],
        [-s * 0.034, 0.025, 0.22],
        [-s * 0.066, 0.037, 0.263],
        [-s * 0.074, 0.038, 0.319],
        [-s * 0.122, 0.038, 0.497],
        [-s * 0.162, 0.041, 0.594],
        [-s * 0.179, 0.043, 0.677],
        [-s * 0.18, 0.04, 0.712],
      ],
      [0.122, 0.154, 0.146, 0.135, 0.143, 0.11, 0.091, 0.086, 0.068],
      foreColor,
      13,
    )
    const glove =
      id >= 6
        ? [0xdac6a1, 0x91af75, 0xb1868e, 0x3c231b, 0xce8056][id - 6]
        : id === 5
          ? 0x223238
          : id === 2 || id === 4
            ? 0x73bcb3
            : 0x69a9b6
    lower.tube(
      [
        [-0.152 * s, 0.04, 0.565],
        [-0.157 * s, 0.044, 0.579],
        [-0.161 * s, 0.045, 0.601],
        [-0.179 * s, 0.05, 0.681],
      ],
      [0.107, 0.112, 0.099, 0.085],
      glove,
      13,
    )
    palm.oval(0, 0, 0.047, 0.106, 0.057, 0.151, glove)
    for (let k = 0; k < 4; k++) {
      const x = s * (k - 1.5) * 0.049,
        length = [0.282, 0.298, 0.274, 0.238][k]
      palm.tube(
        [
          [x * 0.77, 0.006, 0.071],
          [x, 0.005, 0.174],
          [x * 1.18, -0.013, length - 0.043],
          [x * 1.16, -0.048, length],
        ],
        [0.032, 0.027, 0.025, 0.016],
        glove,
        7,
        1 - k * 0.035,
      )
    }
    palm.tube(
      [
        [0, 0.009, 0.013],
        [-s * 0.094, -0.007, 0.089],
        [-s * 0.135, -0.041, 0.168],
        [-s * 0.131, -0.056, 0.19],
      ],
      [0.047, 0.041, 0.033, 0.021],
      glove,
    )
    for (let k = 0; k < 4; k++) {
      const l = [0.282, 0.298, 0.274, 0.238][k],
        x = s * (k - 1.5) * 0.049
      palm.oval(x * 1.16, -0.048, l, 0.016, 0.016, 0.016, glove, 8)
    }
    if (id === 6)
      for (let k = 0; k < 4; k++) palm.oval(s * (k - 1.5) * 0.05, 0.012, 0.177, 0.031, 0.028, 0.039, glove, 8)
    lower.attach('forearm', fore, mat)
    palm.attach('glove', hand, mat)
    arms.push({ arm, fore, hand })
  }
  legs.attach('seated legs', base, mat)
  applyLight(base, id)
  return { body, head, left: arms[0], right: arms[1] }
}
