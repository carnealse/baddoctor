// Small local fabric atlas. Right side holds a checked sport coat, left side linen.
import { deflateSync, crc32 } from 'node:zlib'
const u32 = (n) => {
  const data = Buffer.alloc(4)
  data.writeUInt32BE(n)
  return data
}
function chunk(type, src) {
  const body = Buffer.concat([Buffer.from(type), src])
  return Buffer.concat([u32(src.length), body, u32(crc32(body))])
}
export function clothMap() {
  const n = 1024,
    stride = n + 1,
    raw = Buffer.alloc(stride * n)
  let seed = 48293
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function band(n) {
    const p = n % 48
    if (p < 2) return 0.48
    if (p < 5) return 0.68
    if (p < 7) return 0.94
    if (p < 9) return 0.68
    if (p === 24) return 0.84
    if (p === 27) return 0.76
    return 1
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * stride + 1 + x
      const twill = Math.sin((x + y) * 1.53) * 0.022 + Math.sin(x * 3.14) * 0.016
      const mottling =
        0.028 * Math.sin(x * 0.056 + y * 0.029) * Math.sin(y * 0.069) +
        0.023 * Math.cos(x * 0.011 - y * 0.027)
      const check = x >= 512 ? band(x) * band(y) : 1
      const v = (0.942 + 0.124 * (rnd() - 0.5) + twill + mottling) * check
      raw[i] = Math.min(255, Math.round(255 * v))
      if (y < 52 || y > 971) raw[i] = 255
    }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 0, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
