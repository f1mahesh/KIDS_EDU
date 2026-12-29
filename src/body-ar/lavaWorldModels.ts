import * as T from 'three'
import { randomSource } from './lavaWorldBackdrop'

type XYZ = [number, number, number]
const tau = Math.PI * 2

/** Batch all of a rock's coloured facets into a single draw. Each layer
 * follows the same irregular outline, from molten base to bevelled cap. */
export function basalt(seed: number, form:'column'|'crystal'|'outcrop' = 'column') {
  const crystal = form === 'crystal', rough = form === 'outcrop'
  const random = randomSource(seed)
  const sides = crystal ? 5 : rough ? 7 : 13
  const angles = Array.from({ length: sides }, (_, i) => tau * (i + random()*.24) / sides)
  const sizes = angles.map(() => rough ? .77+random()*.33 : .94 + random() * .08)
  const vertices: number[] = []
  const colors: number[] = []
  function triangle(a: XYZ, b: XYZ, c: XYZ, tint: string, light: number) {
    vertices.push(...a, ...b, ...c)
    const color = new T.Color(tint).multiplyScalar(light)
    for(let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b)
  }
  const profile: [number,number,string][] = crystal ? [
    [0,.76,'#125089'], [.68,1,'#18c2dd'], [.8,.94,'#43e7ed'], [1,0,'#9afbee']
  ] : rough ? [
    [-1,.86,'#ff7736'], [-.92,.92,'#ff8c27'], [-.77,.98,'#c73932'],
    [-.34,.8,'#702043'], [-.17,1,'#3d2246'], [-.12,.96,'#432c4c'],
    [-.085,.87,'#9e5562'], [0,.54,'#64405f'], [0,0,'#67445d']
  ] : [
    [-1,.92,'#e3522a'], [-.92,.97,'#f76a31'], [-.73,.99,'#932f45'],
    [-.32,.96,'#4a2c52'], [-.29,.96,'#301f49'], [-.15,1,'#382443'],
    [-.07,1,'#906278'], [0,.93,'#bd99a2'], [0,.86,'#766481'], [0,0,'#4c4269']
  ]
  const faces = angles.map(a => .75 - Math.cos(a)*.28 + random()*.42)
  let previous: XYZ[] = []
  for (const [y, scale, tint] of profile) {
    const points: XYZ[] = angles.map((a,i) => {
      const r = sizes[i]*scale
      const offset = !crystal && y < -.15 && y>-.94 ? .09*random() : 0
      const slope = rough && y>=-.15 ? Math.cos(a)*.11*r : 0
      return [r*Math.cos(a), y + offset + slope, r*Math.sin(a)]
    })
    if(previous.length) for(let i = 0; i < sides; i++){
      const j = (i+1)%sides
      const light = scale === 0 && !crystal ? 1 + .06*random() : faces[i] * (.9+random()*.14)
      triangle(previous[i], points[i], previous[j], tint, light)
      if(scale) triangle(points[i], points[j], previous[j], tint, light*.97)
    }
    previous = points
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors,3))
  const material = new T.MeshBasicMaterial({ vertexColors:true, side:T.DoubleSide })
  return new T.Mesh(geo,material)
}

/** Only light the outside edge, leaving the number legible. */
export function island(seed: number) {
  const group = new T.Group()
  const stone = basalt(seed)
  group.add(stone)
  const halo = new T.Mesh(new T.RingGeometry(.91,1.028,48),
    new T.MeshBasicMaterial({ color: '#fff477', side:T.DoubleSide }))
  halo.rotation.x = -Math.PI / 2
  halo.position.y = .008
  group.add(halo)
  const gems = new T.Group()
  for(const [x,z,h,r,tilt] of [[-.69,-.59,.54,.082,.44],[-.57,-.63,.93,.125,.12],
    [-.46,-.64,.52,.074,-.32],[.72,-.38,.44,.08,-.27],[.82,-.31,.28,.05,-.48]]){
    const gem = basalt(29, 'crystal')
    gem.position.set(x,-.06,z)
    gem.rotation.z=tilt
    gem.scale.set(r,h,r)
    gems.add(gem)
  }
  group.add(gems)
  const chips = new T.Group()
  for(const [x,z,h,r] of [[-.56,-.47,.14,.13],[-.74,-.4,.18,.08],
    [-.38,-.58,.075,.08],[.71,-.22,.14,.1],[.58,-.33,.07,.08]]){
    const chip = basalt(7,'outcrop')
    chip.position.set(x,h,z)
    chip.scale.set(r,h*1.4,r)
    chips.add(chip)
  }
  group.add(chips)
  return {group,stone,halo,gems}
}

/** The little ridgeback has separate pivots for looking, blinking, waving,
 * and the push-off / landing squash. The origin is between its feet. */
