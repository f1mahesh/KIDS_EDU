type C = CanvasRenderingContext2D
type Paint = string | CanvasGradient
const tau = Math.PI * 2

function fade(c:C,y:number,end:number,...stops:string[]) {
  const gradient=c.createLinearGradient(0,y,0,end)
  stops.forEach((color,i)=>gradient.addColorStop(i/(stops.length-1),color))
  return gradient
}
function oval(c:C,x:number,y:number,rx:number,ry:number,fill:Paint,angle=0) {
  c.fillStyle=fill
  c.beginPath()
  c.ellipse(x,y,rx,ry,angle,0,tau)
  c.fill()
}
// The same fine wing markings and foliage are drawn at many different scales.
const paths=new Map<string,Path2D>()
function pathFor(d:string) {
  let path=paths.get(d)
  if(!path)paths.set(d,path=new Path2D(d))
  return path
}
function shape(c:C,fill:Paint,d:string) {
  c.fillStyle=fill
  c.fill(pathFor(d))
}
function sparkle(c:C,x:number,y:number,r:number) {
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  shape(c,'#fffef4','M0 -1.28 Q.1 -.12 1 0 Q.1 .12 0 1.28 Q-.1 .12 -1 0 Q-.1 -.12 0 -1.28')
  c.restore()
}

// Origin at the shoulders, extending to the right. The pose renderer mirrors
// this for the other arm, and cuts out the child's silhouette after drawing.
export function wing(c:C) {
  c.save()
  // Two scalloped lobes with a dark, high contrast rim for the live camera.
  const contour='M0 5 C12 -45 60 -90 99 -86 C123 -84 127 -65 116 -47 Q122 -28 103 -17 Q99 0 81 6 Q101 13 96 31 Q108 50 93 57 Q92 77 77 77 Q62 94 45 80 C27 68 9 40 0 12Z'
  c.strokeStyle='#fff9eec9'
  c.lineWidth=3
  c.stroke(pathFor(contour))
  shape(c,fade(c,-85,87,'#623891','#421f68','#604297'),contour)
  shape(c,fade(c,-80,4,'#fe98c6','#ff608f','#ffb835'),'M5 4 C21 -45 80 -86 103 -79 Q117 -74 104 -55 Q104 -40 91 -29 Q88 -15 70 -9 Q48 1 5 4')
  shape(c,fade(c,5,76,'#7df9da','#18cbd7','#9777fb'),'M4 10 Q45 1 71 10 Q89 16 84 32 Q95 48 79 52 Q78 68 64 68 Q47 80 28 53 Q16 40 4 10')
  // Curved cells follow the shape of each lobe.
  shape(c,fade(c,-65,-2,'#fff2b5','#ffac4b'),'M12 -5 Q51 -61 96 -66 Q74 -27 12 -5 M20 0 Q69 -17 96 -51 Q86 -15 53 -6Z')
  shape(c,'#f34287','M8 0 Q38 -49 79 -55 Q54 -23 8 0')
  shape(c,'#ffc3b2','M16 -9 Q39 -41 63 -46 Q41 -25 16 -9')
  shape(c,'#ffda86','M9 -3 Q35 -62 89 -75 Q51 -59 9 -3')
  shape(c,'#7245a5','M1 5 Q69 -16 103 -57 Q77 -16 19 4 M5 8 Q62 8 80 48 Q51 13 5 11')
  shape(c,fade(c,18,67,'#5d64d9','#dc91ff'),'M10 15 Q53 22 69 58 Q40 66 10 15')
  shape(c,'#fb83be','M16 20 Q44 29 53 49 Q32 42 16 20')
  shape(c,'#b4ffdf','M24 10 Q73 1 77 35 Q58 14 24 10')
  shape(c,'#ffefcc','M50 66 Q67 65 76 50 Q72 68 50 66')
  for(const [x,y,r] of [[114,-62,2.5],[110,-40,4],[99,-26,2.4],[88,-12,3.5],[77,-6,2],
    [89,23,2.8],[91,44,4],[80,63,3],[60,76,3.1],[46,71,1.8]]){
    oval(c,x,y,r,r,'#fff9df')
  }
  sparkle(c,66,-42,10)
  sparkle(c,51,-28,4)
  sparkle(c,57,33,7)
  c.restore()
}

