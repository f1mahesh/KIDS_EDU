import { matches, mid, seen, type Pose } from './pose.ts'

export const danceMoves = ['up','wide','hug'] as const
export type DanceMove = typeof danceMoves[number]

// Keep the last beat hidden until the player fills it. The final problem
// transfers a familiar repeat to a different pair of gestures.
export function dancePatterns(variant=0) {
  const phrases = ['010101','20202','110110','201201','022022']
  return phrases.map(code=>Array.from(code,d=>danceMoves[(Number(d)+variant)%3]))
}

export const levels = [
  'Count the stars','Count on or back','Odd and even','Skip counting',
  'Add and subtract','Multiplication','Missing numbers'
] as const

export type Question = {
  prompt:string
  puzzle:string
  spoken:string
  hint:string
  fact:string
  stars?:number
  answer:number
  numbers:number[]
}

/** Five different crossings per lesson. Vary both puzzles and island
 * positions on replay, while keeping the current round stable on retries. */
export function crossing(level:number, step:number, variant=0):Question {
  const n=step+variant*5
  const a=2+(n*3)%7, b=1+(n*5)%6
  const make=(prompt:string,puzzle:string,spoken:string,hint:string,fact:string,
    answer:number,others?:number[],stars?:number):Question=>{
    // Vary the magnitude as well as the position of the distractors.
    others??=n%3===1?[answer+1,answer+2]:n%3===2 && answer>2?[answer-2,answer-1]:[answer-1,answer+1]
    const numbers=others.slice()
    if(n%2)numbers.reverse()
    numbers.splice(([1,0,2,2,0][step]+variant+level)%3,0,answer)
    return {prompt,puzzle,spoken,hint,fact,stars,answer,numbers}
  }
  switch(level){
    case 0:{
      const count=2+(n*2)%9
      return make('How many stars?','','How many stars?',count>5?'Five on top. Count on below.':'Count each star once.',
        count+' stars!',count,undefined,count)
    }
    case 1:{
      const d=n%2?-1:1, start=a+3
      const prompt=d===1?'Count forward':'Count backward'
      return make(prompt,[start,start+d,'?'].join('   '),prompt+'. '+start+', '+(start+d)+'. What comes next?',
        d===1?'One more each time.':'One less each time.',[start,start+d,start+2*d].join(', '),start+2*d)
    }
    case 2:{
      const odd=n%2, answer=2*b+odd
      const prompt='Find the '+(odd?'odd':'even')+' number'
      return make(prompt,'',prompt,odd?'One is left after making pairs.':'Make pairs with none left over.',
        answer+(odd?' has one left over.':' makes '+b+(b===1?' pair.':' pairs.')),answer,[answer-1,answer+1])
    }
    case 3:{
      const by=[2,5,3,10,4][step], start=by*(1+variant%3)
      const prompt='Count by '+by+'s'
      return make(prompt,[start,start+by,'?'].join('   '),prompt+'. '+start+', '+(start+by)+'. What comes next?',
        'Add '+by+' to '+(start+by)+'.',[start,start+by,start+2*by].join(', '),start+2*by,[start+by+1,start+by*3])
    }
    case 4:{
      const minus=n%2===1, first=minus?a+b:a, answer=minus?a:a+b
      const sum=first+(minus?' − ':' + ')+b
      return make('What’s the answer?',sum+' = ?',first+(minus?' minus ':' plus ')+b+' equals what?',
        'Start at '+first+'. Count '+(minus?'back ':'on ')+b+'.',sum+' = '+answer,answer)
    }
    case 5:{
      const groups=2+n%5,size=2+(n*3)%8, answer=groups*size
      return make('Count the groups',groups+' × '+size+' = ?',groups+' times '+size+' equals what?',
        Array(groups).fill(size).join(' + '),groups+' × '+size+' = '+answer,answer,[answer-size,answer+size])
    }
    default:{
      const d=(2+n%4)*(n%2?-1:1), start=d>0?a:a-d*3
      const row=[start,start+d,start+d*2,start+d*3], answer=row[1]
      return make('Find the missing number',[start,'?',row[2],row[3]].join('   '),
        start+', blank, '+row[2]+', '+row[3]+'. Find the missing number.',
        (d>0?'Add ':'Subtract ')+Math.abs(d)+' each time.',row.join(', '),answer)
    }
  }
}

// Score only a deliberate hand raise in a stable lane. Use a fraction of
// shoulder width so stepping and a small seated lean both work at a distance.
export class IslandInput {
  lane=-1
  private armed=false
  private origin?:number
  private stable=0
  hold=0

  reset() {
    this.origin=undefined
    this.clear()
  }
  clear(){
    this.stable=this.hold=0
    this.lane=-1
    this.armed=false
  }
  get lowerHands(){return this.lane!==-1 && !this.armed}
  sample(p:Pose|null,elapsed:number,seated:boolean) {
    if(!p || ![11,12,15,16].every(i=>seen(p[i]))){
      this.clear()
      return -1
    }
    const chest=mid(p[11],p[12])
    const width=Math.max(10,Math.abs(p[11].x-p[12].x))
    this.origin??=chest.x
    const dx=(chest.x-this.origin)/width
    const threshold=seated ? .28 : .48
    const left=-threshold+(this.lane===0 ? .09 : 0)
    const right=threshold-(this.lane===2 ? .09 : 0)
    const lane=dx<left ? 0 : dx>right ? 2 : 1
    if(lane!==this.lane){
      this.lane=lane
      this.stable=this.hold=0
    }
    this.stable+=elapsed
    if(p[15].y>p[11].y && p[16].y>p[12].y)this.armed=true
    this.hold=this.armed && this.stable>=160 && matches(p,'up',seated)?Math.min(1,this.hold+elapsed/480):0
    if(this.hold<1-1e-9)return -1
    this.armed=false
    this.hold=0
    return lane
  }
}