export function hatchling() {
  const root = new T.Group()
  const head = new T.Group()
  head.position.set(0,63,0)
  root.add(head)
  const sphere = new T.SphereGeometry(1,24,16)
  const materials = new Map<string,T.MeshStandardMaterial>()
  function skin(color: string){
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({
      color,roughness:color === ink ? .28 : .66
    }))
    return materials.get(color)!
  }
  function ellipsoid(group:T.Group, color:string, xyz:XYZ, radii:XYZ, roll=0){
    const mesh = new T.Mesh(sphere,skin(color))
    mesh.position.set(...xyz)
    mesh.scale.set(...radii)
    mesh.rotation.z=roll
    group.add(mesh)
    return mesh
  }
  function arc(group:T.Group,color:string,points:XYZ[],r:number){
    const curve = new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    const mesh = new T.Mesh(new T.TubeGeometry(curve,14,r,7),skin(color))
    group.add(mesh)
    return mesh
  }
  const ink = '#281539', mint = '#32d7a3', aqua = '#0ca795', vanilla = '#fff0b4', gold = '#ffaf36'
  ellipsoid(root,mint,[0,26,0],[24,26,19])
  ellipsoid(root,vanilla,[0,22,9],[17,20,12])
  // Curving tail, tucked behind the belly with golden dorsal plates.
  arc(root,aqua,[[0,21,-8],[19,13,-14],[36,13,-18],[47,23,-18]],7)
  ellipsoid(root,mint,[47,24,-18],[6,10,7],-.54)
  for(const [x,y] of [[29,20],[39,22],[48,30]]){
    ellipsoid(root,gold,[x,y,-21],[4,6,4],-.2)
  }
  ellipsoid(head,mint,[0,0,0],[37,30,29])
  ellipsoid(head,'#a0efa1',[0,-11,15],[30,17,16])
  const eyes:T.Group[] = []
  const arms:T.Mesh[] = []
  for (const side of [-1,1]){
    for (const [x,y,color] of [[18,21,gold],[28,16,'#ff8241'],[34,7,'#f75d3c']] as const){
      // Crown of soft frills, with the upper pair curling away from the face.
      ellipsoid(head,color,[side*x,y,-12],[9,13,8],-side*x*.023)
    }
    const eye = new T.Group()
    eye.position.set(17*side,3,24)
    head.add(eye)
    eyes.push(eye)
    ellipsoid(eye,'#fffbfc',[0,0,0],[9,11,5])
    ellipsoid(eye,ink,[-side,0,2],[7.4,9.7,5])
    ellipsoid(eye,'#ffffff',[-side-2,3.2,6.75],[2.3,2.3,1])
    ellipsoid(eye,'#bccde3',[-side+2,-3.2,6.55],[1.05,1.05,.9])
    ellipsoid(head,'#ff867c',[side*24,-7,22.4],[5,2.8,1.8])
    ellipsoid(head,aqua,[side*6,-3,30.6],[1.6,2.2,1.3],side*.26)
    ellipsoid(head,'#96fcd2',[side*9,18,21],[2.8,3,2])
    ellipsoid(root,aqua,[side*15,8,2],[11,9,13])
    for(let i=-1;i<=1;i++)ellipsoid(root,vanilla,[side*15+5*i,4,14-Math.abs(i)],[2.7,3,4])
    arms.push(ellipsoid(root,mint,[side*22,27,8],[7,13,8],side*.45))
  }
  ellipsoid(head,'#96fcd2',[0,20,19],[4,4.3,2.4])
  ellipsoid(head,gold,[0,27,-9],[10,12,8])
  arc(head,ink,[[-9,-11,30.2],[-5,-14,30.47],[0,-15,30.75],[5,-14,30.47],[9,-11,30.2]],1.05)
  const scarf = new T.Mesh(new T.TorusGeometry(17,4,8,28),skin('#fc5c39'))
  scarf.rotation.x=Math.PI/2
  scarf.position.y=37
  root.add(scarf)
  ellipsoid(root,'#ff7741',[-19,37,-2],[11,5,5],.5)
  ellipsoid(root,gold,[0,35,21],[5,5,2])

  function animate(time:number,jump:number,look:number) {
    head.rotation.y=look*.3+.06*Math.sin(time*1.3)
    head.rotation.z=.054*Math.sin(time*1.7)
    head.position.y=63+Math.sin(time*2.8)*.9
    const blink = Math.max(.07,Math.min(1,Math.abs(time%4.4-3)*11))
    for(const eye of eyes)eye.scale.y=blink
    arms.forEach((arm,i)=>{
      arm.rotation.z=(i?1:-1)*(.48+.045*Math.cos(time*2.8)+jump*1.42)
      arm.position.y=25+jump*6
    })
  }
  return {root,animate}
}
