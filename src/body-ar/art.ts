import type { Id } from './activities'
import { garden, wing } from './garden'
import { backdrop as lavaBackdrop, flatIslands, height as islandHeight, lanes } from './lavaWorldBackdrop'
import { mannequin, mid, seen, distance, torso, type Pose, type Point } from './pose'

type C = CanvasRenderingContext2D
type Paint = string | CanvasGradient
const ink='#242442', white='#fffef5'
export const themes:Record<Id,[string,string]> = {
  ballet:['#f8e5f2','#fff0de'],
  lava:['#ffcc87','#fb532d'],
  dino:['#92e1c1','#dbf2a4'],wings:['#ccacff','#ffddf0'],robot:['#90c6ff','#d7eefe'],
  puppet:['#ffbf83','#ffe1a8'],skeleton:['#5653ab','#9698ed'],planets:['#243775','#8658c9'],
  letters:['#f9b3ba','#ffe5bc'],copy:['#83dcd3','#ddfbdf'],football:['#6bd1f7','#e0f9f6'],family:['#ffce60','#fff2c1']
}
export function oval(c:C,x:number,y:number,rx:number,ry:number,color:Paint,rotation=0) {
  c.fillStyle=color
  c.beginPath()
  c.ellipse(x,y,Math.abs(rx),Math.abs(ry),rotation,0,2*Math.PI)
  c.fill()
}
function box(c:C,x:number,y:number,w:number,h:number,r:number,fill:Paint) {
  c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
}
function path(c:C,d:string,fill:Paint) {
  c.fillStyle=fill;c.fill(new Path2D(d))
}
function stroke(c:C,d:string,width:number,fill:Paint) {
  c.lineCap='round'; c.lineJoin='round';c.lineWidth=width;c.strokeStyle=fill;c.stroke(new Path2D(d))
}
function shade(c:C,y:number,h:number,a:string,b:string){
  const g=c.createLinearGradient(0,y,0,y+h)
  g.addColorStop(0,a);g.addColorStop(1,b)
  return g
}
function eye(c:C,x:number,y:number,r:number){
  oval(c,x,y,r,r*1.16,ink)
  oval(c,x-r*.26,y-r*.37,r*.32,r*.34,white)
}
function smile(c:C,y:number) {
  c.save();c.translate(0,y)
  stroke(c,'M-9 0 Q0 11 9 0',3.8,ink)
  c.restore()
}
export function star(c:C,x:number,y:number,r:number,color=white){
  c.save();c.translate(x,y);c.scale(r/10,r/10)
  path(c,'M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12',color)
  c.restore()
}
function place(c:C,x:number,y:number,size:number,angle:number,draw:()=>void) {
  c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);draw();c.restore()
}

function dinosaur(c:C) {
  path(c,'M-48 7 Q-85 -9 -87 11 Q-80 17 -65 26 Q-91 37 -77 47 L-55 50 L-74 69 Q-77 81 -58 86 L-57 104 H-18Z','#e88536')
  path(c,'M-55 -18 Q-79 -39 -53 -48 L-41 -47 Q-56 -78 -29 -72 L-10 -58 Q-2 -89 15 -77 Q21 -70 21 -50Z','#ffab3e')
  path(c,'M-59 98 Q-72 40 -47 5 L17 19 Q53 58 43 104Z',shade(c,10,93,'#129686','#4ac39f'))
  oval(c,11,88,36,50,'#e4f692')
  path(c,'M-65 2 C-75 -61 -27 -73 10 -60 Q38 -59 46 -26 Q89 -22 86 11 C86 46 57 58 16 53 Q-53 50 -65 2',shade(c,-60,120,'#69df8f','#17b590'))
  path(c,'M-21 13 Q14 27 74 15 C61 56 -6 61 -21 13',ink)
  path(c,'M0 36 Q14 24 46 39 Q25 50 0 36','#ff8898')
  path(c,'M-10 16 L-2 30 L5 19 L16 20 L24 30 L33 20 L48 19 L56 27 L62 17',white)
  for(const x of [-32,22]){oval(c,x,-21,14,18,white);eye(c,x+3,-20,8)}
  for(const x of [54,70])oval(c,x,-1,3.6,5,'#107965',-.25)
  oval(c,-39,3,10,5,'#ff9d87')
  for(const [x,y] of [[-44,-44],[-23,-52],[-28,-43]])oval(c,x,y,5,3.5,'#a1f398',-.21)
  oval(c,-44,77,16,32,'#17a687',-.67)
  oval(c,-39,72,15,29,'#52d39b',-.66)
}

