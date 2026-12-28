import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const signs = [-1, 1]
const ink = '#192343', snow = '#effaff', lilac = '#766aec', apricot = '#ff9427', led = '#58faff'
const mint = '#33ce99', jade = '#18a97c', custard = '#ffeb94', gold = '#ffad26'

function group(parent: T.Object3D, name: string) {
  const g = new T.Group()
  g.name = name
  parent.add(g)
  return g
}

// All toy parts are authored in shoulder-width units. Segments run along +Y,
// from a joint at the origin to another at y=1, and stretch only on this axis.
class Parts {
  private materials = new Map<string, T.Material>()
  private sphere = new T.SphereGeometry(1, 20, 14)
  private bead = new T.SphereGeometry(1, 12, 8)

  add(parent: T.Object3D, shape: T.BufferGeometry, color: string, x: number, y: number, z: number) {
    let mat = this.materials.get(color)
    if (!mat) {
      mat = color === led || color === '#ffffff'
        ? new T.MeshBasicMaterial({ color })
        : new T.MeshStandardMaterial({ color, roughness: color === ink ? .26 : .55 })
      this.materials.set(color, mat)
    }
    const m = new T.Mesh(shape, mat)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }

  oval(p: T.Object3D, c: string, x: number, y: number, z: number, rx: number, ry=rx, rz=rx) {
    const m = this.add(p, Math.max(rx, ry, rz) > .14 ? this.sphere : this.bead, c, x, y, z)
    m.scale.set(rx, ry, rz)
    return m
  }

  box(p: T.Object3D, c: string, x: number, y: number, z: number, w: number, h: number, d: number, r: number) {
    return this.add(p, new RoundedBoxGeometry(w,h,d,3,r), c, x,y,z)
  }

  stroke(p: T.Object3D, color: string, radius: number, ...points: T.Vector3[]) {
    const line = new T.CatmullRomCurve3(points)
    this.add(p, new T.TubeGeometry(line, 18, radius, 8), color, 0,0,0)
    for (const point of [points[0],points[points.length-1]]) this.oval(p,color,point.x,point.y,point.z,radius)
  }

  spike(p: T.Object3D, color: string, x:number, y:number, z:number, r:number, h:number, tilt=0) {
    const shape = new T.LatheGeometry([[0,0],[1,0],[.96,.23],[.47,.86],[.28,.98],[0,1]]
      .map(([a,b]) => new T.Vector2(a*r,b*h)), 12)
    const m = this.add(p,shape,color,x,y,z)
    m.rotation.z = tilt
    return m
  }
}

function dinosaurFace(a: Parts, head: T.Group, eyes: T.Group[]) {
  a.oval(head,mint,0,.02,-.035,.627,.513,.478)
  // Serrated golden crown, a broad rounded snout and two tiny milk teeth.
  for (let i=-2; i<=2; i++) {
    const x = i*.237
    a.spike(head,i%2 ? gold : apricot,x,.464-x*x,-.093,.132,.215-Math.abs(x)*.055,-x*1.66)
  }
  for (const s of signs) {
    a.oval(head,mint,s*.302,.226,.189,.235,.252,.193)
    const eye = group(head,'eye')
    eyes.push(eye)
    eye.position.set(s*.297,.146,.325)
    a.oval(eye,snow,0,0,0,.161,.192,.105)
    a.oval(eye,'#133754',-s*.016,-.004,.064,.109,.145,.078)
    a.oval(eye,'#ffffff',-s*.016-.031,.052,.137,.032)
    a.oval(eye,'#ffffff',-s*.016+.039,-.048,.133,.013)
    a.oval(head,'#ffc09b',s*.499,-.057,.247,.083,.05,.043).rotation.y = s*.66
    a.oval(head,jade,s*.185,.35,.293,.039,.056,.034).rotation.z = -s*.38
  }
  a.oval(head,jade,0,.387,.262,.059,.07,.047)
  a.oval(head,custard,0,-.266,.275,.435,.217,.34)
  a.oval(head,'#4d253b',0,-.221,.326,.441,.193,.345)
  a.oval(head,'#ff7a89',0,-.326,.544,.223,.052,.102)
  a.oval(head,'#69e2ae',0,-.126,.38,.501,.195,.348)
  for (const s of signs) {
    a.oval(head,'#147360',s*.137,-.119,.714,.031,.046,.016).rotation.z = s*.26
    a.spike(head,snow,s*.299,-.23,.593,.055,.114,Math.PI+s*.15)
  }
}