function leaf(c:C,x:number,y:number,length:number,angle:number,fill:string) {
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  c.scale(length,length)
  shape(c,fill,'M0 0 Q-.48 -.42 0 -1 Q.49 -.43 0 0')
  shape(c,'#f6ffad49','M0 0 Q-.48 -.42 0 -1 Q-.11 -.47 0 0')
  c.restore()
}

function flower(c:C,x:number,y:number,r:number,petals:string) {
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  for(let i=0;i<6;i++){
    c.rotate(tau/6)
    oval(c,0,-.57,.35,.48,petals)
    oval(c,-.11,-.76,.11,.17,'#fffce759',.41)
  }
  oval(c,0,.06,.41,.4,'#e38a30')
  oval(c,0,-.03,.4,.38,'#ffcf3b')
  oval(c,-.08,-.16,.21,.1,'#fff49c',-.3)
  c.restore()
}

function cloud(c:C,x:number,y:number,s:number){
  c.save()
  c.translate(x,y)
  c.scale(s,s)
  shape(c,fade(c,-80,10,'#fffefa','#fffefabe'),
    'M-110 0 Q-116 -21 -84 -19 Q-70 -53 -44 -42 C-33 -88 38 -84 42 -39 Q72 -47 79 -20 Q110 -24 115 0 Q16 8 -110 0')
  oval(c,82,14,51,3,'#fffefab8')
  oval(c,-31,19,32,3,'#fffefab8')
  c.restore()
}

/** Cached by the Body AR stage on first render and resize. */
export function garden(c:C,w:number,h:number) {
  c.save()
  const s=h/500, width=w/s
  c.scale(s,s)
  const size=Math.min(1,width/650)
  c.fillStyle=fade(c,0,355,'#79d9f5','#b9f2f8','#fff7cd')
  c.fillRect(0,0,width,500)
  const sunX=width*.81
  const glow=c.createRadialGradient(sunX,90,10,sunX,90,175*size+12)
  glow.addColorStop(0,'#fffcad')
  glow.addColorStop(1,'#fffed700')
  oval(c,sunX,90,190*size,190*size,glow)
  oval(c,sunX,90,53*size,53*size,'#fff7b758')
  oval(c,sunX,90,41*size,41*size,'#fffcc4')
  cloud(c,width*.17,109,size*.93)
  cloud(c,width*.76,127,size*.64)
  cloud(c,width*.98,193,size)
  cloud(c,0,196,size*.6)

  c.save()
  c.scale(width/1000,1)
  shape(c,fade(c,155,355,'#8ecfce','#daefd1'),
    'M0 156 Q42 157 116 212 C208 269 221 95 358 227 S563 280 700 202 Q759 162 817 207 Q879 254 1000 139 V500 H0Z')
  shape(c,fade(c,206,350,'#62beb7','#bcdfae'),
    'M0 236 Q91 179 198 249 C340 343 411 168 533 266 Q680 360 844 244 Q909 207 1000 213 V500 H0Z')
  shape(c,fade(c,252,360,'#7ccf92','#bce18d'),
    'M0 254 Q94 263 220 302 T590 315 Q939 221 1000 302 V500 H0Z')
  c.restore()
  for(const side of [-1,1]){
    c.save()
    if(side===1){c.translate(width,0);c.scale(-1,1)}
    for(let i=0;i<10;i++){
      const x=i*width*.035
      const y=279+i*6+side*4
      const height=size*(1-i*.065)*(100+26*Math.sin(i*71+side))
      oval(c,x,y,height*.22,height,i%2?'#58b399':'#6fc6a6')
      oval(c,x-height*.07,y-height*.5,height*.07,height*.32,'#e5ffae29',.14)
      leaf(c,x,y+12,height*.8,-.04,'#52ae8f')
    }
    c.restore()
  }
  c.save()
  c.scale(width/1000,1)
  shape(c,fade(c,264,394,'#a5dd64','#58b675'),
    'M0 272 C206 257 346 384 646 321 Q888 262 1000 280 V500 H0Z')
  shape(c,fade(c,305,500,'#c9eb72','#7fd179','#40b48a'),
    'M0 388 Q317 304 575 361 Q760 333 1000 307 V500 H0Z')
  shape(c,'#fff18868','M0 388 Q317 304 590 364 Q311 326 0 407Z')
  shape(c,'#f0fda56b','M575 361 Q760 333 1000 307 L1000 328 Q760 339 575 361')
  c.restore()
  // Fixed positions keep the local meadow stable on each redraw.
  for(let i=0;i<190;i++){
    const x=width*((i*217)%593)/593,y=365+(i*83)%134
    const r=size*(y-300)*.028
    if(i%8===0 && Math.abs(x-width*.5)>width*.18)flower(c,x,y,r*1.45,i%16?'#fffced':'#ff98ae')
    else if(i%5===0) {
      leaf(c,x,y,3*r,-.51,'#46ae7999')
      leaf(c,x,y,4*r,.42,'#46ae7999')
    } else oval(c,x,y,2*r,.62*r,i%3?'#eaffaa6e':'#2288563d',Math.sin(i*.22)*.3)
  }
  for(const side of [-1,1]){
    c.save()
    if(side===1){c.translate(width,0);c.scale(-1,1)}
    c.translate(0,500)
    c.scale(size,size)
    for(let i=0;i<9;i++){
      const x=i*31
      const height=(103-9*i)*(1+.24*Math.sin(side+i*4))
      oval(c,x,6,49,height,i%2?'#2da88c':'#49bd88')
      leaf(c,x,11,height*1.49,.46,'#6dcc81')
      leaf(c,x,14,height*1.17,-.41,'#238b79')
      leaf(c,x+5,7,height*.86,.18,'#559d62')
      if(i%2===0)flower(c,x+8,-height*.64,17-i,side===1?'#fffdf1':'#ff9bad')
      else flower(c,x+15,-height*1.08,12-i,'#fff7cb')
    }
    for(let i=0;i<5;i++)leaf(c,i*14,18,76-i*5,.21*i,i%2?'#0a8677':'#249977')
    c.restore()
  }
  for(const [x,y,r] of [[.27,64,6],[.11,167,8],[.87,196,5],[.92,91,6],[.3,167,4]])sparkle(c,width*x,y,r*size)
  c.restore()
}

