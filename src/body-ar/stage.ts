import type { AvatarStage } from './avatars'
import type { Expression } from './tracking/worker'
import { BodyTracker } from './tracking'
import { Round, videoRect, playerColors } from './game'
import { mannequin, blend, seen, mid, type Pose } from './pose'
import { accessory, backdrop, ball, drawDancer, drawFigure, drawWings, oval, planet, pointer, star, type BalletColour } from './art'
import { planets } from './activities'
import { blooms } from './garden'

export function prepare(el:HTMLCanvasElement,w:number,h:number) {
  const scale=Math.min(2,window.devicePixelRatio || 1)
  if(el.width!==Math.round(w*scale) || el.height!==Math.round(h*scale)) {
    el.width=Math.round(w*scale);el.height=Math.round(h*scale)
  }
  const ctx=el.getContext('2d')!
  ctx.setTransform(scale,0,0,scale,0,0)
  ctx.clearRect(0,0,w,h)
  return ctx
}

type Elements = { video:HTMLVideoElement; back:HTMLCanvasElement; art:HTMLCanvasElement; model:HTMLCanvasElement }
const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches
export class Stage {
  private round:Round
  private el:Elements
  private update:()=>void
  private tracker?:BodyTracker
  private frameId=0
  private last=0
  private lastPaint=0
  private signature=''
  private lastSize=''
  private closed=false
  private lastCue=''
  private reduced=reduced()
  private status=''
  private active=false
  private model?:AvatarStage
  private cue:(line:string)=>void
  loading=false
  fit=false
  manualFit=false
  gestures=false
  garden=true
  expressions=false
  classroom=false
  private expression?:Expression
  private lastHands?:Pose
  private lastTracking=-Infinity
  private renderInterval=0
  private lastAction=0
  private gestureSince=0
  private gestureBlocked=true
  paused=false
  notice=''
  costume='Plain'
  balletColour:BalletColour='Rose'
  imported=false
  canLoad=false

  constructor(round:Round,elements:Elements,update:()=>void,cue:(line:string)=>void){
    this.round=round
    this.el=elements
    this.update=update
    this.cue=cue
    this.fit=round.options.players>1 || round.id==='lava' || !!round.pattern
  }

  start(){
    const g=this.round
    if(g.id==='dino'||g.id==='robot'){
      void import('./avatars').then(({AvatarStage})=>{
        if(this.closed)return
        this.model=new AvatarStage(this.el.model)
        this.canLoad=true
        this.update()
      }).catch(()=>{this.notice='3D is unavailable. Playing with the illustrated puppet.';this.update()})
    }
    if(g.options.camera)void this.open()
    this.frameId=requestAnimationFrame(this.frame)
  }
  private off() {
    this.tracker?.dispose()
    this.tracker=undefined
    this.active=this.loading=false
    this.expression=undefined
    this.lastHands=undefined
    this.status=''
    this.round.resetInput()
  }
  touch(message=''){
    this.off()
    this.round.options.camera=false
    this.notice=message
    this.update()
  }
  async open() {
    this.off()
    const {options,id}=this.round
    this.notice=''
    options.camera=true
    this.loading=true
    this.lastAction=performance.now()
    this.gestureBlocked=true
    this.gestureSince=0
    const tracker=this.tracker=new BodyTracker(this.el.video)
    this.update()
    try {
      await tracker.start({people:options.players,mask:id==='wings',rear:options.rear,expressive:this.expressions && options.players===1})
      if(this.tracker!==tracker)return
      this.loading=false
      this.active=true
      this.last=0
      this.update()
    } catch(e) {
      if(this.tracker!==tracker)return
      const denied=e instanceof DOMException && e.name==='NotAllowedError'
      this.touch(denied?'Camera permission was denied. Try the buttons below.':
        'Camera unavailable. Play with the buttons or try the camera again.')
    }
  }
  pause(on:boolean){
    if(this.round.finished || this.paused===on)return
    this.paused=on
    if(on)this.off()
    else if(this.round.options.camera)void this.open()
    this.update()
  }
  async load(file:File) {
    try {
      await this.model!.load(file)
      this.imported=true;this.notice='Your character is ready.'
    }catch{
      this.notice='Choose a self-contained GLB with a Mixamo skeleton.'
    }
    if(!this.closed)this.update()
  }
  reset(){
    this.model?.reset();this.imported=false;this.notice='';this.update()
  }
  dispose(){
    this.closed=true
    cancelAnimationFrame(this.frameId)
    this.off()
    this.model?.dispose()
  }
  get prompt(){
    if(this.loading)return 'Opening the camera…'
    return this.notice || this.status
  }
  advance(){
    this.round.next()
    if(this.round.finished){
      this.off()
      this.cue(this.round.result)
    }
    this.update()
  }

