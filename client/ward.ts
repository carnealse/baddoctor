import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Camera } from '@babylonjs/core/Cameras/camera'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { Vector3 as V } from '@babylonjs/core/Maths/math.vector'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color'
import { TransformNode as Node } from '@babylonjs/core/Meshes/transformNode'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator'
import { Sculpt, tau } from './sculpt'
import { doctor, joint } from './staff'
import { angle, pos, seatRadius, theatre } from './theatre'
import type { Snapshot, Move } from '../server/rules'

const C = (s: string) => Color3.FromHexString(s)
type Actor = ReturnType<typeof doctor> & {
  id: number
  base: Node
  card: Node
  queue: Move[]
  time: number
  origin?: V
}

export class Ward {
  private e: Engine
  private scene: Scene
  private cam: FreeCamera
  private observer: ResizeObserver
  private actors = new Map<number, Actor>()
  private seen = -1
  private lastFrame = 0
  private dirty = true
  private light: Node
  private surfaces: StandardMaterial
  private cloth: StandardMaterial
  private shadows?: ShadowGenerator
  private warm: DirectionalLight
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(private canvas: HTMLCanvasElement) {
    this.e = new Engine(canvas, true, {
      alpha: true,
      preserveDrawingBuffer: false,
      stencil: false,
      powerPreference: 'high-performance',
    })
    const s = (this.scene = new Scene(this.e))
    // Transparent clear reveals the static theatre behind the live game objects.
    s.clearColor = new Color4(0, 0, 0, 0)
    this.cam = new FreeCamera('ortho', new V(0, 15.65, -16), s)
    this.cam.setTarget(new V(0, 1.65, 0))
    this.cam.mode = Camera.ORTHOGRAPHIC_CAMERA
    const sky = new HemisphericLight('bounce', new V(0, 1, -0.2), s)
    sky.diffuse = C('#a3bbcd')
    sky.groundColor = C('#3b464e')
    sky.intensity = 0.64
    sky.specular = Color3.Black()
    const key = new DirectionalLight('surgical lamp', new V(0.37, -1, 0.35), s)
    key.position = new V(-4.44, 12, -4.2)
    key.diffuse = C('#fff3d8')
    key.specular = C('#f6e6cb')
    key.intensity = 0.86
    const cold = new DirectionalLight('window', new V(0.71, -0.26, -0.89), s)
    cold.diffuse = C('#49c6ef')
    cold.specular = C('#4596be')
    cold.intensity = 0.74
    this.warm = new DirectionalLight('exit', new V(-1, -0.08, -0.32), s)
    this.warm.diffuse = C('#ff6339')
    this.warm.specular = C('#e24915')
    this.warm.intensity = 0.7
    this.cloth = new StandardMaterial('skin and fabric', s)
    this.cloth.specularColor = C('#191b20')
    this.cloth.emissiveColor = C('#080808')
    this.cloth.specularPower = 30
    this.cloth.backFaceCulling = false
    this.cloth.diffuseTexture = new Texture('/fabric.png', s, false, false)
    this.surfaces = new StandardMaterial('vinyl and metal', s)
    this.surfaces.specularColor = C('#475352')
    this.surfaces.specularPower = 49
    this.light = theatre(s, this.surfaces)
    if (this.e.getCaps().depthTextureExtension) {
      key.shadowMinZ = 2
      key.shadowMaxZ = 25
      key.shadowFrustumSize = 15
      const shadows = (this.shadows = new ShadowGenerator(innerWidth < 640 ? 512 : 1024, key))
      shadows.usePercentageCloserFiltering = true
      shadows.filteringQuality = ShadowGenerator.QUALITY_LOW
      shadows.bias = 0.00115
      shadows.normalBias = 0.018
      shadows.setDarkness(0.49)
      for (const mesh of s.meshes) if (mesh.material === this.surfaces) shadows.addShadowCaster(mesh, false)
    }
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(canvas)
    this.resize()
    this.e.runRenderLoop(this.frame)
  }
  private resize = () => {
    this.dirty = true
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (!w || !h) return
    this.e.setHardwareScalingLevel(Math.max(0.62, 1 / Math.max(1.25, devicePixelRatio), w / 2200))
    this.e.resize()
    const height = Math.max(10, (h / w) * (innerWidth <= 560 ? 12.5 : 13.51))
    this.cam.orthoTop = height / 2
    this.cam.orthoBottom = -height / 2
    this.cam.orthoRight = ((height / 2) * w) / h
    this.cam.orthoLeft = ((-height / 2) * w) / h
    for (const a of this.actors.values()) a.origin = undefined
  }
  // Project the actual deck button into the orthographic scene, in front of the table.
  private deckOrigin(source: Move['source']) {
    const button = source !== 'center' && document.querySelector('#hud .deck.' + source)
    if (!button) return new V(0, 1.43, 0)
    const deck = button.getBoundingClientRect()
    const room = this.canvas.getBoundingClientRect()
    const x = (deck.left + deck.width / 2 - room.left) / room.width
    const y = (deck.top + deck.height / 2 - room.top) / room.height
    return V.TransformCoordinates(
      new V((2 * x - 1) * this.cam.orthoRight!, (1 - 2 * y) * this.cam.orthoTop!, 8),
      this.cam.getWorldMatrix(),
    )
  }
  private actor(seat: number, id: number): Actor {
    const base = joint(null, 'doctor ' + seat, 0, 0, 0, this.scene)
    base.position.copyFrom(pos(seat, seatRadius, 0))
    base.rotation.y = angle(seat) + Math.PI
    const rig = doctor(base, id, this.cloth)
    for (const part of base.getChildMeshes()) this.shadows?.addShadowCaster(part, false)
    const card = joint(null, 'card', 0, 0, 0, this.scene)
    const art = new Sculpt()
    art.block(0, 0, 0, 0.524, 0.037, 0.732, 0xf4e8cd)
    art.block(0, 0.021, 0, 0.469, 0.014, 0.663, 0xb22e1c)
    art.block(0, 0.03, 0, 0.056, 0.008, 0.241, 0xffedce)
    art.block(0, 0.03, 0, 0.234, 0.008, 0.056, 0xffedce)
    art.attach('card back', card, this.cloth)
    card.setEnabled(false)
    return { id, base, card, ...rig, queue: [], time: 0 }
  }
  update(r: Snapshot) {
    this.dirty = true
    for (const [seat, a] of this.actors) {
      if (r.players.some((p) => p.seat === seat && p.avatar === a.id)) continue
      for (const part of a.base.getChildMeshes()) this.shadows?.removeShadowCaster(part, false)
      a.base.dispose()
      a.card.dispose()
      this.actors.delete(seat)
    }
    for (const p of r.players) {
      if (!this.actors.has(p.seat)) this.actors.set(p.seat, this.actor(p.seat, p.avatar))
    }
    this.light.position.copyFrom(pos(r.judge, seatRadius, 0.06))
    this.light.setEnabled(r.phase !== 'lobby')
    for (const m of r.anim) {
      if (m.n > this.seen && (this.seen >= 0 || (r.round === 1 && r.phase === 'flip')))
        this.actors.get(m.seat)?.queue.push(m)
    }
    this.seen = r.anim.at(-1)?.n ?? 0
  }
  private frame = () => {
    if (document.hidden) return
    const now = performance.now()
    const moving = [...this.actors.values()].some((a) => a.queue.length)
    if (now - this.lastFrame < (moving ? 24 : 70)) return
    this.lastFrame = now
    const reduced = this.reduced.matches
    if (reduced && !moving && !this.dirty) return
    this.warm.intensity = 0.66 + (reduced ? 0 : 0.074 * Math.sin(now * 0.0027))
    for (const [seat, a] of this.actors) {
      const m = a.queue[0]
      if (m && !a.time) a.time = now
      const t = m ? (reduced ? 1 : Math.min((now - a.time) / (m.type === 'win' ? 1250 : 835), 1)) : 0
      const u = Math.sin(t * Math.PI),
        win = m?.type === 'win',
        draw = m?.type === 'draw'
      const wave = Math.sin(t * tau * 1.6)
      const idle = reduced ? 0 : Math.sin(now * 0.00164 + seat * 1.74)
      // The drawing hand closes late. For a submission it starts at the table and follows through.
      const reach = win ? 0 : Math.sin(Math.PI * Math.pow(t, draw ? 1.65 : 0.68))
      a.body.position.y = 1.002 + 0.009 * idle + (win ? 0.147 * u : 0)
      a.body.rotation.x = 0.048 + (win ? -0.17 * u : 0.119 * reach)
      a.body.rotation.y = win ? 0.18 * u * wave : -0.106 * reach
      a.head.rotation.x = (seat < 2 ? -0.115 : 0.015) + 0.038 * idle + (win ? -0.267 * u : 0.124 * u)
      a.head.rotation.y =
        [-0.08, 0.08, -0.22, -0.2, 0.2, 0.22][seat] + 0.17 * idle + (draw ? -0.31 : 0.13) * u
      a.head.rotation.z = win ? 0.12 * u * wave : 0.019 * idle
      a.right.arm.rotation.x = win ? -1.54 * u : -0.55 * reach
      a.right.arm.rotation.y = win ? 0.54 * u : -0.073 - 0.25 * reach
      a.right.fore.rotation.x = win ? -0.99 * u : (draw ? -0.25 : 0.12) * reach - 0.107
      a.right.hand.rotation.x = win ? -0.24 * u : 0.061 + reach * 0.18
      a.right.hand.rotation.z = (draw ? -1 : 1) * 0.35 * reach
      a.left.arm.rotation.x = win ? -1.24 * u : -0.057 - 0.11 * reach
      a.left.arm.rotation.y = win ? -0.31 * u : 0.126
      a.left.fore.rotation.x = win ? -0.784 * u : -0.111 - 0.022 * idle
      a.left.fore.rotation.y = 0.093 + seat * 0.022
      if (m && !win) {
        a.card.setEnabled(true)
        const from = a.right.hand.computeWorldMatrix(true).getTranslation()
        const to = draw ? from : new V(0, 1.63, 0)
        const start = m.type === 'play' ? from : (a.origin ??= this.deckOrigin(m.source))
        const point = V.Lerp(start, to, t * t * (3 - 2 * t))
        point.y += u * 2.35
        point.z += u * 0.89
        a.card.position.copyFrom(point)
        a.card.scaling.setAll(0.85 + 0.47 * u)
        a.card.rotation.set(m.type === 'flip' ? tau * t : u * 0.58, t * 2, u * 0.424)
      }
      if (t === 1) {
        a.time = 0
        a.origin = undefined
        a.queue.shift()
        a.card.setEnabled(false)
      }
    }
    this.scene.render()
    if (this.scene.isReady()) this.dirty = moving
  }
  dispose() {
    this.observer.disconnect()
    this.e.stopRenderLoop()
    this.scene.dispose()
    this.e.dispose()
  }
}