function robot(c:C) {
  stroke(c,'M0 -35L0 -69',7,'#35418d')
  oval(c,0,-69,11,11,'#ff9444');oval(c,-2,-73,5,3,'#ffdf8b')
  box(c,-41,40,82,77,27,shade(c,40,77,white,'#809cea'))
  box(c,-23,61,46,31,9,'#6055c4')
  star(c,0,76,12,'#ffda63')
  box(c,-81,-24,162,47,20,'#494eaa')
  box(c,-75,-24,150,40,16,'#ff9d3f')
  box(c,-65,-51,130,107,41,shade(c,-51,110,'#ffffff','#9eb8fb'))
  box(c,-64,-49,128,86,38,'#ebf7ff')
  box(c,-54,-36,108,70,29,shade(c,-35,72,'#263567','#15243e'))
  for(const x of [-27,27]){oval(c,x,-5,7,12,'#6dfafa');oval(c,x-1,-9,4,5,'#dfffff')}
  stroke(c,'M-8 10 Q0 19 8 10',4,'#6dfafa')
  stroke(c,'M-36 -25 Q-30 -28 -16 -28',4,'#495c8d')
}
function fox(c:C){
  for(const s of [-1,1]){
    c.save();c.scale(s,1)
    path(c,'M17 -40 Q76 -106 77 -65 L67 1Z','#c75532')
    path(c,'M29 -37 Q71 -84 68 -58 L59 -10Z','#ffbaac')
    c.restore()
  }
  path(c,'M-79 12 Q-66 -55 0 -54 Q66 -55 79 12 Q50 53 0 58 Q-50 53 -79 12',shade(c,-55,117,'#ffab3a','#ea6029'))
  path(c,'M-79 12 Q-65 -19 -36 7 L0 28 L36 7 Q65 -19 79 12 Q43 58 0 58 Q-43 58 -79 12',white)
  for(const x of [-32,32]){eye(c,x,-2,7);oval(c,x*1.27,15,9,5,'#ffa78e')}
  path(c,'M-10 19 C-11 12 11 12 10 19 Q0 35 -10 19',ink)
  smile(c,31)
}
function skull(c:C){
  oval(c,0,-7,57,50,'#d0e4ff')
  box(c,-34,16,68,43,17,'#d0e4ff')
  oval(c,0,-12,56,46,white); box(c,-32,18,64,34,15,white)
  for(const x of [-24,24])eye(c,x,0,12)
  path(c,'M-5 21 Q0 5 5 21Z','#584779')
  stroke(c,'M-17 29 Q0 41 17 29 M-6 31v8 M6 31v8',3.4,'#584779')
}
function child(c:C,tone:number) {
  const skin=['#b96949','#ffc391','#e89258','#8c4b35'][tone]
  const hair=['#29203b','#763521','#3d294a','#272341'][tone]
  oval(c,0,-4,61,63,hair)
  if(tone%2===0)for(const s of [-1,1])oval(c,s*49,-44,24,24,hair)
  for(const s of [-1,1])oval(c,s*54,8,12,13,skin)
  oval(c,0,3,54,51,skin)
  path(c,'M-55 -13 Q-53 -78 10 -66 Q61 -59 55 -7 Q40 -8 22 -32 Q8 -13 -15 -13 L-11 -25 Q-30 -13 -55 -13',hair)
  for(const s of [-1,1]){eye(c,s*22,5,6);oval(c,s*32,21,8,4,'#ee7970')}
  smile(c,23)
}