  private frame=(time:number)=>{
    if(this.closed)return
    this.frameId=requestAnimationFrame(this.frame)
    const {back,art,video}=this.el
    const g=this.round, {camera,players}=g.options
    const w=art.clientWidth,h=art.clientHeight
    const dt=this.last?Math.max(0,Math.min(100,time-this.last)):0
    this.last=time
    if(!w || !h || this.paused || this.loading || g.finished)return
    const size=[w,h,camera].join('/')
    if(size!==this.lastSize){
      const c=prepare(back,w,h)
      backdrop(c,g.id,w,h)
      if(!camera && !g.question) {
        const bodies=g.id==='copy'?2:players
        const height=g.id==='wings'?Math.min(h*.87,w*.85):Math.min(h,w/bodies*1.18)
        for(let i=0;i<bodies;i++)oval(c,w*(i+.5)/bodies,h*.6+height*.34,Math.min(w/bodies*.31,h*.215),height*.034,'#29325b25')
      }
      this.lastSize=size
    }
    let poses:(Pose|null)[],mask:HTMLCanvasElement|null=null
    let observed:(Pose|null)[]|null=null
    if(this.active){
      try{
        const result=this.tracker!.sample(time,w,h,this.fit)
        poses=result.poses;mask=result.mask;observed=result.observed
        this.expression=result.expression
        if(observed){
          this.renderInterval=time-this.lastTracking>115 && time-this.lastTracking<1000?40:0
          this.lastTracking=time
        }
      }catch{
        this.touch('Camera stopped. Keep playing with the buttons.')
        return
      }
      const required=g.seated?[0,11,12]:[0,11,12,23,24]
      if((g.id==='football' && !g.seated)||g.move==='knee'||g.move==='plie')required.push(27,28)
      const cropped=(p:Pose)=>required.some(i=>
        p[i].x<5 || p[i].x>w-5 || p[i].y<5 || p[i].y>h-5 || !seen(p[i]))
      const handsClipped=(p:Pose)=>Boolean(g.move || g.question) && [15,16].some(i=>seen(p[i]) &&
        (p[i].x<0 || p[i].x>w || p[i].y<0 || p[i].y>h))
      if(!this.fit && !this.manualFit && poses.some(p=>p && (cropped(p) || handsClipped(p)))){
        this.fit=true
        g.resetInput()
        this.update()
        return
      }
      observed=observed?.map(p=>p && !cropped(p)?p.map(point=>
        point.x>=0 && point.x<=w && point.y>=0 && point.y<=h ? point : {...point,visibility:0}):null) ?? null
      const count=poses.filter(p=>p && !cropped(p)).length
      this.status=count<players?(players>1?count+' of '+players+' in view. Stand side by side.':g.id==='football' && !g.seated?'Step back until both feet show, or tap Fit.':'Move toward the centre, or tap Fit.'):
        players>1 && h>w?'Turn sideways for a larger view.':''
      const current=observed?.[0]
      if(!this.status && (g.pattern || g.question) && poses[0] && ![15,16].every(i=>seen(poses[0]![i])))this.status='Keep both hands in view.'
      if(current){
        if(!this.lastHands || [0,15,16,27,28].some(i=>seen(current[i]) &&
          Math.hypot(current[i].x-this.lastHands![i].x,current[i].y-this.lastHands![i].y)>20)){
          this.lastAction=time
          this.lastHands=current
        }
      }
      if(g.showing || g.now-g.hitAt<1500 || g.now-g.missAt<1500)this.lastAction=time
      if(time-this.lastAction>120000){
        this.pause(true)
        this.notice='Camera paused after two minutes without play.'
        this.update()
        return
      }
      if(this.gestures && observed?.[0]){
        const p=observed[0]
        const active=g.showing && [15,16].every(i=>seen(p[i]) && p[i].y<p[0].y)
        if(!active){this.gestureBlocked=false;this.gestureSince=0}
        else if(!this.gestureBlocked){
          this.gestureSince ||= time
          if(time-this.gestureSince>700){this.gestureBlocked=true;this.advance();return}
        }
      }
    }else if(g.question){
      poses=[null]
    }else {
      const coach=g.id==='copy'
      const height=g.id==='wings'?Math.min(h*.87,w*.85):Math.min(h,w/(coach?2:players)*1.18)
      poses=g.actions.map((move,i)=>{
        const cx=coach?w*.75:w*(i+.5)/players,cy=h*.5+(h-height)*.1, t=this.reduced?1:Math.min(1,(g.now-g.changed[i])/270)
        if(g.id==='football'){
          const p=mannequin(cx,cy,height,'rest')
          const progress=Math.min(1,(g.now-g.hitAt)/740)
          const lift=this.reduced?0:Math.sin(Math.PI*Math.sqrt(progress))
          const leg=g.index%2
          p[25+leg].y-=height*.12*lift
          for(const j of [27,31]){
            p[j+leg].x+=(leg===0?-1:1)*height*.064*lift
            p[j+leg].y-=height*.16*lift
          }
          return p
        }
        const target=move
        const p=mannequin(cx,cy,height,target,this.reduced?0:g.now*.006)
        return t<1?blend(mannequin(cx,cy,height,g.previous[i]),p,t*t*(3-2*t)):p
      })
    }
    const area=camera && this.fit?videoRect(w,h,video.videoWidth,video.videoHeight):{x:0,y:0,w,h}
    // Keep reach targets clear of the floating camera controls.
    if(camera && (g.id==='letters'||g.id==='planets'||g.id==='football')){
      const inset=Math.max(0,Math.min(72,h*.17)-area.y)
      area.y+=inset
      area.h-=inset*2
    }
    g.tick(dt,poses,area,observed)
    if(!g.question && (!this.renderInterval || time-this.lastPaint>=this.renderInterval)){
      this.paint(prepare(art,w,h),poses,mask,w,h)
      this.lastPaint=time
    }
    const signature=[g.index,g.message,g.sequence,g.showing,this.prompt,...g.done,g.targets.length,g.demoBeat,g.islands.lane,g.islands.lowerHands,
      ...g.held.map(v=>Math.round(v*10))].join('/')
    if(this.signature!==signature) {
      this.signature=signature
      if(g.finished)this.off()
      this.update()
    }
    const spoken=g.finished?g.result:g.speech
    if(this.lastCue!==spoken){
      this.lastCue=spoken
      this.cue(spoken)
    }
    // Keep the physical hit areas aligned without re-rendering React on every camera frame.
    if(!g.targets.length || g.waiting)return
    const buttons=art.parentElement!.querySelectorAll<HTMLButtonElement>('.ba-hit')
    g.targets.forEach((t,i)=>{
      const button=buttons[i]
      if(!button)return
      const side=Math.max(44,t.radius*2)
      button.style.cssText='left:'+t.x+'px;top:'+t.y+'px;width:'+side+'px;height:'+side+'px'
    })
  }