function dinosaurBody(a: Parts, body: T.Group, tail: T.Group) {
  a.oval(body,mint,0,.482,0,.535,.59,.425)
  a.oval(body,custard,0,.44,.302,.387,.448,.178)
  for (const s of signs) {
    for (const [x,y,r] of [[.415,.48,.048],[.422,.611,.033],[.477,.525,.02]])
      a.oval(body,jade,s*x,y,.41*Math.sqrt(1-(x/.54)**2),r,r*.87,r*.69)
  }
  // A swept, tapered curl is visible even with both arms down.
  tail.position.set(.16,.195,-.19)
  const path = new T.CatmullRomCurve3([v(0,0,0),v(.5,-.15,-.22),v(.91,-.126,-.33),v(1.257,.13,-.43),v(1.395,.408,-.46)])
  const shape = new T.TubeGeometry(path,36,1,18)
  const pos = shape.getAttribute('position')
  for (let i=0;i<=36;i++) {
    const center = path.getPointAt(i/36)
    for (let j=0;j<=18;j++) {
      const n = 19*i+j
      const point = new T.Vector3().fromBufferAttribute(pos,n).lerp(center,1-.32*(1-i/36)**.7)
      pos.setXYZ(n,point.x,point.y,point.z)
    }
  }
  shape.computeVertexNormals()
  a.add(tail,shape,mint,0,0,0)
  for (const [x,y,r,spin] of [[.423,.035,.148,.07],[.669,.014,.118,.11],[.88,.025,.102,.31],[1.068,.073,.085,.58],[1.235,.185,.063,.885]])
    a.spike(tail,gold,x,y,-.37,r,r*1.55,spin)
}

function robotFace(a: Parts, head: T.Group, eyes: T.Group[]) {
  a.box(head,snow,0,.018,0,1.215,.837,.722,.289)
  a.box(head,'#484c95',0,.018,.235,1.085,.664,.368,.184)
  a.box(head,ink,0,.018,.268,1.023,.603,.346,.173)
  for (const s of signs) {
    const eye = group(head,'display')
    eyes.push(eye)
    eye.position.set(s*.196,.06,.445)
    a.oval(eye,led,0,0,0,.061,.102,.018)
    a.oval(eye,'#ffffff',-.016,.035,.017,.018)
    a.oval(head,'#ff897d',s*.34,-.053,.438,.052,.023,.015)
    a.box(head,lilac,s*.58,.013,-.031,.199,.405,.418,.099)
    a.box(head,apricot,s*.674,.01,-.022,.079,.239,.269,.039)
  }
  a.stroke(head,led,.016,v(-.089,-.074,.446),v(0,-.111,.446),v(.089,-.074,.446))
  a.oval(head,lilac,0,.417,0,.129,.077,.118)
  a.add(head,new T.CylinderGeometry(.02,.031,.142,12),ink,0,.505,0)
  a.oval(head,apricot,0,.589,0,.084)
}

