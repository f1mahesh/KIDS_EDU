import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type {Pose} from './pose'
import type {Expression} from './tracking/worker'
import {createToy} from './avatars/toys'
import {MixamoRig} from './avatars/rig'

type Kind = 'robot' | 'dino'
const {clamp} = T.MathUtils
const up = new T.Vector3(0,1,0)
const axis = new T.Vector3()
const otherSide = [0,4,5,6,1,2,3,8,7,10,9,12,11,14,13,16,15,18,17,20,19,22,21,24,23,26,25,28,27,30,29,32,31]

function segment(node: T.Group, a: T.Vector3, b: T.Vector3, width: number) {
  node.position.copy(a)
  axis.subVectors(b,a)
  node.scale.set(width, Math.max(.05,axis.length()), width)
  node.quaternion.setFromUnitVectors(up,axis.normalize())
}

function release(root: T.Object3D) {
  const resources = new Set<T.BufferGeometry | T.Material | T.Texture | T.Skeleton>()
  root.traverse(node => {
    if (node instanceof T.SkinnedMesh) resources.add(node.skeleton)
    if (!(node instanceof T.Mesh || node instanceof T.Line || node instanceof T.Points)) return
    resources.add(node.geometry)
    for (const material of [node.material].flat()) {
      resources.add(material)
      for (const value of Object.values(material)) if (value instanceof T.Texture) resources.add(value)
    }
  })
  for (const resource of resources) {
    if (resource instanceof T.Texture && typeof ImageBitmap !== 'undefined' && resource.image instanceof ImageBitmap) {
      resource.image.close()
    }
    resource.dispose()
  }
  root.removeFromParent()
}

/** The model and camera use the same pixel units as the video. Depth affects
 * occlusion and joint angles, without projecting the hands off their targets. */
export class AvatarStage {
  private renderer: T.WebGLRenderer
  private camera = new T.OrthographicCamera()
  private scene = new T.Scene()
  private environment: T.WebGLRenderTarget
  private toys: Partial<Record<Kind, ReturnType<typeof createToy>>> = {}
  private custom?: MixamoRig
  private ticket = 0
  private disposed = false
  private last = -Infinity
  private points = Array.from({length:33},()=>new T.Vector3())
  private shoulder = new T.Vector3()
  private hip = new T.Vector3()
  private face = new T.Vector3()
  private headAngle = new T.Euler(0,0,0,'ZXY')
  private chestAngle = new T.Euler(0,0,0,'ZXY')