export function planet(c:C,i:number){
  const [light,dark]=[
    ['#f0c49e','#936c62'],['#ffdf91','#e38235'],['#5bdbff','#3761d0'],['#ffac6c','#cb3930'],
    ['#ffebc6','#c7744b'],['#ffe9a2','#d98850'],['#b1f6ea','#339dba'],['#70afff','#463eb5']
  ][i]
  c.save();c.rotate(-.32)
  if(i===5)oval(c,0,0,78,17,'#cc824b')
  const g=c.createRadialGradient(-18,-28,3,4,8,56)
  g.addColorStop(0,light);g.addColorStop(1,dark)
  oval(c,0,0,53,53,g)
  c.save();c.clip()
  if(i===2) {
    path(c,'M-51 -18 L-20 -44 L-5 -27 L-11 -16 L-38 -11 L-27 3 L-2 12 L-16 35 L-31 48 L-37 14 L-57 2Z M10 -39 L59 -25 L42 -13 L19 -14 L39 1 L8 33 L1 2 L-6 -12 L19 -23Z','#91df78')
  } else if(i===0||i===3){
    for(const [x,y,r] of [[-29,-17,11],[15,26,14],[25,-32,7],[-16,20,4]])oval(c,x,y,r,r,'#6f27332b')
  } else {
    for(const y of [-35,-21,4,29])stroke(c,'M-56 '+y+'q56 13 112 0',i===4?10:6,y===4?'#74396039':'#fff8eb50')
    if(i===4)oval(c,22,16,15,7,'#b4522e')
  }
  oval(c,-19,-32,13,6,'#ffffff66',-.4)
  c.restore()
  if(i===5)path(c,'M-78 0 Q-57 -16 -49 -12 Q-107 12 0 8 Q107 12 49 -12 Q57 -16 78 0 C80 28 -80 28 -78 0','#ffda90')
  c.restore()
}
export function ball(c:C){
  const g=c.createRadialGradient(-18,-21,7,0,0,53)
  g.addColorStop(0,white);g.addColorStop(.62,'#e8efff');g.addColorStop(1,'#95adc8')
  oval(c,0,0,50,50,g)
  path(c,'M0 -19L18 -6L11 16H-11L-18 -6Z',ink)
  for(let i=0;i<5;i++){
    c.rotate(Math.PI*.4)
    stroke(c,'M0 -18V-35 M-16 -42L-39 -29',1.8,'#63708c')
    path(c,'M0 -32L-17 -42 L-12 -48 Q0 -52 12 -48 L17 -42Z',ink)
  }
}
export function backdrop(c:C,id:Id,w:number,h:number){
  if(id==='wings')return garden(c,w,h)
  if(id==='lava'){
    const factor=h/islandHeight
    c.save()
    c.scale(factor,factor)
    lavaBackdrop(c,w/factor)
    flatIslands(c,w/factor,-1,false)
    c.restore()
    return
  }
  const [a,b]=themes[id]
  c.fillStyle=shade(c,0,h,a,b);c.fillRect(0,0,w,h)
  if(id==='ballet'){
    // A small studio, with an open centre for the silhouette of the dancer.
    c.fillStyle='#e5b394';c.fillRect(0,h*.80,w,h*.20)
    c.fillStyle='#f6d1ad';c.fillRect(0,h*.813,w,h*.19)
    for(let i=1;i<=3;i++){
      c.fillStyle='#d49c794f';c.fillRect(0,h*(.815+i*i*.018),w,1)
    }
    for(const side of [-1,1]){
      c.save();c.translate(side<0?0:w,0);c.scale(side<0?1:-1,1)
      c.fillStyle=shade(c,0,h*.57,'#a85f9b','#cf87ae')
      c.beginPath();c.moveTo(0,0);c.lineTo(w*.145,0)
      c.quadraticCurveTo(w*.12,h*.27,w*.048,h*.39)
      c.quadraticCurveTo(w*.09,h*.58,w*.15,h*.8)
      c.lineTo(0,h*.8);c.fill()
      oval(c,w*.046,h*.4,w*.027,h*.012,'#ffcf7b')
      c.restore()
    }
    return
  }
  const dark=id==='planets'||id==='skeleton'
  for(let i=0;i<16;i++){
    const u=((i*137+21)%321)/321, v=((i*63+30)%178)/178
    if(i%4===0)star(c,w*u,h*v,h*.046,dark?'#ffe39e':'#ffffffba')
    else oval(c,w*u,h*v,h*.012,h*.012,'#ffffff77')
  }
  if(id==='football'||id==='dino'||id==='puppet'||id==='family'){
    oval(c,w*.25,h*1.14,w*.63,.34*h,id==='football'?'#4abd87':'#228d7554')
    oval(c,w*.92,h*1.15,w*.67,.38*h,id==='football'?'#80d86e':'#228d753d')
    if(id!=='football')for(const s of [-1,1]){
      place(c,s===1?0:w,h,Math.min(h/195,w/293),0,()=>{
        c.scale(s,1)
        for(let i=0;i<4;i++)oval(c,9+12*i,-20,13,70-i*9,i%2?'#187e78':'#45b783',i*.43)
      })
    }
  }
  if(id==='robot'){
    c.strokeStyle='#ffffff52';c.lineWidth=h*.014
    for(let i=1;i<=4;i++){c.beginPath();c.arc(w/2,h*.51,h*i*.175,0,Math.PI*2);c.stroke()}
  }
}
export function cover(c:C,id:Id){
  backdrop(c,id,320,188)
  const hero=(draw:(ctx:C)=>void,angle=0,s=1.12)=>place(c,160,100,s,angle,()=>draw(c))
  switch(id){
    case 'lava':
      c.save()
      c.font='650 32px "Fredoka Variable", sans-serif'
      c.textAlign='center'
      c.fillStyle=white
      lanes.forEach((lane,i)=>c.fillText(String(2*(i+1)),lane*320,121))
      c.restore()
      break
    case 'ballet':drawDancer(c,mannequin(160,94,181,'highOval'),false);break
    case 'dino':hero(dinosaur,-.1,1.15);break
    case 'robot':hero(robot,.12,1.12);break
    case 'puppet':
      oval(c,160,187,56,53,'#ec662c')
      path(c,'M113 139L212 139L166 183Z','#249585')
      hero(fox,-.1,1.15);break
    case 'skeleton':
      stroke(c,'M160 135V200 M110 154H210 M110 154L70 111 M210 154L250 111',12,white)
      for(const y of [160,175,190])stroke(c,'M130 '+y+'q30 14 60 0',7,white)
      place(c,160,78,1.12,-.13,()=>skull(c))
      for(const x of [68,252])oval(c,x,108,13,15,white)
      break
    case 'wings':
      for(const s of [-1,1]) {
        c.save();c.translate(160,98);c.scale(s*.96,.96);wing(c);c.restore()
      }
      stroke(c,'M154 65 Q141 40 129 39 M166 65 Q179 40 191 39',4,'#562d99')
      oval(c,160,103,12,44,'#562d99')
      oval(c,160,70,18,18,'#6845b5');star(c,160,68,10)
      break
    case 'planets':
      place(c,255,35,.35,0,()=>planet(c,2));place(c,58,142,.35,0,()=>planet(c,3))
      place(c,159,94,1.35,-.06,()=>planet(c,5))
      break
    case 'letters':
      ;['A','B','C'].forEach((v,i)=>place(c,79+81*i,i===1?78:111,1,(i-1)*.23,()=>{
        box(c,-42,-44,84,94,21,['#bb3e5f','#326cb4','#c48635'][i])
        box(c,-42,-50,84,92,21,['#f45e76','#6199f3','#ffbc48'][i])
        box(c,-32,-41,64,5,2,'#ffffff55')
        c.fillStyle=white;c.textAlign='center';c.font='600 71px "Fredoka Variable", sans-serif';c.fillText(v,0,21)
      }))
      break
    case 'football':
      stroke(c,'M27 144V42H293V144',7,white)
      for(let i=0;i<14;i++)stroke(c,'M'+(30+i*20)+' 45v96',1,'#ffffffba')
      for(let i=0;i<5;i++)stroke(c,'M30 '+(53+i*20)+'h260',1,'#ffffffba')
      oval(c,160,164,77,10,'#18544345')
      place(c,160,97,1.35,.31,()=>ball(c))
      break
    case 'family':
    case 'copy':
      for(const i of id==='family'?[0,1]:[0]){
        const x=id==='family'?103+i*114:160
        place(c,x,id==='family'?102:79,id==='family'?.82:.87,i?.09:-.04,()=>{
          if(id==='copy') stroke(c,'M-24 63L-101 25L-108 -15 M24 63L100 29L108 -15',21,playerSkin[i])
          if(id==='family')stroke(c,i?'M25 64L85 23L95 -26 M-24 63L-72 97':'M-25 64L-85 23L-95 -26 M24 63L72 97',21,playerSkin[i])
          box(c,-45,46,90,103,36,['#8657dd','#168c89'][i])
          child(c,i);star(c,0,84,19,'#ffdf67')
        })
      }
      break
  }
  star(c,48,45,12);star(c,269,117,8)
}
const playerSkin=['#b96949','#ffc391','#e89258','#8c4b35']

