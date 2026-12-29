import { balletLessons, bones, planets, type Options } from './activities.ts'
import { distance, isBalletMove, matches, mid, moves, seen, torso, type Pose, type Point, type Move } from './pose.ts'
import { fitFrame } from './tracking/players.ts'
import { crossing, danceMoves, dancePatterns, IslandInput, levels, type DanceMove, type Question } from './lessons.ts'

export type Target = {label:string; x:number; y:number; radius:number}
export type Bounds = {x:number; y:number; w:number; h:number}
const clamp = (v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v))
export const playerColors = ['#16a09a','#8653dc','#d74a6b','#287ad3']

export function videoRect(width:number,height:number,videoWidth:number,videoHeight:number):Bounds {
  const {x,y,width:w,height:h}=fitFrame(videoWidth||width,videoHeight||height,width,height)
  return {x,y,w,h}
}

export class Round {
  readonly options:Options
  readonly total:number
  readonly id:Options['activity']['id']
  readonly held:number[]
  readonly actions:Move[]
  readonly changed:number[]
  readonly previous:Move[]
  readonly done:boolean[]
  readonly patterns?:DanceMove[][]
  readonly crossings?:Question[]
  readonly islands=new IslandInput()
  private demoStart=0
  private danceHold?:DanceMove
  private danceBlocked?:DanceMove
  now=0
  index=0
  hitAt=-Infinity
  missAt=-Infinity
  fact=''
  miss=''
  sequence=0
  freestyle=false
  targets:Target[]=[]
  private blocked = -1
  private contact = 0
  private touching = -1
  private feet:Point[]=[]
  private startFeet:Point[]=[]
  private nextAt=0
  private board: string[] = []
  private lastObservation = -Infinity
  private release: boolean[]
  private reachOrigin?: Point
  private misses = 0
  private missedPrompts = new Set<string>()
  seated = false
  private ball?:Target
  private lastLayout=''
  constructor(options:Options) {
    this.options={...options,routine:options.seated?options.routine.filter(move=>move!=='plie').map(move=>move==='knee'?'wave':move):options.routine}
    this.seated=Boolean(options.seated)
    this.id=options.activity.id
    if(this.id==='wings'){
      this.freestyle=options.dance==='free'
      if(options.dance==='patterns'){
        this.patterns=dancePatterns(options.variant)
        this.options.routine=this.patterns.map(row=>row[row.length-1])
      }
    }
    if(this.id==='lava')this.crossings=Array.from({length:5},(_,i)=>crossing(options.level??0,i,options.variant))
    this.total=this.options.routine.length || this.crossings?.length || ({planets:planets.length,letters:options.word.length,
      skeleton:bones.length,football:5} as Partial<Record<typeof this.id,number>>)[this.id]!
    this.actions=Array(options.players).fill('rest')
    this.previous=[...this.actions]
    this.changed=Array(options.players).fill(-Infinity)
    this.held=Array(options.players).fill(0)
    this.done=Array(options.players).fill(false)
    this.release=Array(options.players).fill(false)
  }
  get finished(){return this.index>=this.total}
  get showing(){return !!this.fact && !this.finished}
  get waiting(){return this.finished || this.showing}
  get step(){return Math.min(this.index,this.total-1)}
  get move(){return this.options.routine[this.step]}
  get pattern(){return this.freestyle?undefined:this.patterns?.[this.step]}
  get question(){return this.crossings?.[this.step]}
  get demoBeat(){
    if(!this.pattern || this.waiting)return -1
    const i=Math.floor((this.now-this.demoStart)/820)
    return i<this.pattern.length-1?i:-1
  }
  replayDance(){
    this.demoStart=this.now
    this.missAt=-Infinity
  }
  get retrying(){return !this.waiting && this.now-this.missAt<(this.pattern||this.question?3000:1550)}
  get selection(){
    return this.showing?this.choices().indexOf(this.answer):this.options.camera?this.islands.lane:-1
  }
  get answer() {
    switch(this.id) {
      case 'planets':return planets[this.step][0]
      case 'letters':return this.options.word[this.step]
      case 'skeleton':return bones[this.step].name
      case 'football':return 'Kick'
      case 'lava':return String(this.question!.answer)
      default:return moves[this.move]
    }
  }
  get message() {
    if(this.freestyle)return 'Make your own moves!'
    if(this.waiting)return this.fact
    if(this.retrying)return this.miss
    if(this.pattern)return this.options.camera && this.demoBeat>=0?'Watch the pattern…':'What move comes next?'
    if(this.question)return this.question.prompt
    if(this.move && this.options.camera && this.release.some(Boolean))return 'Relax, then '+this.answer.toLowerCase()
    switch(this.id){
      case 'letters':return 'Catch '+this.answer+' for '+this.options.word
      case 'planets':return 'Catch '+this.answer
      case 'skeleton':return 'Find your '+this.answer
      case 'football':return this.options.camera?(this.seated?'Reach for the ball':'Move your foot through the ball'):'Tap the ball to kick'
      case 'family':return 'Everyone • '+this.answer
      default:return this.answer
    }
  }
  get speech(){
    if(this.waiting || this.retrying)return this.message
    if(this.pattern)return this.pattern.slice(0,-1).map(m=>moves[m]).join('. ')+'. What move comes next?'
    return this.question?.spoken??this.message
  }
  get practiceNote(){
    if(this.question)return levels[this.options.level??0]+' · '+this.total+' crossings'
    if(this.pattern)return 'Can you invent a new dance that repeats?'
    if(!this.misses)return 'You completed every prompt without a retry.'
    return this.misses+' '+(this.misses===1?'retry':'retries')+' this round. Practise '+[...this.missedPrompts].slice(0,3).join(', ')+'.'
  }
  get result(){
    if(this.id==='lava')return 'Pip crossed all five islands!'
    if(this.pattern)return 'You grew five flowers!'
    if(this.id==='ballet')return 'You danced '+this.total+' ballet shapes!'
    if(this.move)return this.total+' moves together!'
    switch(this.id) {
      case 'letters':return 'You spelled '+this.options.word+'!'
      case 'planets':return 'All eight planets in order!'
      case 'skeleton':return 'You found four bones!'
      default:return 'Five goals!'
    }
  }
  choices() {
    if(this.question)return this.question.numbers.map(String)
    if(this.id==='skeleton')return bones.map(b=>b.name)
    if(this.id==='football')return ['Kick']
    if(this.board.length)return this.board
    const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    const all=this.id==='planets'?planets.map(p=>p[0]):Array.from(alphabet)
    const i=all.indexOf(this.answer)
    const alternatives=all.filter((_,index)=>index!==i)
    const choices=[alternatives.splice(Math.floor(Math.random()*alternatives.length),1)[0],
      alternatives[Math.floor(Math.random()*alternatives.length)]]
    choices.splice(Math.floor(Math.random()*3),0,this.answer)
    this.board=choices
    return choices
  }
  private fail(message:string) {
    this.misses++
    this.missedPrompts.add(this.answer)
    this.miss=message
    this.missAt=this.now
    this.sequence++
  }
  private succeed(text:string) {
    this.missAt=-Infinity
    this.hitAt=this.now
    this.fact=text
    const delays:Partial<Record<typeof this.id,number>>={football:1200,planets:3900,skeleton:3900,letters:900,lava:2200,wings:this.pattern?2200:1150}
    this.nextAt=this.id==='ballet'?Infinity:this.now+(delays[this.id]??1150)
    this.sequence++
  }
  next() {
    if(!this.showing)return
    const previous=this.move
    this.index++
    this.demoStart=this.now
    this.danceHold=undefined
    this.islands.clear()
    this.board=[]
    this.reachOrigin=undefined
    this.release.fill(Boolean(previous && previous===this.move))
    if(this.finished)return
    this.fact=''
    this.held.fill(0)
    this.done.fill(false)
    this.ball=undefined
    this.feet=[]
    this.contact=0
    this.touching=-1
    this.blocked=-1
    this.targets=[]
  }
  private act(slot:number, move:Move) {
    this.previous[slot]=this.actions[slot]
    this.actions[slot]=move
    this.changed[slot]=this.now
  }
  chooseMove(slot:number,move:Move) {
    if(this.waiting || this.done[slot])return
    this.act(slot,move)
    if(this.freestyle)return
    if(this.pattern){
      this.demoStart=-Infinity
      if(move!==this.move){
        this.fail('Look at the first '+(this.step<2?'two':'three')+' moves.')
        return
      }
    }
    if(move!==this.move)this.fail('Try again • '+this.answer)
    else this.match(slot)
  }
  private match(slot:number){
    this.done[slot]=true
    this.held[slot]=1
    this.missAt=-Infinity
    if(this.pattern)this.succeed('Yes! '+this.answer+'!')
    else if(this.done.every(Boolean))this.succeed(isBalletMove(this.move)?balletLessons[this.move].feedback:
      this.id==='family'?'You did it together!':this.answer+'!')
  }
  choose(label:string) {
    if(this.waiting)return
    if(this.question){
      if(label===this.answer)this.succeed(this.question.fact)
      else this.fail(this.question.hint)
      return
    }
    if(label!==this.answer) {
      this.fail('That’s '+label+'. Find '+this.answer+'.')
      return
    }
    switch(this.id) {
      case 'football':this.act(0,'knee'); this.succeed('Goal!');break
      case 'planets':this.succeed(planets[this.index][1]);break
      case 'letters':this.succeed(this.options.word.slice(0,this.index+1).split('').join('  '));break
      case 'skeleton':this.succeed(bones[this.index].fact)
    }
  }
  resetInput() {
    this.lastObservation=-Infinity
    this.islands.reset()
    this.danceHold=undefined
    this.reachOrigin=undefined
    this.feet=[]
    this.ball=undefined
    this.touching=this.blocked=-1
    this.contact=0
    this.held.forEach((_,i)=>{if(!this.done[i])this.held[i]=0})
  }
  tick(dt:number,poses:(Pose|null)[],area:Bounds,observed:(Pose|null)[]|null=poses) {
    this.now+=dt
    const layout=[area.x,area.y,area.w,area.h].join('/')
    if(this.lastLayout!==layout){this.lastLayout=layout; this.resetInput()}
    if(this.showing && this.now>=this.nextAt)this.next()
    if(this.waiting || this.freestyle)return
    const gap=this.now-this.lastObservation
    const evidence=observed && gap<=240 ? Math.min(gap,150) : 0
    if(observed)this.lastObservation=this.now
    if(gap>240){
      this.islands.clear()
      this.held.forEach((_,i)=>{if(!this.done[i])this.held[i]=0})
      this.contact=0
      this.touching=-1
    }
    if(this.question){
      if(this.options.camera && observed){
        const lane=this.islands.sample(observed[0],evidence,this.seated)
        this.held[0]=this.islands.hold
        if(lane!==-1)this.choose(this.choices()[lane])
      }
      return
    }
    if(this.pattern){
      if(!this.options.camera){
        const beat=this.demoBeat
        const release=beat>=0 && this.pattern[beat]===this.pattern[beat+1] && (this.now-this.demoStart)%820>=560
        const pose=release?'rest':this.pattern[beat]??'rest'
        if(this.demoStart!==-Infinity && pose!==this.actions[0])this.act(0,pose)
      }else if(observed && this.demoBeat<0){
        // Score deliberate attempts equally. Watching the hold meter alone
        // must not reveal which of the three moves fits the pattern.
        const p=observed[0]
        const move=danceMoves.find(m=>matches(p,m,this.seated))
        if(p && [15,16].every(i=>seen(p[i])) && move!==this.danceBlocked)this.danceBlocked=undefined
        if(move!==this.danceHold)this.held[0]=0
        this.danceHold=move
        if(move && !this.danceBlocked){
          this.held[0]=Math.min(1,this.held[0]+evidence/550)
          if(this.held[0]>=1-1e-9){
            this.danceBlocked=move
            this.held[0]=0
            this.chooseMove(0,move)
          }
        }
      }
      return
    }
    if(this.move){
      if(!this.options.camera || !observed)return
      if(this.options.players>1 && observed.filter(Boolean).length!==this.options.players){
        this.done.fill(false)
        this.held.fill(0)
        return
      }
      observed.forEach((p,i)=>{
        if(this.done[i])return
        const matching=matches(p,this.move,this.seated)
        const releaseJoints=this.move==='knee'?[25,26]:[15,16]
        if(!matching && p && releaseJoints.every(j=>seen(p[j])))this.release[i]=false
        this.held[i]=matching && !this.release[i]?Math.min(1,this.held[i]+evidence/(this.id==='ballet'?1000:480)):0
        if(this.held[i]>=1-1e-9)this.match(i)
      })
      return
    }
    const p=poses[0]
    if(!p) {this.resetInput();this.targets=[];return}
    if(this.id==='football' && !this.seated)return this.kick(this.options.camera ? observed?.[0] : p,area)
    this.place(p,area)
    if(!this.options.camera || !observed)return
    const current=observed[0]
    if(!current){this.touching=-1;this.contact=0;return}
    const hands=this.id==='letters' && !this.seated?[15,16,31,32,27,28]:[15,16]
    const hits=this.targets.map((t,i)=>({t,i})).filter(({t})=>hands.some(i=>seen(current[i]) &&
      Math.hypot(t.x-current[i].x,t.y-current[i].y) < t.radius+torso(current)*.11))
    // The other hand might still be resting on the previous target.
    const hit=(hits.find(({t})=>t.label===this.answer)??hits[0])?.i??-1
    if(hit!==this.touching) {
      this.touching=hit
      this.contact=0
      this.blocked=-1
      return
    }
    if(hit<0 || hit===this.blocked)return
    this.contact+=evidence
    if(this.contact>=(this.id==='skeleton'?400:135)) {
      this.blocked=hit
      this.choose(this.targets[hit].label)
    }
  }
  private place(p:Pose,{x,y,w,h}:Bounds) {
    const radius=clamp(Math.min(w*.121,h*.094)+Math.min(12,this.misses*4),23,60)
    if(this.id==='skeleton'){
      this.targets=bones.map(({name,joints})=>{
        const points=joints.map(j=>p[j])
        const center=points.reduce((a,b)=>({x:a.x+b.x,y:a.y+b.y}),{x:0,y:0})
        const radius=name==='skull' ? torso(p)*.43 :
          name==='kneecap' ? clamp(torso(p)*.16,11,29) : clamp(torso(p)*.22,14,35)
        const spot={label:name,x:center.x/joints.length,y:center.y/joints.length,radius}
        if(name==='ribs'){
          const shoulders=mid(p[11],p[12])
          spot.x+=(shoulders.x-spot.x)*.35
          spot.y+=(shoulders.y-spot.y)*.35
        }
        return spot
      })
      // Either knee counts. A tiny skeleton on a narrow camera feed still has two targets.
      this.targets[3].x=p[25].x;this.targets[3].y=p[25].y
      this.targets.push({...this.targets[3],x:p[26].x,y:p[26].y})
      return
    }
    if(this.options.camera){
      const shoulder=mid(p[11],p[12])
      this.reachOrigin??=shoulder
      const center=this.reachOrigin
      const length=this.seated?distance(p[11],p[12])*1.15:torso(p)
      const spread=Math.min(w*.33,Math.max(length*.9,radius*1.08))
      const top=clamp(center.y-length*.73,y+radius+8,y+h-radius)
      const middle=clamp(center.y+length*.4,y+radius+8,y+h-radius)
      const horizontal=clamp(center.x,x+radius+spread,x+w-radius-spread)
      this.targets=this.choices().map((label,i)=>({label,radius,x:horizontal+(i-1)*spread,y:i===1?top:middle}))
      return
    }
    const base=this.id==='letters' && this.index%2 ? .69:.39
    const span=Math.min(w*.33,h*.315)
    this.targets=this.choices().map((label,i)=>({
      label, radius, x:x+w/2+(i-1)*span, y:y+Math.max(radius+6,h*(i===1 ? .118 : base))
    }))
  }
  private kick(p:Pose|null|undefined,{x,y,w,h}:Bounds) {
    if(!p)return
    if(!seen(p[27]) || !seen(p[28])){this.resetInput();this.targets=[];return}
    const feet=[p[27],p[28],p[31],p[32]]
    const radius=clamp(Math.min(w*.085,torso(p)*.27),23,47)
    if(!this.ball){
      const base=mid(p[27],p[28])
      const dir=this.index%2?1:-1
      this.startFeet=feet.map(pt=>({...pt}))
      this.ball={label:'Kick',radius,x:clamp(base.x+dir*torso(p)*.75,x+radius,x+w-radius),
        y:clamp(base.y-torso(p)*.23,y+radius,y+h-radius-3)}
    }
    const ball=this.ball
    this.targets=[ball]
    if(this.options.camera && feet.some((pt,i)=>seen(pt) && seen(this.feet[i]) &&
      distance(this.startFeet[i],pt)>torso(p)*.13 &&
      distance(this.feet[i],pt)>Math.max(1.6,torso(p)*.018) &&
      Math.hypot(ball.x-pt.x,ball.y-pt.y)<radius*1.38))this.choose('Kick')
    this.feet=feet
  }
}
