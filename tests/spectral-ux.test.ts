import {describe,it,expect} from 'vitest'
import {labs,type Chapter} from '../src/spectral/catalog'
import {visibleControls} from '../src/components/Spectral'
import {spec,choices} from '../src/components/Spectral/Controls'
import {organize,canOverlay,formulaMap,terms,lessonLink,rcSlope} from '../src/components/Spectral/guide'
import {createDesign,parameter} from '../src/spectral/interaction'
import {ordered} from '../src/components/Experiment/operations'
import {rc,patchSweep} from '../src/spectral/frequency'
import {bode,at} from '../src/spectral/math'

describe('frequency, noise and feedback control paths',()=>{
 for(const ch of Object.keys(labs) as Chapter[]){
   it(ch+' scenes remain fully available',()=>expect(ordered(ch).map(a=>a.lesson[0]).sort()).toEqual(labs[ch].map(a=>a[0]).sort()))
   for (const [id,,,keys,expr] of labs[ch]){
     it(id+' exposes every applicable knob once, all symbol and scene links resolve',()=>{
       const {p}=createDesign(id)
       for(let m=0;m<=5;m++){
         const q:typeof p={...p,amp:m,full:+!!(m%2),flickerOn:m%2, multi:m%2,dynamic:m%2,bias:id==='mos'?m%2:0,pink:m%2,virtual:m%3,sense:m%2,ret:+(m>2)}
         const controls=visibleControls(keys,id,q,ch==='noise')
         const layout=organize(id,controls)
         expect(layout.flatMap(g=>g.keys).sort()).toEqual([...controls].sort())
         expect(layout[0].fold).toBe(false)
         for(const k of controls)expect(Number.isFinite(q[k]),id+" "+k).toBe(true)
         const parsed=terms(expr,formulaMap(id,controls,q))
         expect(parsed.map(t=>t.t).join('')).toBe(expr)
         for(const t of parsed)if(t.key)expect(controls).toContain(t.key)
         const link=lessonLink(id,q)
         if(link){
           const dst=labs[ch].find(k=>k[0]===link.to)!
           expect(dst).toBeDefined()
           const dest={...createDesign(link.to).p,...link.extra}
           for(const k of link.keys){
             const v=k==='gm'&&q.bias?2*q.id/q.ov:q[k]
             if(!choices[k]){
              const [,,min,max]=spec(k,dest,link.to)
              expect(v,k).toBeGreaterThanOrEqual(min); expect(v,k).toBeLessThanOrEqual(max)
             }
           }
         }
       }
     })
   }
 }
 it('links real symbols in original expressions, not letters inside longer names',()=>{
    const d=createDesign('loop')
    const parsed=terms('A꜀ₗ = A / (1 + Aβ)  ·  Y = A(X − βY)',formulaMap('loop',['a','b','x'],d.p))
    expect(parsed.flatMap(i=>i.key?[i.key]:[])).toEqual(['a','a','b','a','x','b'])
    expect(terms('4kTR',formulaMap('resistor',['rd','temp'],d.p)).filter(x=>x.key).map(x=>x.key)).toEqual(['temp','rd'])
 })
 it('a port switch does not overlay physically different quantities',()=>{
    const d=createDesign('topology')
    expect(canOverlay('topology',d,parameter(d,'sense',1)!)).toBe(false)
    expect(canOverlay('topology',d,parameter(d,'ret',1)!)).toBe(false)
    expect(canOverlay('topology',d,parameter(d,'b',0.4)!)).toBe(true)
 })
 for(const high of [true,false])it('RC local slope matches a numerical dB derivative and equivalent factors for '+(high?'high pass':'low pass'),()=>{
    const R=11230,C=340e-15,hz=1/(2*Math.PI*R*C),H=rc(R,C,high)
    for(const x of [.01,.1,1,10,100]){
     const f=x*hz,delta=1e-5
     const a=bode([f/10**delta,f,f*10**delta],v=>at(H,v))
     expect(rcSlope(x,high)).toBeCloseTo((a.mag[2]-a.mag[0])/(2*delta),7)
     const b=patchSweep([f],1,[{pole:true,hz,right:false},...(high?[{pole:false,hz,right:false,origin:true}]:[])])
     expect(a.mag[1]).toBeCloseTo(b.mag[0],9)
     expect(a.angle[1]).toBeCloseTo(b.angle[0],9)
    }
 })
})

import {scopeScale} from "../src/spectral/interaction"
it("shares a readable SI prefix across both signs of one ordinate",()=>{
 expect(scopeScale(-10e-6,2e-7,"A")).toEqual({divisor:1e-6,title:"µA"})
 expect(scopeScale(0,1e-3,"A")).toEqual({divisor:1e-3,title:"mA"})
 expect(scopeScale(2e-9,5e-9,"V/√Hz")).toEqual({divisor:1e-9,title:"nV/√Hz"})
 expect(scopeScale(1e3,5e3,"dB")).toEqual({divisor:1,title:"dB"})
})