export const balletColours = ['Rose','Lilac','Mint'] as const
export type BalletColour = (typeof balletColours)[number]
export function drawDancer(c:C,p:Pose,camera:boolean,colour:BalletColour='Rose'){
  if(!camera)drawFigure(c,p,'child',0)
  if(![11,12,23,24].every(i=>seen(p[i])))return
  const shoulder=mid(p[11],p[12]), hip=mid(p[23],p[24])
  const size=torso(p)/100
  const [bodice,tulle,edge]={
    Rose:['#ab386e','#ffb8d5','#ffe3ef'],
    Lilac:['#6d55a3','#c7acef','#f2e4ff'],
    Mint:['#207971','#96dbbf','#e2f8eb']
  }[colour]
  place(c,hip.x,hip.y,size,Math.atan2(shoulder.x-hip.x,hip.y-shoulder.y),()=>{
    path(c,'M-28 -94 Q-17 -98 -10 -81 Q0 -74 10 -81 Q17 -98 28 -94 L29 -68 Q19 -60 23 -44 L30 -1 Q0 14 -30 -1 L-23 -44 Q-19 -60 -29 -68Z',shade(c,-100,106,bodice,tulle))
    path(c,'M-27 -14 Q0 -4 27 -14 L76 24 Q59 41 40 34 Q21 46 0 39 Q-22 47 -41 34 Q-61 40 -76 24Z',shade(c,-14,62,tulle,edge))
    path(c,'M-28 -12 Q0 -4 28 -12 L68 13 Q49 29 30 23 Q14 34 0 27 Q-18 34 -33 23 Q-56 30 -68 13Z',tulle)
    stroke(c,'M-29 -10 Q0 0 29 -10',5,bodice)
    stroke(c,'M-15 -6 Q-24 13 -37 20 M0 -4V23 M15 -6 Q24 13 37 20',1.7,edge)
    star(c,0,-67,6,edge)
  })
  if(!camera){
    for(let i=0;i<2;i++){
      const hand=p[15+i]
      line(c,p[13+i],hand,size*18,playerSkin[0])
      oval(c,hand.x,hand.y,size*12,size*11,playerSkin[0])
      const foot=p[31+i]
      oval(c,foot.x,foot.y,size*15,size*7,bodice,(i===0?1:-1)*.12)
      oval(c,foot.x,foot.y-size*2,size*12,size*5,tulle)
    }
    const head=p[0]
    oval(c,head.x+size*22,head.y-size*28,size*10,size*11,'#29203b')
    oval(c,head.x+size*16,head.y-size*23,size*6,size*4,tulle)
  }
}

