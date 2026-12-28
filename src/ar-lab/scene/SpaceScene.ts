import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { World } from '../config/quests'
import { RoomCamera, type View } from './RoomCamera'
import { contact, createToy, disposeTree, loadModel, Stardust } from './toys'

interface Toy {
  id: string
  root: T.Group
  shadow: T.Sprite
  label: HTMLButtonElement
  base: T.Vector3
  radius: number
  bounce: number
  extent: number
  screen: T.Vector3
}
interface Options {
  canvas: HTMLCanvasElement
  video: HTMLVideoElement
  overlay: HTMLElement
  bounds: HTMLElement
  world: World
  select: (id: string) => void
  miss: () => void
  change: (view: View, message?: string) => void
  moved: (changed: boolean) => void
}

const distance = 12
const twoPi = 2 * Math.PI
export class SpaceScene {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private bodies = new T.Group()
  private camera = new T.PerspectiveCamera(33,1,.02,80)
  private controls: OrbitControls
  private dust = new Stardust()
  private raycaster = new T.Raycaster()
  private pointer = new T.Vector2()
  private projected = new T.Vector3()
  private center = new T.Vector3()
  private targets: Toy[] = []
  private observer: ResizeObserver
  private handlers = new AbortController()
  private motion = matchMedia('(prefers-reduced-motion: reduce)')
  private press?: {x:number,y:number,id:number,last:number,hit?:string,drag:boolean}
  private moved = false
  private time = 0
  private previous = 0
  private w = 1
  private h = 1
  private view: View = 'table'
  private hovered = ''
  private dirty = true
  readonly room: RoomCamera
  paused = false
  freezeMotion = false