// The picker and the game share the same meshes, joints and vertex colours.
export class Turntable {
  private engine: Engine
  private scene: Scene
  private material: StandardMaterial
  private pivot: Node
  private model?: ReturnType<typeof doctor>
  private camera: FreeCamera
  private observer: ResizeObserver
  private dragging?: number
  private last = 0
  private dirty = true
  private still = matchMedia('(prefers-reduced-motion: reduce)')
  constructor(
    private canvas: HTMLCanvasElement,
    id: number,
  ) {
    const e = (this.engine = new Engine(canvas, true, { alpha: true, stencil: false }))
    const scene = (this.scene = new Scene(e))
    scene.clearColor = new Color4(0, 0, 0, 0)
    const camera = (this.camera = new FreeCamera('staff camera', new V(0, 2.5, 6), scene))
    camera.setTarget(new V(0, 2.24, 0.22))
    camera.mode = Camera.ORTHOGRAPHIC_CAMERA
    const fill = new HemisphericLight('softbox', new V(0, 0.85, 0.55), scene)
    fill.diffuse = C('#eeefff')
    fill.groundColor = C('#948a83')
    fill.intensity = 0.45
    fill.specular = Color3.Black()
    const light = (name: string, x: number, y: number, z: number, rgb: string, strength: number) => {
      const l = new DirectionalLight(name, new V(x, y, z), scene)
      l.diffuse = C(rgb)
      l.specular = C(rgb)
      l.intensity = strength
    }
    light('key', -0.56, -0.78, -0.84, '#fff0d9', 0.78)
    light('window', -0.9, -0.22, 0.57, '#30c9f6', 1.13)
    light('tungsten', 0.87, -0.2, 0.68, '#ff934e', 0.95)
    this.material = new StandardMaterial('tailoring', scene)
    this.material.specularColor = C('#252027')
    this.material.specularPower = 30
    this.material.backFaceCulling = false
    this.material.diffuseTexture = new Texture('/fabric.png', scene, false, false)
    this.pivot = joint(null, 'turntable', 0, 0, 0.22, scene)
    this.setDoctor(id)
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(canvas)
    this.resize()
    canvas.onpointerdown = (event) => {
      canvas.setPointerCapture(event.pointerId)
      this.dragging = event.clientX
    }
    canvas.onpointermove = (event) => {
      if (this.dragging === undefined) return
      this.dirty = true
      this.pivot.rotation.y -= ((event.clientX - this.dragging) * 5) / canvas.clientWidth
      this.dragging = event.clientX
    }
    canvas.onlostpointercapture = () => {
      this.dragging = undefined
    }
    canvas.onkeydown = (event) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        this.dirty = true
        this.pivot.rotation.y += event.key === 'ArrowRight' ? -0.26 : 0.26
        event.preventDefault()
      }
    }
    e.runRenderLoop(() => {
      const t = performance.now()
      if (document.hidden || t - this.last < (this.dragging === undefined ? 42 : 14)) return
      this.last = t
      if (this.still.matches && !this.dirty) return
      if (this.model && !this.still.matches) {
        this.model.head.rotation.y = 0.055 * Math.sin(0.0012 * t)
        this.model.head.rotation.x = 0.012 + 0.018 * Math.sin(0.0017 * t)
        this.model.body.position.y = 1 + 0.006 * Math.sin(0.002 * t)
      }
      scene.render()
      if (scene.isReady()) this.dirty = false
    })
  }
  setDoctor(id: number) {
    this.dirty = true
    for (const child of this.pivot.getChildren()) child.dispose()
    const base = joint(this.pivot, 'staff model', 0, 0, -0.22)
    this.pivot.rotation.y = id === 9 ? -0.61 : -0.25
    this.model = doctor(base, id, this.material)
    this.model.body.position.y = 1
    this.model.left.arm.rotation.y = 0.12
    this.model.right.arm.rotation.y = -0.12
  }
  private resize = () => {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (!w || !h) return
    this.engine.setHardwareScalingLevel(1 / Math.min(2, Math.max(1.45, devicePixelRatio)))
    this.engine.resize()
    this.dirty = true
    const half = Math.max(0.88, (0.82 * h) / w)
    this.camera.orthoTop = half
    this.camera.orthoBottom = -half
    this.camera.orthoLeft = (-half * w) / h
    this.camera.orthoRight = (half * w) / h
  }
  dispose() {
    this.observer.disconnect()
    this.engine.stopRenderLoop()
    this.scene.dispose()
    this.engine.dispose()
  }
}