  private paint(c:CanvasRenderingContext2D,poses:(Pose|null)[],mask:HTMLCanvasElement|null,w:number,h:number) {
    const g=this.round,{camera}=g.options
    const t=this.reduced?0:g.now/1000
    if(g.id==='copy' && !camera){
      const size=Math.min(h,w*.59)
      const cy=h*.5+(h-size)*.1
      const target=mannequin(w*.25,cy,size,g.move,t*4)
      const progress=this.reduced?1:Math.min(1,(g.now%3200)/510,(3200-g.now%3200)/400)
      drawFigure(c,blend(mannequin(w*.25,cy,size,'rest'),target,progress),'child',1)
      if(size<h*.88){
        c.font='550 20px "Fredoka Variable", sans-serif'
        c.fillStyle=ink;c.textAlign='center'
        c.fillText('Coach',w*.25,cy-size*.53)
        c.fillText('You',w*.75,cy-size*.53)
      }
    }
    if(g.id==='dino'||g.id==='robot')this.model?.render(g.id,poses[0]??[],w,h,t,this.reduced?undefined:this.expression)
    if(g.id==='football'){
      const span=Math.min(w*.69,h*.9)
      c.save();c.translate(w*.5,h*.08)
      c.strokeStyle='#ffffffaa';c.lineWidth=2;c.beginPath()
      for(let i=-6;i<=6;i++){
        c.moveTo(span*i/12,0);c.lineTo(span*i/12,h*.22)
        if(i>=0){c.moveTo(-span/2,i*h*.22/6);c.lineTo(span/2,i*h*.22/6)}
      }
      c.stroke();c.lineWidth=7;c.strokeStyle='#fff';c.beginPath()
      c.moveTo(-span/2,h*.22);c.lineTo(-span/2,0);c.lineTo(span/2,0);c.lineTo(span/2,h*.22);c.stroke()
      c.restore()
    }
    poses.forEach((p,i)=>{
      if(!p)return
      switch(g.id){
        case 'ballet':drawDancer(c,p,camera,this.balletColour);break
        case 'dino':case 'robot':if(!this.model)drawFigure(c,p,g.id);break
        case 'skeleton':case 'puppet':drawFigure(c,p,g.id);break
        case 'wings':
          // The wing mask also cuts the player out of the meadow, so the
          // original video remains visible only inside their silhouette.
          if(this.garden && mask && seen(p[11]) && seen(p[12]))c.drawImage(this.el.back,0,0,w,h)
          drawWings(c,p,mask,w,h)
          if(!camera)drawFigure(c,p,'child')
          break
        default:
          if(!camera)drawFigure(c,p,'child',i)
          else if(g.move)drawFigure(c,p,'outline')
      }
      if(g.move)accessory(c,p,this.costume)
      if(i===0 && this.expression && !this.reduced){
        for(const hand of this.expression.hands){
          if(hand.pinch)star(c,hand.x,hand.y,16,'#ffda69')
        }
        if(this.expression.smile>.55 && (g.id==='dino'||g.id==='robot'||g.id==='puppet')){
          star(c,p[0].x-28,p[0].y-30,9,'#ffe299')
          star(c,p[0].x+28,p[0].y-32,10,'#ffe299')
        }
      }
      if(camera && g.id!=='puppet' && g.id!=='robot' && g.id!=='dino' && g.id!=='ballet')pointer(c,p,g.id==='letters'||g.id==='football',playerColors[i])
      if(g.id==='family'){
        const center=mid(p[11],p[12])
        oval(c,center.x,center.y+16,17,17,playerColors[i])
        c.fillStyle='white';c.font='bold 19px sans-serif';c.textAlign='center'
        c.fillText(g.done[i]?'✓':String(i+1),center.x,center.y+23)
      }
    })
    if(g.pattern)blooms(c,w,h,g.index+Number(g.showing),(g.now-g.hitAt)/1000,t,this.reduced,camera)
    for(const target of g.targets){
      const {x,y,radius:r,label}=target
      c.save();c.translate(x,y)
      if(g.id==='skeleton'){
        const selected=g.showing && label===g.answer
        // Outline the touch area without covering the face, ribs or joints.
        c.beginPath();c.arc(0,0,r,0,Math.PI*2)
        c.strokeStyle=selected?'#087c75':'#423050bb'
        c.lineWidth=selected?8:5;c.stroke()
        c.strokeStyle=selected?'#a0ffe0':'#ffdb63'
        c.lineWidth=selected?4:2.5;c.stroke()
        if(selected){
          c.beginPath();c.arc(0,0,r+8,0,Math.PI*2);c.lineWidth=2;c.stroke()
        }
      } else if(g.id==='football'){
        const progress=g.showing?this.reduced?1:Math.min(1,(g.now-g.hitAt)/740):0
        c.translate((w*.5-x)*progress,(h*.18-y)*progress-Math.sin(Math.PI*progress)*h*.24)
        const scale=r*(1-progress*.47)/50
        c.scale(scale,scale);c.rotate(progress*5);ball(c)
      } else {
        if(g.showing && label!==g.answer)c.globalAlpha=.3
        const bump=g.showing && !this.reduced?1+.15*Math.sin(Math.min(1,(g.now-g.hitAt)/420)*Math.PI):1
        c.scale(bump,bump)
        oval(c,0,4,r+1,r+1,'#171c5140')
        oval(c,0,0,r,r,white)
        if(g.id==='planets') {
          const i=planets.findIndex(p=>p[0]===label)
          const scale=r/(i===5?78:58)
          c.save();c.scale(scale,scale);planet(c,i);c.restore()
          c.font='600 '+Math.max(14,Math.min(18,r*.44))+'px "Fredoka Variable",sans-serif'
          const width=c.measureText(label).width+17
          c.fillStyle=ink;c.beginPath();c.roundRect(-width/2,r-6,width,25,10);c.fill()
          c.fillStyle=white;c.textAlign='center';c.fillText(label,0,r+12)
        } else {
          c.fillStyle='#5f40bd';c.font='600 '+Math.round(r*1.34)+'px "Fredoka Variable",sans-serif'
          c.textAlign='center';c.fillText(label,0,r*.45)
        }
      }
      c.restore()
    }
    if(g.showing && !this.reduced){
      const progress=Math.min(1,(g.now-g.hitAt)/900)
      c.save()
      c.globalAlpha=1-progress
      for(let i=0;i<14;i++){
        const phase=i*2.4
        star(c,w*.5+Math.cos(phase)*w*(.22+.24*progress),h*.5+Math.sin(phase)*h*(.31+.16*progress),
          8+progress*9,i%2?'#ffdc59':'#ffffff')
      }
      c.restore()
    }
  }
}
const ink='#28204a',white='#fff'