const blossoms=[
  [.12, .68,'#ff6893','#862c74'],
  [.88, .71,'#ffc23e','#97395e'],
  [.24, .82,'#b590ff','#563481'],
  [.76, .83,'#ff738c','#862c74'],
  [.33, .9,'#78defe','#375492']
] as const

/** Only the earned flowers and their visitors need to move each frame. */
export function blooms(c:C,w:number,h:number,count:number,age:number,time:number,reduced:boolean,camera:boolean) {
  const r=Math.min(w*.045,h*.066,camera?27:38)
  for(let i=0;i<Math.min(count,blossoms.length);i++){
    const [u,v,petals,ink]=blossoms[i]
    const t=i===count-1 && !reduced?age:Infinity
    const grow=1-Math.pow(1-Math.min(1,t/.7),3)
    const sway=reduced?0:Math.sin(2*time+i)
    const stem=h*(1-v)*grow
    c.save()
    c.translate(w*u,h-stem)
    c.lineCap='round'
    c.lineWidth=r*.23
    c.strokeStyle='#126953'
    c.beginPath()
    c.moveTo(0,0)
    c.quadraticCurveTo(-r,stem*.65,0,stem+6)
    c.stroke()
    leaf(c,-r*.44,stem*.8,r*1.66*grow,1,'#3cb779')
    leaf(c,-r*.29,stem*.6,r*1.24*grow,-1.1,'#078867')
    c.scale(grow,grow)
    const pulse=t<1?Math.sin(Math.PI*t):0
    flower(c,0,0,r*(1.14+pulse*.24),'#fffef5')
    flower(c,0,0,r*(1+pulse*.24),petals)
    if(t<1)for(let j=0;j<7;j++)sparkle(c,Math.sin(j*2.4)*r*(1+t*2),Math.cos(j*2.4)*r*(1+t*2),r*.32*pulse)
    c.translate(r*.39*sway,-r*(2.1+sway*.21))
    c.rotate((u>.5?1:-1)*.25+sway*.1)
    const spread=reduced?1:.77+.23*Math.sin(7*time+i)
    for(const side of [-1,1]){
      c.save()
      c.scale(r*side*spread,r)
      oval(c,.41,-.22,.55,.33,ink,-.78)
      oval(c,.41,-.24,.44,.24,petals,-.78)
      oval(c,.36,.31,.33,.24,ink,.82)
      oval(c,.36,.32,.23,.15,'#ffca68',.82)
      oval(c,.58,-.41,.08,.08,'#fffce3')
      c.restore()
    }
    oval(c,0,0,r*.1,r*.4,ink)
    c.restore()
  }
}