function robotBody(a: Parts, body: T.Group) {
  a.box(body,ink,0,.411,0,.553,.677,.414,.18)
  a.box(body,lilac,0,.092,0,.802,.302,.509,.144)
  a.box(body,snow,0,.678,0,.901,.624,.595,.212)
  a.box(body,lilac,0,.675,.263,.58,.366,.128,.061)
  a.box(body,ink,0,.675,.308,.514,.302,.088,.044)
  // The friendly equaliser is a visual cue for dance mode.
  for (let i=-2;i<=2;i++) {
    a.box(body,Math.abs(i)===2 ? apricot : led,i*.074,.675,.353,.044,.198-Math.abs(i)*.059,.025,.011)
  }
  a.box(body,apricot,0,.117,.237,.226,.09,.069,.034)
}

function sleeve(a: Parts, limb: T.Group, leg: boolean, lower: boolean, dino: boolean) {
  const r = leg ? .184 : .139
  if (dino) {
    a.oval(limb,mint,0,.47,0,r*1.022,.668,r)
    if (leg && !lower) a.oval(limb,mint,0,.24,0,.232,.485,.222)
  } else {
    a.add(limb,new T.CylinderGeometry(r*.56,r*.58,1,12),ink,0,.5,0)
    a.box(limb,lower ? lilac : snow,0,.509,0,r*1.79,.717,r*1.73,r*.8)
    if (lower) {
      a.add(limb,new T.CylinderGeometry(r*.92,r*.92,.062,20),apricot,0,.635,0)
    }
  }
}

function paw(a:Parts, paw:T.Group, sign:number, foot:boolean, dino:boolean) {
  if (dino) {
    a.oval(paw,mint,0,-.062,.065,foot ? .247 : .179,foot ? .163 : .15,foot ? .283 : .165)
    for (let i=-1;i<=1;i++) {
      const x = i*(foot ? .131 : .089)
      a.oval(paw,foot ? custard : snow,x,-.134,(foot ? .302 : .193)-Math.abs(x)*.43,foot ? .064 : .042,foot ? .069 : .044,foot ? .078 : .044)
    }
  } else if (foot) {
    a.box(paw,ink,0,-.197,.092,.444,.1,.618,.05)
    a.box(paw,snow,0,-.077,.092,.451,.235,.62,.112)
    a.box(paw,apricot,0,-.125,.385,.205,.045,.044,.02)
  } else {
    a.box(paw,snow,0,-.05,0,.319,.316,.34,.137)
    a.oval(paw,snow,-sign*.14,-.014,.054,.077,.102,.09)
    a.oval(paw,apricot,0,-.03,.159,.065,.066,.022)
  }
}

export function createToy(dino:boolean) {
  const a = new Parts()
  const root = new T.Group()
  root.name = dino ? 'Clover' : 'Pip'
  const body = group(root,'torso'), neck = group(root,'neck'), head = group(root,'head')
  const tail = group(body,'tail'), eyes:T.Group[] = []
  a.add(neck,new T.CylinderGeometry(.208,.19,1,16),dino?mint:ink,0,.5,0)
  if (dino) {
    dinosaurFace(a,head,eyes)
    dinosaurBody(a,body,tail)
  } else {
    robotFace(a,head,eyes)
    robotBody(a,body)
  }
  const limbs = [11,12,23,24].map(start => {
    const leg = start>20, sign = start%2 ? -1:1
    const joint = group(root,leg?'hip':'shoulder'), bend = group(root,leg?'knee':'elbow')
    const upper = group(root,leg?'thigh':'arm'), lower = group(root,leg?'shin':'forearm')
    const end = group(root,leg?'foot':'hand'), socket = group(root,'socket')
    a.oval(socket,dino ? mint : ink,0,.465,0,dino ? .153 : .098,.634,dino ? .166 : .107)
    a.oval(joint,dino ? mint : lilac,0,0,0,leg ? .205 : .175)
    a.oval(bend,dino ? mint : ink,0,0,0,leg ? .17 : .123)
    sleeve(a,upper,leg,false,dino)
    sleeve(a,lower,leg,true,dino)
    paw(a,end,sign,leg,dino)
    return {start,leg,sign,socket,joint,bend,upper,lower,end}
  })
  return {root,body,neck,head,eyes,tail,limbs}
}