export function drawWings(c:C,p:Pose,mask:HTMLCanvasElement|null,w:number,h:number){
  if(!seen(p[11])||!seen(p[12]))return
  const center=mid(p[11],p[12])
  const size=seen(p[23]) && seen(p[24])?torso(p):Math.max(12,distance(p[11],p[12])*1.15)
  const open=seen(p[15]) && seen(p[16])?Math.min(1,distance(p[15],p[16])/(2.5*size)):.5
  const s=Math.min(size/132,w/470)
  for(let i=0;i<2;i++){
    const side=Math.sign(p[11+i].x-center.x)||(i?1:-1)
    const lift=seen(p[15+i])?Math.max(-1,Math.min(1,(p[11+i].y-p[15+i].y)/size)):0
    place(c,center.x,center.y+size*.34,s*1.5,side*(-.32*lift+.05),()=>{
      c.scale(side*(.65+.58*open+.27*lift),1);wing(c)
    })
  }
  if(mask) {
    c.save();c.globalCompositeOperation='destination-out';c.drawImage(mask,0,0,w,h);c.restore()
  }
}
function line(c:C,a:Point,b:Point,width:number,color:string) {
  c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.lineCap='round'
  c.lineWidth=width;c.strokeStyle=color;c.stroke()
}
export function drawFigure(c:C,p:Pose,type:'puppet'|'skeleton'|'robot'|'dino'|'child'|'outline',tone=0){
  const chest=mid(p[11],p[12]), hip=mid(p[23],p[24])
  const d=torso(p)
  const skeleton=type==='skeleton'
  const color={puppet:'#ef7631',robot:'#9bb7fb',dino:'#31b993',skeleton:white,child:['#865ad4','#018579','#e24b73','#3873d3'][tone],outline:'#55dacb'}[type]
  const skin=type==='child'?playerSkin[tone]:color
  const size=skeleton ? .105 : type==='outline' ? .052 : .22
  function limb(a:number,b:number) {
    if(p[a].visibility<.2 || p[b].visibility<.2)return
    const radius=d*size
    const fill=a>=13 && a<=14?skin:color
    line(c,p[a],p[b],radius*1.26,'#271e4444')
    line(c,p[a],p[b],radius,fill)
    if(skeleton || type==='outline') {
      oval(c,p[a].x,p[a].y,radius*.78,radius*.78,white)
      oval(c,p[b].x,p[b].y,radius*.78,radius*.78,white)
    } else if(b===15||b===16||b>28) {
      oval(c,p[b].x,p[b].y,d*.145,d*.14,b>28?'#39335a':skin)
    }
  }
  for(const [a,b] of [[23,25],[24,26],[25,27],[26,28],[27,31],[28,32],[11,13],[12,14]])limb(a,b)
  if(type==='outline'){
    limb(13,15);limb(14,16)
    for(const [a,b] of [[11,12],[12,24],[24,23],[23,11]])line(c,p[a],p[b],d*.04,color)
    return
  }
  line(c,chest,p[0],d*(skeleton ? .1 : .19),skin)
  place(c,chest.x,chest.y,d/100,Math.atan2(chest.x-hip.x,hip.y-chest.y),()=>{
    if(skeleton) {
      stroke(c,'M0 -26V100 M-41 0H41 M-27 100H27',11,white)
      for(const y of [11,25,39,53])stroke(c,'M-32 '+y+'q32 15 64 0',7,white)
      path(c,'M-33 87 Q0 99 33 87 L25 113 H-25Z',white)
    } else {
      box(c,-42,-7,84,124,36,shade(c,0,140,color,'#251246'))
      box(c,-42,-7,84,113,36,color)
      if(type==='puppet') {
        oval(c,0,61,27,40,white)
        path(c,'M-45 0H45L6 46Z','#137f7f')
      } else star(c,0,50,24,'#ffdf67')
    }
  })
  const tilt=Math.atan2((p[8].y-p[7].y)*Math.sign(p[8].x-p[7].x), Math.abs(p[8].x-p[7].x))
  place(c,p[0].x,p[0].y,d/(type==='puppet'?144:150),tilt,()=>{
    if(type==='child')child(c,tone)
    else ({skeleton:skull,puppet:fox,robot,dino:dinosaur})[type](c)
  })
  // Hands cross in front of the body when the child claps.
  limb(13,15);limb(14,16)
}
export function accessory(c:C,p:Pose,item:string){
  if(item==='Plain')return
  const head=p[0], d=torso(p)
  place(c,head.x,head.y,d/130,0,()=>{
    if(item!=='Stars'){
      // Wearables sit on the face plane. A hand closer to the camera cuts
      // a hole in the accessory layer while leaving the player image intact.
      const occlusion=new Path2D()
      occlusion.rect(-145,-150,290,285)
      for(const i of [15,16]){
        if(p[i].visibility<.55 || p[i].z >= head.z-d*.08)continue
        const x=(p[i].x-head.x)*130/d, y=(p[i].y-head.y)*130/d
        if(Math.abs(x)>95 || y < -122 || y>35)continue
        occlusion.moveTo(x+18,y);occlusion.ellipse(x,y,18,24,0,0,Math.PI*2)
      }
      c.clip(occlusion,'evenodd')
    }
    if(item==='Crown') {
      path(c,'M-39 -53 L-46 -89 L-17 -72 L0 -101 L17 -72 L46 -89 L39 -53Z','#ffd045')
      box(c,-40,-58,80,10,4,'#ef941b')
      star(c,0,-73,11,white)
    } else if(item==='Halo') {
      c.beginPath();c.ellipse(0,-77,43,10,0,0,Math.PI*2)
      c.strokeStyle='#b97625';c.lineWidth=10;c.stroke()
      c.strokeStyle='#ffe06f';c.lineWidth=5;c.stroke()
    } else if(item==='Glasses'){
      box(c,-57,-18,114,7,4,ink)
      for(const x of [-30,30]){box(c,x-23,-20,46,33,13,ink);oval(c,x-6,-9,10,3,'#b1caff',-.56)}
    } else {
      for(const i of [15,16])star(c,p[i].x*130/d-head.x*130/d,p[i].y*130/d-head.y*130/d,31,'#ffcc33')
    }
  })
}
export function pointer(c:C,p:Pose,feet=false,color='#13a698'){
  for(const i of feet?[15,16,31,32]:[15,16]){
    if(p[i].visibility<.48)continue
    const {x,y}=p[i]
    const r=Math.min(17,Math.max(8,distance(p[11],p[12])*.12))
    oval(c,x,y,r,r,white);oval(c,x,y,r*.77,r*.77,color)
  }
}