  constructor(private opts: Options) {
    const {canvas, video, overlay, bounds} = opts
    this.renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true, powerPreference:'low-power'})
    this.renderer.setClearColor(0,0)
    this.camera.position.z = distance
    const orbit = this.controls = new OrbitControls(this.camera,canvas)
    orbit.enablePan = false
    orbit.enableDamping = true
    orbit.dampingFactor = .105
    orbit.rotateSpeed = .48
    orbit.minDistance = distance*.68
    orbit.maxDistance = distance*1.38
    orbit.minPolarAngle = 1.12
    orbit.maxPolarAngle = 2.02
    orbit.maxAzimuthAngle = .83
    orbit.minAzimuthAngle = -.83
    orbit.saveState()
    const sky = new T.HemisphereLight(0xfffaff,0xffeae9,1.84)
    const key = new T.DirectionalLight(0xfff7df,2.07)
    key.position.set(-4,6,4)
    const rim = new T.DirectionalLight(0xffeddb,2.56)
    rim.position.set(3,3,-4)
    this.scene.add(sky,key,rim,this.bodies,this.dust.mesh)
    this.room = new RoomCamera(this.renderer,this.camera,video,overlay,this.setView,
      (origin,yaw) => {
        this.bodies.position.copy(origin)
        this.bodies.rotation.y = yaw
        this.bodies.visible = true
        opts.change('xr','Look around. Tap a planet or its name.')
      })
    const {signal} = this.handlers
    canvas.addEventListener('pointerdown', this.down, {signal})
    canvas.addEventListener('pointermove', this.move, {signal})
    canvas.addEventListener('pointerup', this.up, {signal})
    canvas.addEventListener('pointercancel', this.cancel, {signal})
    canvas.addEventListener('lostpointercapture', this.cancel, {signal})
    canvas.addEventListener('pointerleave', () => { this.hovered = '' }, {signal})
    window.addEventListener('blur', this.cancel, {signal})
    this.observer = new ResizeObserver(this.layout)
    this.observer.observe(bounds)
    this.observer.observe(canvas)
    this.layout()
    this.renderer.setAnimationLoop(this.tick)
  }

  display(ids: string[]) {
    const keep = new Set(ids)
    for (const toy of this.targets) {
      if (keep.has(toy.id)) continue
      this.bodies.remove(toy.root, toy.shadow)
      disposeTree(toy.root)
      disposeTree(toy.shadow)
      toy.label.remove()
    }
    this.targets = ids.map(id => this.targets.find(toy => toy.id === id) ?? this.add(id))
    this.layout()
  }

  private add(id: string): Toy {
    const {world,bounds,select} = this.opts
    const friend = world.friends[id]
    const root = createToy(friend,id)
    const shadow = contact(friend.style === 'sun' ? '#ce802f' : '#735467')
    const label = document.createElement('button')
    label.className = 'planet-label'
    label.type = 'button'
    label.dataset.friend = id
    const text = document.createElement('span')
    text.textContent = friend.name
    text.style.setProperty('--color',friend.color)
    label.append(text)
    label.onclick = () => select(id)
    bounds.append(label)
    this.bodies.add(root,shadow)
    if (friend.model) {
      void loadModel(friend.model).then(model => {
        if (!root.parent || this.handlers.signal.aborted) return disposeTree(model)
        disposeTree(root)
        root.clear().add(model)
      }).catch(() => console.warn('Using procedural model for',friend.name))
    }
    return {id,root,shadow,label,base:new T.Vector3(),screen:new T.Vector3(),radius:1,bounce:2,
      extent: friend.style === 'sun' ? 1.27 : friend.style === 'rings' ? 1.15 : 1}
  }

  private setView = (view: View, message?: string) => {
    this.cancel()
    this.hovered = ''
    this.view = view
    this.controls.enabled = view === 'table'
    this.bodies.position.set(0,0,0)
    this.bodies.rotation.y = 0
    this.bodies.visible = view !== 'xr'
    if (view === 'table') this.reset()
    this.layout()
    this.opts.change(view,message)
  }

  reset() {
    this.controls.enableDamping = false
    this.controls.reset()
    this.controls.update()
    this.controls.reset()
    this.controls.enableDamping = true
    this.moved = false
    this.opts.moved(false)
  }

  private layout = () => {
    this.dirty = true
    const {canvas,bounds} = this.opts
    const area = bounds.getBoundingClientRect()
    const w = this.w = canvas.clientWidth, h = this.h = canvas.clientHeight
    if (!w || !h) return
    if (!this.renderer.xr.isPresenting) {
      this.renderer.setPixelRatio(Math.min(devicePixelRatio,2))
      this.renderer.setSize(w,h,false)
      this.camera.aspect = w/h
      this.camera.fov = this.view === 'table' ? 33 : Math.min(82,Math.max(48,40*h/w))
      this.camera.updateProjectionMatrix()
    }
    const fixed = this.view === 'webcam'
    const depth = fixed ? 2.1 : distance
    const unit = 2 * depth * Math.tan(this.camera.fov*Math.PI/360) / h
    const n = this.targets.length
    const small = n <= 3, portrait = area.width < 640 && area.height > area.width*.7
    const cols = small ? n : w < 700 && area.height/w > .72 ? 3 : Math.ceil(n/2)
    const rows = Math.ceil(n/cols)
    const bw = Math.min(area.width*.94, small ? area.height*3.1 : area.height*2.74, 1440)
    const rh = area.height/rows
    bounds.classList.toggle('many', !small)
    this.targets.forEach((toy,i) => {
      const row = Math.floor(i/cols)
      const count = Math.min(cols,n-row*cols)
      const x = (i%cols-(count-1)/2) * bw/cols
      const {style} = this.opts.world.friends[toy.id]
      if (this.view === 'table' || fixed) {
        let px = x, py = rh * (row+.5) - Math.min(25,rh*.24)
        let radius = Math.min(bw/cols*.32, (rh-48)*.41)
        if (small) {
          radius = Math.min(bw/cols*.365, (area.height-72)*.36, 169)
          py = (area.height-54) * (i === 1 ? .51 : .46)
          if (portrait && n === 3) {
            px = (i-1)*area.width*.264
            py = (area.height-52) * (i===1 ? .235 : .72)
            radius = Math.min(area.width*.19, (area.height-54)*.203)
          }
        }
        radius *= style === 'sun' ? .81 : style === 'rings' ? .68 : toy.id === 'mars' ? .78 : 1
        toy.radius = Math.max(radius, small ? 27 : 18) * unit
        // A stationary webcam must show every choice without turning the computer.
        toy.base.set(px*unit, (h/2-area.top-py)*unit, fixed ? -depth : 0)
      } else if (this.view === 'camera') {
        const angle = (i-(n-1)/2) * (small ? .67 : .48)
        toy.base.set(2.1*Math.sin(angle),.12*Math.sin(2*angle),-2.1*Math.cos(angle))
        toy.radius = (small ? .36 : .27) * (style === 'rings' ? .72 : 1) * (h < 600 ? .77 : 1)
      } else {
        const angle = (i-(n-1)/2) * (small ? .59 : .365)
        toy.base.set(Math.sin(angle)*1.24, .64+.095*Math.cos(i*2),1.24*(1-Math.cos(angle)))
        toy.radius = (small ? .17 : .125) * (style === 'rings' ? .72 : 1)
      }
    })
  }

  stepAround(direction: number) {
    if (this.view !== 'camera') return
    const forward = this.camera.getWorldDirection(new T.Vector3())
    const angle = Math.atan2(forward.x, -forward.z)
    const angles = this.targets.map(({base}) => Math.atan2(base.x,-base.z))
    const nearest = angles.reduce((best,a,i) => Math.cos(a-angle) > Math.cos(angles[best]-angle) ? i : best,0)
    this.room.recenter(angles[(nearest+direction+angles.length)%angles.length])
  }

  pick(clientX: number, clientY: number) {
    if (!this.bodies.visible) return
    const box = this.opts.canvas.getBoundingClientRect()
    const x = (clientX-box.left)*this.w/box.width, y = (clientY-box.top)*this.h/box.height
    this.pointer.set(2*x/this.w-1,1-2*y/this.h)
    this.raycaster.setFromCamera(this.pointer,this.camera)
    const hits = this.raycaster.intersectObjects(this.targets.map(toy=>toy.root),true)
    for (const hit of hits) {
      if (hit.object instanceof T.Sprite) continue
      let root = hit.object
      while (root.parent && root.parent !== this.bodies) root = root.parent
      return this.targets.find(toy => toy.root === root)?.id
    }
    // Give small or moving objects a forgiving edge, while preserving true mesh
    // hits (including rings and rays) when two targets are close together.
    let nearest: string | undefined, best = Infinity
    for (const {screen,id} of this.targets) {
      if (screen.z <= 0) continue
      const d = Math.hypot(x-screen.x,y-screen.y)
      if (d <= Math.max(28,screen.z+9) && d < best) { best = d; nearest = id }
    }
    return nearest
  }

  private down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0) return this.cancel()
    this.press = {x:e.clientX,y:e.clientY,last:e.clientX,id:e.pointerId,drag:false,hit:this.pick(e.clientX,e.clientY)}
    this.opts.canvas.setPointerCapture(e.pointerId)
  }
  private cancel = () => { this.press = undefined }
  private move = (e: PointerEvent) => {
    if (this.press?.id === e.pointerId) {
      const p = this.press
      if (Math.hypot(e.clientX-p.x,e.clientY-p.y) > 12) p.drag = true
      if (p.drag && this.view === 'camera') {
        this.room.pan((e.clientX-p.last)*.004)
        p.last = e.clientX
      }
    }
    if (!this.press && e.pointerType === 'mouse') {
      this.hovered = this.pick(e.clientX,e.clientY) ?? ''
      this.opts.canvas.style.cursor = this.hovered ? 'pointer' : this.view === 'webcam' ? 'default' : 'grab'
    }
  }
  private up = (e: PointerEvent) => {
    const press = this.press
    this.cancel()
    if (press?.id === e.pointerId && !press.drag && Math.hypot(e.clientX-press.x,e.clientY-press.y)<=12) {
      const id = press.hit ?? this.pick(e.clientX,e.clientY)
      if (id) this.opts.select(id)
      else if (this.bodies.visible && this.view !== 'table') this.opts.miss()
    }
  }

  bounce(id: string, success: boolean) {
    const toy = this.targets.find(t => t.id === id)
    if (!toy || this.motion.matches) return
    toy.bounce = success ? 0 : .52
    if (success) this.dust.start(toy.root.getWorldPosition(this.center),toy.radius,this.camera)
  }

  private tick = (ms: number, frame?: XRFrame) => {
    const dt = this.freezeMotion ? 0 : Math.max(0,Math.min((ms-this.previous)/1000,.05))
    this.previous = ms
    if (this.paused && !frame && !this.dirty) return
    this.dirty = false
    const motion = !this.motion.matches
    if (motion) this.time += dt
    if (this.view === 'table') {
      this.controls.update()
      if (!this.moved && (Math.abs(this.camera.position.x)+Math.abs(this.camera.position.y)>.1 ||
        Math.abs(this.camera.position.z-distance)>.05)) {
        this.moved = true
        this.opts.moved(true)
      }
    }
    this.room.update(frame)
    this.camera.updateMatrixWorld()
    const table = this.view === 'table'
    this.targets.forEach((toy,i) => {
      const {root,label,shadow,base,radius,extent} = toy
      const phase = this.time*.84 + i*twoPi/3
      toy.bounce += dt
      const t = toy.bounce
      const bounce = t<1 ? Math.sin(t*12)*.28*(1-t)**2 : 0
      const focus = this.hovered === toy.id || document.activeElement === label
      const float = motion ? Math.sin(phase)*.03 : 0
      root.position.copy(base)
      root.position.y += float*radius
      root.scale.setScalar(radius*(1+bounce+(focus && motion ? .035 : 0)))
      root.getWorldPosition(this.center)
      root.lookAt(this.camera.position)
      root.rotateY(motion ? Math.sin(phase*.61)*.092 : 0)
      root.rotateZ((i%3-1)*-.062 + (motion ? Math.cos(phase*.68)*.034 : 0))
      shadow.visible = table
      shadow.position.copy(base)
      shadow.position.y -= radius*(extent+.16)
      shadow.scale.set(radius*1.98,radius*.237,1)
      shadow.material.opacity = .22-float
      const z = table ? this.center.distanceTo(this.camera.position) :
        -this.projected.copy(this.center).applyMatrix4(this.camera.matrixWorldInverse).z
      const r = radius*this.h*.5*this.camera.projectionMatrix.elements[5]/Math.max(.01,z)
      const p = this.projected.copy(this.center).project(this.camera)
      const x = (p.x+1)*.5*this.w, centerY = (1-p.y)*.5*this.h
      toy.screen.set(x,centerY,p.z>=-1 && p.z<=1 ? r : 0)
      const y = centerY + r*extent + (table ? r*.18-3 : 0)
      const hide = !this.bodies.visible || p.z>1 || p.z<0 || x<24 || x>this.w-24 || y<0 || y>this.h-24
      if (hide !== label.hidden) label.hidden = hide
      if (!hide) label.style.transform = 'translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translateX(-50%)'
    })
    this.dust.update(dt)
    this.renderer.render(this.scene,this.camera)
    if (import.meta.env.DEV) {
      const {render,memory} = this.renderer.info
      Object.assign(window,{__THREE_GAME_DIAGNOSTICS__:{view:this.view,
        pose:[...this.camera.position.toArray(),...this.camera.quaternion.toArray()],
        fov:this.camera.fov,tracked:this.room.tracked,renderer:{
        calls:render.calls,triangles:render.triangles,geometries:memory.geometries,textures:memory.textures,
        pixelRatio:this.renderer.getPixelRatio(),shadowLights:0,shadowMapSize:0,postPasses:0
      }}})
    }
  }

  dispose() {
    this.handlers.abort()
    this.observer.disconnect()
    this.renderer.setAnimationLoop(null)
    this.room.dispose()
    this.controls.dispose()
    this.targets.forEach(t => t.label.remove())
    disposeTree(this.scene)
    this.renderer.dispose()
  }
}
