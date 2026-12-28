import * as T from 'three'

type Link = {
  bone:T.Bone
  start:number
  end:number
  restAxis:T.Vector3
  restRotation:T.Quaternion
}
const position = (bone:T.Bone) => bone.getWorldPosition(new T.Vector3())
const rotation = (bone:T.Bone) => bone.getWorldQuaternion(new T.Quaternion())

/** Standard Mixamo humanoid bind pose, exported in a self-contained GLB.
 * Bone lengths stay fixed. Each target direction is solved in world space,
 * then converted back through the already-posed parent, root to fingertips. */
export class MixamoRig {
  readonly root = new T.Group()
  private links:Link[] = []
  private hip:T.Vector3
  private torso:number
  private head:T.Bone
  private restHead:T.Quaternion
  private direction = new T.Vector3()
  private offset = new T.Quaternion()
  private inverse = new T.Quaternion()

  static async fromFile(file:File, release:(root:T.Object3D)=>void) {
    if (file.size>20*1024*1024) throw new Error('Choose a GLB under 20 MB.')
    const data = await file.arrayBuffer()
    if (new TextDecoder().decode(data.slice(0,4))!=='glTF') throw new Error('Choose a .glb with a Mixamo skeleton.')
    const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js')
    const manager = new T.LoadingManager()
    manager.setURLModifier(url=>{
      if (!/^(?:blob:|data:)/i.test(url)) throw new Error('Include all textures and buffers in the GLB.')
      return url
    })
    const model = await new GLTFLoader(manager).parseAsync(data,'')
    try {
      return new MixamoRig(model.scene)
    } catch (error) {
      release(model.scene)
      throw error
    }
  }

  private constructor(scene:T.Group) {
    const bones = new Map<string,T.Bone>()
    let skinned = false
    scene.traverse(node=>{
      if (node instanceof T.Light) node.visible = false
      if (node instanceof T.SkinnedMesh) {
        node.frustumCulled = false
        skinned = true
      }
      if (node instanceof T.Bone) {
        const name = node.name.toLowerCase().replace(/[^a-z]/g,'').replace(/^.*mixamorig/,'')
        bones.set(name,node)
      }
    })
    const find = (name:string) => {
      const bone = bones.get(name)
      if (!bone || !skinned) throw new Error('Choose a Mixamo character with a full body rig.')
      return bone
    }
    this.root.add(scene)
    this.hip = position(find('hips'))
    this.head = find('head')
    this.restHead = rotation(this.head)
    const left = position(find('leftarm')), right = position(find('rightarm'))
    this.torso = new T.Vector3().addVectors(left,right).multiplyScalar(.5).distanceTo(this.hip)
    if (!Number.isFinite(this.torso) || this.torso<.0001) throw new Error('Check the body size in the GLB.')
    const sides = left.x<right.x ? ['left','right'] : ['right','left']
    sides.forEach((side,i)=>{
      const chain = (names:string[],first:number) => {
        for (let j=0;j<names.length-1;j++) {
          const bone = find(side+names[j])
          const axis = position(find(side+names[j+1])).sub(position(bone)).normalize()
          const start = first+i+j*2
          this.links.push({bone,start,end:start+2,restAxis:axis,restRotation:rotation(bone)})
        }
      }
      chain(['arm','forearm','hand'],11)
      chain(['upleg','leg','foot'],23)
    })
  }

  apply(p:T.Vector3[], hip:T.Vector3, distance:number, chest:T.Euler, head:T.Euler) {
    const scale = distance / this.torso
    this.root.scale.setScalar(scale)
    this.root.rotation.copy(chest)
    this.root.position.copy(this.hip).multiplyScalar(-scale).applyQuaternion(this.root.quaternion).add(hip)
    for (const {bone,start,end,restAxis,restRotation} of this.links) {
      const target = this.direction.subVectors(p[end],p[start]).normalize()
      if (!target.lengthSq()) continue
      const world = this.offset.setFromUnitVectors(restAxis,target).multiply(restRotation)
      bone.parent!.getWorldQuaternion(this.inverse).invert()
      bone.quaternion.multiplyQuaternions(this.inverse,world)
    }
    this.head.parent!.getWorldQuaternion(this.inverse).invert()
    this.head.quaternion.multiplyQuaternions(this.inverse,this.offset.setFromEuler(head)).multiply(this.restHead)
  }
}
