import * as T from 'three'
import type { Friend } from '../config/quests'
import { paint } from './surfaces'

export function disposeTree(root: T.Object3D) {
  const resources = new Set<T.Material | T.Texture | T.BufferGeometry>()
  root.traverse(part => {
    if (part instanceof T.Mesh || part instanceof T.Sprite) {
      if (part instanceof T.Mesh) resources.add(part.geometry)
      for (const mat of [part.material].flat()) {
        resources.add(mat)
        for (const tex of Object.values(mat)) if (tex instanceof T.Texture) resources.add(tex)
      }
      if (part instanceof T.InstancedMesh) part.dispose()
    }
  })
  for (const resource of resources) resource.dispose()
}

function rays() {
  const profile = [[0,.84],[.145,.89],[.171,.95],[.165,1.02],[.127,1.12],[.08,1.22],[.05,1.25],[0,1.265]]
  const shape = new T.LatheGeometry(profile.map(([x,y]) => new T.Vector2(x,y)), 20)
  shape.scale(1,1,.66)
  const rays = new T.InstancedMesh(shape, new T.MeshStandardMaterial({ color: '#ff9d1d', roughness: .63,
    emissive: '#ff8115', emissiveIntensity: .38 }), 14)
  for (let i=0; i<rays.count; i++) {
    const matrix = new T.Matrix4().makeRotationZ(i * Math.PI / 7)
    matrix.scale(new T.Vector3(1, i%2 ? .965 : 1.02, 1))
    rays.setMatrixAt(i, matrix)
  }
  return rays
}

function rings() {
  const group = new T.Group()
  group.rotation.set(1.21, .4, 0)
  for (const [inside,outside,color] of [[1.18,1.44,'#ffa955'],[1.44,1.64,'#ffe197'],[1.71,1.816,'#ffb667']] as const) {
    group.add(new T.Mesh(new T.RingGeometry(inside,outside,72),
      new T.MeshStandardMaterial({color, side: T.DoubleSide})))
  }
  return group
}

function features() {
  const face = new T.Group()
  const eye = new T.SphereGeometry(1, 16, 12)
  const ink = new T.MeshStandardMaterial({color: '#271935', roughness: .43})
  const gloss = new T.MeshBasicMaterial({color: '#ffffff'})
  for (const sign of [-1, 1]) {
    const pupil = new T.Mesh(eye, ink)
    pupil.position.set(sign*.3,-.052,.952)
    pupil.scale.set(.062,.086,.031)
    const dot = new T.Mesh(eye, gloss)
    dot.position.set(sign*.3-.018,-.022,.981)
    dot.scale.setScalar(.0175)
    face.add(pupil, dot)
  }
  const smile = new T.QuadraticBezierCurve3(new T.Vector3(-.116,-.16,.984),
    new T.Vector3(0,-.33,.963),new T.Vector3(.116,-.16,.984))
  face.add(new T.Mesh(new T.TubeGeometry(smile, 18, .021, 10), ink))
  for (const t of [0,1]) {
    const cap = new T.Mesh(eye, ink)
    cap.scale.setScalar(.021)
    smile.getPoint(t,cap.position)
    face.add(cap)
  }
  return face
}

export function contact(color: string, glow = false) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64,64,0,64,64,64)
  for (const [p, a] of [[0,1],[.3,.84],[.6,.35],[.83,.068],[1,0]]) gradient.addColorStop(p,'rgba(255,255,255,'+a+')')
  ctx.fillStyle = gradient
  ctx.fillRect(0,0,128,128)
  return new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(canvas), color,
    opacity: glow ? .39 : .22, transparent:true, depthWrite:false }))
}

export function createToy(friend: Friend, id: string) {
  const group = new T.Group()
  const body = new T.Mesh(new T.SphereGeometry(1, 64, 44, -Math.PI/2), new T.MeshStandardMaterial({
    ...paint(friend, id), roughness: .69,
    emissive: friend.style === 'sun' ? '#ff8317' : friend.color,
    emissiveIntensity: friend.style === 'sun' ? .34 : .10
  }))
  body.name = friend.name
  group.add(body, features())
  if (friend.style === 'sun') {
    const glow = contact('#ffca44',true)
    glow.scale.set(3.8,3.8,1)
    glow.position.z = -.12
    group.add(rays(),glow)
  }
  if (friend.style === 'rings') group.add(rings())
  return group
}

export async function loadModel(url: string) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { scene } = await new GLTFLoader().loadAsync(url)
  const bounds = new T.Box3().setFromObject(scene)
  const radius = bounds.getBoundingSphere(new T.Sphere()).radius
  if (!radius || !Number.isFinite(radius)) {
    disposeTree(scene)
    throw new Error('Expected a model with visible geometry')
  }
  const group = new T.Group()
  scene.position.sub(bounds.getCenter(new T.Vector3()))
  group.add(scene)
  group.scale.setScalar(1/radius)
  return group
}

// One draw call for the whole burst. The little lozenges coast, tip over and shrink.
export class Stardust {
  readonly mesh = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial(), 26)
  private phase = 1
  private point = new T.Object3D()
  private radius = 1
  private center = new T.Vector3()

  constructor() {
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    for (let i=0; i<this.mesh.count; i++) {
      this.mesh.setColorAt(i, new T.Color(['#ffb848','#ff9096','#8f81ef','#69d5be','#ffd65a'][i%5]))
    }
  }

  start(center: T.Vector3, radius: number, camera: T.Camera) {
    this.center.copy(center)
    this.mesh.quaternion.copy(camera.quaternion)
    this.radius = radius
    this.phase = 0
    this.mesh.visible = true
  }

  update(dt: number) {
    if (!this.mesh.visible) return
    this.phase += dt / 1.04
    if (this.phase >= 1) { this.mesh.visible = false; return }
    const t = this.phase, p = this.point
    this.mesh.position.copy(this.center)
    for (let i=0; i<this.mesh.count; i++) {
      const a = i*2.4, r = .84 + (1-(1-t)**3)*(.6+.15*(i%5))
      p.position.set(Math.cos(a)*r,Math.sin(a)*r+.26*t-.66*t*t,.35*Math.cos(i)).multiplyScalar(this.radius)
      p.rotation.set(3*t,i,a+5*t)
      p.scale.set(.046,.092,.046).multiplyScalar((1-t*t)*this.radius)
      p.updateMatrix()
      this.mesh.setMatrixAt(i,p.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