  constructor(canvas: HTMLCanvasElement) {
    const renderer = this.renderer = new T.WebGLRenderer({canvas,alpha:true, antialias:true,powerPreference:'low-power'})
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1))
    renderer.toneMapping = T.NeutralToneMapping
    const room = new RoomEnvironment()
    const pmrem = new T.PMREMGenerator(renderer)
    this.environment = pmrem.fromScene(room,.04,.1,100,{size:64})
    this.scene.environment = this.environment.texture
    this.scene.environmentIntensity = .64
    room.dispose()
    pmrem.dispose()
    const key = new T.DirectionalLight('#fff4db',2.2)
    key.position.set(-4,7,5)
    const rim = new T.DirectionalLight('#c8ecff',2.6)
    rim.position.set(4,3,-3)
    this.scene.add(key,rim,new T.HemisphereLight('#f2f9ff','#f5ceed',.92))
  }

  async load(file:File) {
    const ticket = ++this.ticket
    const rig = await MixamoRig.fromFile(file,release)
    if (this.disposed || this.ticket !== ticket) {
      release(rig.root)
      return
    }
    this.reset()
    this.custom = rig
    this.scene.add(rig.root)
  }

  reset() {
    this.ticket++
    if (this.custom) release(this.custom.root)
    this.custom = undefined
  }

  private resize(width:number,height:number) {
    const camera = this.camera
    if (width===camera.right && height===camera.top) return
    this.renderer.setSize(width,height,false)
    camera.left = camera.bottom = 0
    camera.top = height
    camera.right = width
    camera.position.z = Math.max(width,height)*3
    camera.far = camera.position.z*2
    camera.updateProjectionMatrix()
    this.last = -Infinity
  }

  render(kind:Kind, pose:Pose, width:number, height:number, timeSeconds:number,expression?:Expression) {
    if (this.disposed || !width || !height) return
    this.resize(width,height)
    if (pose.length < 33 || ![0,11,12,23,24].every(i=>Number.isFinite(pose[i]?.x+pose[i]?.y))) {
      this.last = -Infinity
      this.renderer.clear()
      return
    }
    const p = this.points, dt = timeSeconds-this.last
    const torsoDepth = ((pose[23].z + pose[24].z) || 0)/2
    // Keep the virtual shoulder pivots on the correct screen side for either camera.
    const swap = pose[11].x+pose[23].x>pose[12].x+pose[24].x
    // Trust the tracked silhouette first. Damp z noise and let hidden joints
    // drift towards their estimates rather than snapping on lost frames.
    for (let i=0;i<p.length;i++) {
      const src = pose[swap ? otherSide[i] : i]
      if (!src || !Number.isFinite(src.x+src.y)) continue
      const z = clamp(torsoDepth-(src.z || 0),-height,height)
      const alpha = dt>0 && dt<.25 ? 1-Math.exp(-dt*(src.visibility<.35?5:40)) : 1
      p[i].lerp(axis.set(src.x,height-src.y,z),alpha)
    }
    this.last = timeSeconds
    const hip = this.hip.addVectors(p[23],p[24]).multiplyScalar(.5)
    const shoulder = this.shoulder.addVectors(p[11],p[12]).multiplyScalar(.5)
    const distance = shoulder.distanceTo(hip)
    const scale = clamp(.62*p[11].distanceTo(p[12])+.38*distance*.8,1,Math.max(width,height)*.65)
    const roll = Math.atan2(hip.x-shoulder.x,shoulder.y-hip.y)
    const yaw = clamp((p[11].z-p[12].z)/scale,-.82,.82)
    this.chestAngle.set(clamp((shoulder.z-hip.z)/scale,-.55,.55), yaw,roll)
    const face = this.face.copy(p[0])
    if (pose[0].visibility<.3) {
      face.copy(shoulder).addScaledVector(axis.subVectors(shoulder,hip),.49)
    }
    const eyes = axis.addVectors(p[7],p[8]).multiplyScalar(.5)
    const gaze = clamp((face.x-eyes.x)*2.8/scale,-.85,.85)
    const tilt = clamp((p[8].y-p[7].y)*1.45/scale,-.68,.68)
    this.headAngle.set(clamp((eyes.y-face.y)*2/scale,-.48,.48),gaze*.78+yaw*.22,tilt)
    if (this.custom) this.custom.root.visible = kind==='robot'
    for (const toy of Object.values(this.toys)) toy.root.visible = false
    if (this.custom?.root.visible) {
      this.custom.apply(p,hip,distance,this.chestAngle,this.headAngle)
    } else {
      this.showToy(kind,scale,timeSeconds,expression)
    }
    this.renderer.render(this.scene,this.camera)
  }

  private showToy(kind:Kind,scale:number,time:number,expression?:Expression) {
    const toy = this.toys[kind] ??= createToy(kind==='dino')
    if (!toy.root.parent) this.scene.add(toy.root)
    toy.root.visible = true
    const {head,body,neck,eyes,tail,limbs} = toy
    const {hip,shoulder,face,points:p} = this
    body.position.copy(hip)
    body.scale.set(scale,Math.max(.48*scale,shoulder.distanceTo(hip)),scale)
    body.rotation.copy(this.chestAngle)
    tail.rotation.z = .155*Math.sin(time*2.7)
    tail.rotation.y = .14*Math.cos(time*2)
    head.position.copy(face)
    head.scale.setScalar(scale)
    head.rotation.copy(this.headAngle)
    for (const eye of eyes) eye.scale.y = expression ? clamp(1-expression.blink,.085,1) : clamp((.999+Math.cos(time*1.85))*80,.085,1)
    segment(neck,shoulder,face,scale)
    for (const limb of limbs) {
      const {start,leg,sign,socket,joint,bend,upper,lower,end} = limb
      const a = p[start], b = p[start+2], c = p[start+4]
      segment(socket,leg ? hip : shoulder,a,scale)
      joint.position.copy(a)
      joint.scale.setScalar(scale)
      bend.position.copy(b)
      bend.scale.setScalar(scale)
      segment(upper,a,b,scale)
      segment(lower,b,c,scale)
      end.position.copy(c)
      end.scale.setScalar(scale)
      if (leg) {
        end.rotation.y = clamp((p[start+8].x-c.x)/scale,-.65,.65)
        end.rotation.z = sign*clamp((p[start+8].y-c.y)/scale+.12,-.5,.6)
      } else {
        end.rotation.z = Math.atan2(c.x-b.x,b.y-c.y)
      }
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.reset()
    release(this.scene)
    this.environment.dispose()
    this.renderer.dispose()
  }
}
