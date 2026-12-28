/** Display coordinates in CSS pixels, including the video's letterboxing. */
export type Point = { x: number; y: number; z: number; visibility: number }
export type Pose = Point[]
export const basicMoves = ['up','wide','wave','hug','rest','knee'] as const
export const balletMoves = ['lowOval','frontOval','openArms','highOval','plie'] as const
export type BalletMove = (typeof balletMoves)[number]
export type Move = (typeof basicMoves)[number] | BalletMove
export const isBalletMove=(move:Move|undefined):move is BalletMove=>balletMoves.some(shape=>shape===move)
export const moves: Record<Move, string> = {
  up: 'Reach up', wide: 'Arms wide', wave: 'One hand up', hug: 'Hands together',
  rest: 'Arms down', knee: 'Lift a knee',
  lowOval:'Low oval', frontOval:'Round in front', openArms:'Open to the sides', highOval:'Oval overhead', plie:'Small plié'
}
export const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.y-b.y)
export const seen = (p?:Point) => !!p && p.visibility > .48
export const mid = (a:Point,b:Point):Point => ({
  x:(a.x+b.x)/2, y:(a.y+b.y)/2, z:(a.z+b.z)/2, visibility:Math.min(a.visibility,b.visibility)
})
export function torso(p:Pose) {
  return Math.max(12, distance(mid(p[11],p[12]), mid(p[23],p[24])))
}

export function matches(p:Pose | null, move:Move, seated=false) {
  if (!p || !(seated?[11,12]:[11,12,23,24]).every(i=>seen(p[i]))) return false
  const d = seated ? Math.max(12,distance(p[11],p[12])*1.15) : torso(p)
  if (move==='knee') {
    return seen(p[25]) && seen(p[26]) &&
      Math.min(p[25].y-p[23].y,p[26].y-p[24].y)<d*.48 &&
      Math.abs(p[25].y-p[26].y)>d*.28
  }
  const a=p[15], b=p[16]
  if (!seen(a) || !seen(b)) return false
  const left=(a.y-p[11].y)/d, right=(b.y-p[12].y)/d
  if(isBalletMove(move))return matchesBallet(p,move,d)
  switch (move) {
    case 'wave': return (left<-.35 && right>.18) || (right<-.35 && left>.18)
    case 'up': return Math.max(left,right)<-.44
    case 'wide': return Math.max(Math.abs(left),Math.abs(right))<.43 && Math.abs(a.x-b.x)>1.9*d
    case 'hug': return distance(a,b)<.46*d && Math.max(left,right)<.8 && Math.min(left,right)>-.25
    case 'rest': return Math.min(left,right)>.85 && Math.abs(a.x-b.x)>.48*d
  }
}

function matchesBallet(p:Pose,move:BalletMove,scale:number){
  if(!seen(p[13]) || !seen(p[14]))return false
  const shoulders=mid(p[11],p[12]), hands=mid(p[15],p[16])
  const span=Math.abs(p[15].x-p[16].x)/scale
  const elbowSpan=Math.abs(p[13].x-p[14].x)/scale
  const level=(hands.y-shoulders.y)/scale
  if(Math.abs(p[15].y-p[16].y)>scale*.32 || Math.abs(hands.x-shoulders.x)>scale*.33)return false
  if(move==='openArms')return span>1.75 && level>-.18 && level<.55
  if(span<.05 || span>.85 || elbowSpan<span+.15)return false
  if(move==='lowOval')return level>.87 && level<1.5
  if(move==='frontOval')return level>.15 && level<.83
  if(move==='highOval')return seen(p[0]) && Math.max(p[15].y,p[16].y)<p[0].y-scale*.12
  if(![23,24,25,26,27,28].every(i=>seen(p[i])))return false
  return level>.76 && [0,1].every(i=>{
    const hip=p[23+i], knee=p[25+i], foot=p[27+i]
    const upper=[hip.x-knee.x,hip.y-knee.y,hip.z-knee.z]
    const lower=[foot.x-knee.x,foot.y-knee.y,foot.z-knee.z]
    const lengths=Math.hypot(...upper)*Math.hypot(...lower)
    if(lengths===0)return false
    const cosine=upper.reduce((sum,value,j)=>sum+value*lower[j],0)/lengths
    return cosine>=Math.cos(170*Math.PI/180) && cosine<=Math.cos(125*Math.PI/180)
  }) && Math.abs(p[27].y-p[28].y)<scale*.2
}

// The same 33-point convention drives the illustrated hints and touch controls.
export function mannequin(cx:number, cy:number, height:number, move:Move, phase=0):Pose {
  const point=(x:number,y:number,z=0):Point=>({x:cx+x*height,y:cy+(y-.5)*height,z:z*height,visibility:1})
  const p = Array.from({length:33},()=>point(0,.18,-.05))
  for(let i=0;i<2;i++) {
    const s=i===0?-1:1
    p[2+3*i]=point(.032*s,.155,-.04)
    p[7+i]=point(.068*s,.18)
    p[11+i]=point(.102*s,.31)
    p[23+i]=point(.073*s,.565)
    const raised=move==='knee' && i===0
    p[25+i]=raised?point(-.138,.59,-.17):point(.097*s,.75)
    p[27+i]=raised?point(-.106,.759,-.16):point(.117*s,.92)
    p[29+i]=p[27+i]
    p[31+i]=point(.16*s,raised?.78:.943)
    const high=move==='up'||(move==='wave' && !i)
    if (high) {
      p[13+i]=point(.209*s,.206)
      p[15+i]=point((.212+Math.sin(phase)*.025)*s,.061,-.015)
    } else if (move==='wide') {
      p[13+i]=point(.246*s,.31)
      p[15+i]=point(.396*s,.31)
    } else if (move==='hug') {
      p[13+i]=point(.153*s,.438)
      p[15+i]=point(.025*s,.392,-.18)
    } else {
      p[13+i]=point(.155*s,.448)
      p[15+i]=point(.17*s,.59)
    }
    p[17+i]=p[19+i]=p[21+i]=p[15+i]
  }
  if(isBalletMove(move)){
    const shapes:Record<BalletMove,[number,number,number,number]>={
      lowOval:[.18,.46,.054,.60], frontOval:[.19,.43,.041,.424],
      openArms:[.251,.341,.382,.383], highOval:[.178,.177,.076,.056],
      plie:[.18,.49,.054,.63]
    }
    const [elbowX,elbowY,handX,handY]=shapes[move]
    if(move==='plie'){
      for(const index of [0,2,5,7,8,11,12,23,24])p[index].y+=height*.042
    }
    for(let i=0;i<2;i++){
      const side=i===0?-1:1
      const front=move==='frontOval'?-.22:0
      p[13+i]=point(side*elbowX,elbowY,front*.56)
      p[15+i]=point(side*handX,handY,front)
      p[17+i]=p[19+i]=p[21+i]=p[15+i]
      if(move==='plie')p[25+i]=point(side*.12,.764,-.052)
    }
  }
  return p
}

export function blend(a:Pose, b:Pose, t:number) {
  return b.map((v,i)=>({
    x:a[i].x+(v.x-a[i].x)*t, y:a[i].y+(v.y-a[i].y)*t,
    z:a[i].z+(v.z-a[i].z)*t, visibility:v.visibility
  }))
}
