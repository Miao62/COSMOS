import {describe,it,expect} from 'vitest'
import {golden as e} from './logic-values'
import {gateDefaults,describeGate,compareRows,edgeDelay,conditional,gateSnapshot,changeGate,muxCompare} from '../src/digital/logic/gates'
import {lutMask,lutDefaults,editBit,lut,lutChange,programmable,bitsFor,physicalDefaults,placed,stick} from '../src/digital/logic/method'
import {stack,stackDefaults,fF,ps,logical,effortDefaults,pathDefaults,pathBudget,pathOptions} from '../src/digital/logic/stack'
import {passResponse,passAt,passDefaults,weakHigh,muxDefaults,muxState,muxResponse,localResistance} from '../src/digital/logic/pass'
import {validateCircuit} from '../src/digital/mos'
import {capture} from '../src/digital/projects'
import {timing} from '../src/digital/sequential/timing'
import {fixHold} from '../src/digital/sequential/timing'
const near=(a:number,b:number,d=.01)=>expect(Math.abs(a-b)).toBeLessThan(d)
describe('Synthesizer physical view',()=>{
 it.each([0,1,2,3,4,5,6,7])('synthesizes all rows and four terminals %i',kind=>{
  const g=describeGate({...gateDefaults,kind})
  expect(validateCircuit(g.circuit)).toEqual([])
  const table=compareRows(g)
  expect(table.rows.map(r=>r.y)).toEqual(e.truth[kind])
  expect(table.correct).toBe(table.count)
  for(const row of table.rows){
   expect(row.delay).toBeGreaterThan(0)
   expect(Number.isFinite(row.delay)).toBeTruthy()
   for(const stage of g.n.stages){
    const sides=new Set(g.n.devices.filter(t=>t.stage===stage.id&&row.sim.active.has(t.id)).map(t=>t.side))
    expect(sides.size).toBe(1)
   }
  }
 })
 it('AOI series orientation, isolated island, externally saved sizes',()=>{
  const g=describeGate({...gateDefaults,a:0,b:0,c:0,w0:5})
  const d=g.n.devices[0]
  expect([d.a,d.gate,g.take(d.b)]).toEqual(['VDD','C','U'])
  expect(g.n.devices).toHaveLength(6)
  expect(Object.values(g.sim.nodes)).toContain('Z')
  const c=describeGate(changeGate({...gateDefaults,w0:9},{useProject:1,project:capture(gateSnapshot(g))}))
  expect(c.w[d.id]).toBe(5);expect(c.bits).toEqual(g.bits)
 })
 it('replica drive, gate cap and area change together',()=>{
  for(const [kind,v]of e.load.entries())near(describeGate({...gateDefaults,kind}).caps.A/fF,v)
  for(let kind=0;kind<3;kind++)near(compareRows(describeGate({...gateDefaults,kind})).worst/(Math.LN2*10*fF),2000)
  const full=describeGate({...gateDefaults,kind:1,a:1,b:1})
  const wide=describeGate({...full.p,w2:4})
  expect(wide.area).toBeGreaterThan(full.area)
  expect(wide.caps.A).toBeGreaterThan(full.caps.A)
  expect(edgeDelay(wide).delay).toBeLessThan(edgeDelay(full).delay)
 })
 it('uses nonlinear MOS current for conditional levels and flags an undriven gap',()=>{
  const g=describeGate({...gateDefaults,kind:0})
  near(conditional(g,.6),.6,.0005)
  expect(conditional(describeGate({...g.p,vdd:.6}),.3)).toBeNaN()
  for(const kind of [0,1,2,3,4,5,6,7]){
   const off=describeGate({...gateDefaults,kind,a:0})
   const on=describeGate({...gateDefaults,kind,a:1})
   near(conditional(off,0),Number(off.sim.output)*1.2,.0001)
   near(conditional(on,1.2),Number(on.sim.output)*1.2,.0001)
  }
 })
 it('counts complement stages in MUX and accounts for pseudo current',()=>{
  const p={...gateDefaults,pull:.4}
  expect(muxCompare(p,'TG').count).toBe(6)
  expect(muxCompare(p,'CMOS').count).toBe(describeGate({...gateDefaults,kind:7}).n.devices.length)
  expect(muxCompare(p,'Pseudo').current).toBeGreaterThan(0)
  expect(muxCompare({...p,pull:4},'Pseudo').time).toBeNaN()
 })
})
describe('two storage nodes and path effort',()=>{
 it('finds analytical poles, moments, derivative and 50% crossing',()=>{
  const r=stack(),s=stack({...stackDefaults,late:0})
  near(r.elmore/ps,e.stack[0]);near(r.tau0/ps,e.stack[1]);near(r.slope,0)
  near(s.slope*ps,-.12);expect(s.delay).toBeLessThan(r.delay)
  for(const v of [r,s])near(v.at(v.delay).y,.6,1e-8)
  near(stack({...stackDefaults,cx:0}).delay/ps,20*Math.LN2)
  near(stack({...stackDefaults,nor:1}).at(r.delay).y,.6)
  expect(stack({...stackDefaults,weak:1}).delay).toBeLessThan(r.delay)
 })
 it.each([0,1])('logical effort with branch %i',k=>{
  const a=logical({...effortDefaults,load:324*fF/(k+1),branch:k+1})
  near(a.G,4/3);near(a.F,216);near(a.B,1+k)
  near(a.f,6);near(a.total/ps,220)
  a.stages.forEach((t,i)=>near(t.cin/fF,e.effort[k][i]))
  near(a.stages[1].total/fF,54)
 })
 it('FO4',()=>near(logical({...effortDefaults,kind:2,c1:fF,load:4*fF}).d,5))
 it('rejects unphysical R and C',()=>{
  expect(()=>stack({...stackDefaults,cx:-fF})).toThrow()
  expect(()=>logical({...effortDefaults,c1:0})).toThrow()
  expect(()=>pathBudget({...pathDefaults,r0:0})).toThrow()
 })
})
describe('bidirectional switches',()=>{
 it('matches rising solution through the weak-high tail',()=>{
  const a=passResponse()
  e.pass.forEach((v,i)=>near(a.at([.4,.72][i])/ps,v,.08))
  for(const t of a.rows)near(t.x,weakHigh(t.t),1e-6)
  expect(a.rows[42].n.region).toBe('saturation')
  near(a.limit,.8);expect(a.at(.9)).toBeNaN()
 })
 it('reverses source, recenters regions and holds state',()=>{
  const p={...passDefaults,d:0,x0:1.2}
  expect(passAt(p,1.2).n.source).toBe(0);expect(passAt(p,1.2).n.region).toBe('saturation')
  expect(passAt(p,.6).n.region).toBe('triode')
  near(passResponse(p).x.at(-1)!,0,1e-5)
  near(passResponse({...p,kind:3,en:0,x0:.52}).x.at(-1)!,.52,1e-12)
  expect(localResistance({...p,en:0},.4,3)).toBe(Infinity)
 })
 it('series shared gate, weaker gate, body effect and TG',()=>{
  const p={...passDefaults,kind:2}
  near(passResponse(p).limit,.8);near(passResponse({...p,second:.8}).limit,.4)
  expect(passResponse({...p,body:1,gamma:.4}).limit).toBeLessThan(.8)
  near(passResponse({...p,kind:3}).x.at(-1)!,1.2,1e-5)
 })
 it('compares integration refinement',()=>{
  const p={...passDefaults,kind:2,ratio:.25,span:3}
  const a=passResponse(p,481),b=passResponse(p,481,2)
  a.x.forEach((x,i)=>near(x,b.x[i],5e-6))
 })
 it('mux all 8 selections and XOR inputs use transistor current',()=>{
  for(let i=0;i<8;i++){
   const p={...muxDefaults,a:i>>2&1,b:i>>1&1,s:i&1}
   const a=muxResponse(p)
   near(a.rows.at(-1)!.y,1.2*e.truth[7][i],.001)
   near(muxResponse({...p,xor:1}).rows.at(-1)!.y,1.2*(p.a^p.s),.001)
  }
  expect(muxState({...muxDefaults,xor:1}).count).toBe(8)
  expect(muxState({...muxDefaults,external:1}).count).toBe(4)
  expect(muxState({...muxDefaults,shift:10*ps},85*ps).float).toBe(true)
  expect(muxState({...muxDefaults,shift:-10*ps},85*ps).fight).toBe(true)
 })
})
describe('full path',()=>{
 it.each([0,1,2,3])('reproduces design %i',i=>{
  const [k,d0,d1,delay,energy,setup,hold]=e.path[i]
  const a=pathBudget(pathDefaults,k)
  near(a.tpd/ps,delay)
  if(d0&&d1){near(a.d0/ps,d0);near(a.d1/ps,d1)}
  if(energy&&setup&&hold){near(a.energy/fF,energy);near(a.signoff.setup/ps,setup);near(a.signoff.hold/ps,hold)}
 })
 it('chooses the first feasible cell, not max speed',()=>{
  const q=pathOptions(pathDefaults)
  expect(q.pick).toBeLessThan(q.best)
  near(pathBudget(pathDefaults,q.pick!).tpd/ps,240,.00001)
  expect(pathOptions({...pathDefaults,grid:3}).pick).toBe(2)
  expect(pathOptions({...pathDefaults,target:100*ps}).pick).toBeNull()
  expect(pathBudget({...pathDefaults,real:1}).tpd).not.toEqual(pathBudget(pathDefaults).tpd)
 })
 it('balances setup with hold and checks adverse skew',()=>{
  const p={...pathDefaults,k:2,tpd:pathBudget(pathDefaults,2).tpd}
  const q={...p,...fixHold(p)}
  near(timing(q).hold/ps,5);near(timing(q).setup/ps,6.26)
  near(timing({...q,skew:10*ps}).setup/ps,16.26)
  near(timing({...q,skew:10*ps}).hold/ps,-5)
  near(timing({...p,period:1e-6}).hold/ps,-5)
 })
})
describe('from truth table to routing grid',()=>{
 it('LUT has live mutable bits, address, CLB output and fan-in',()=>{
  expect(lutMask(3)).toBe(0x15n)
  expect(lut().bits).toEqual(e.aoi)
  for(const k of [3,4,6]){
   const a=lutChange(lutDefaults,{k})
   expect(lut(a).count).toBe(2**k-1)
   for(let i=0;i<2**k;i++){
    const p={...a,...bitsFor(i,k)}
    const v=lut(p)
    expect(v.y).toBe(e.aoi[i%8]);expect(v.addr).toBe(i)
    expect(lut({...p,...editBit(p,i)}).wrong).toEqual([i])
    expect(lut({...p,route:0}).pin).toBe('Z')
    expect(lut({...p,ff:1,q:1}).pin).toBe(1)
   }
  }
 })
 it('PLA, PAL and PROM implement one function',()=>{
  for(const array of [0,1,2])for(let i=0;i<8;i++)expect(programmable({array,...bitsFor(i)}).y).toBe(e.aoi[i])
 })
 it('geometric and connection defects are detected independently',()=>{
  const p={move:0,missing:0}
  expect(stick(p).matches).toBe(true);expect(stick(p).clean).toBe(true)
  expect(stick({...p,move:2}).clean).toBe(false)
  expect(stick({...p,missing:1}).matches).toBe(false)
 })
 it('recalculates length after jog',()=>{
  const a=placed()
  near(a.r,e.wire[0]);near(a.c/fF,e.wire[1]);near(a.ideal/ps,e.wire[2])
  const b=placed({...physicalDefaults,jog:5})
  near(b.r/a.r,1.2);near(b.ideal/a.ideal,1.44)
  expect(b.signoff.setup).toBeLessThan(a.signoff.setup)
 })
})
