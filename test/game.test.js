import {ThrowDetector} from '../detector.js';
import test from 'node:test'; import assert from 'node:assert/strict';
import {run,toss,caught,floor,bed,hold} from './sim.js'; import {scoreThrow} from '../scoring.js';
const T=2*Math.PI, one=(p,o)=>{const r=run(p,o).throws;assert.equal(r.length,1,`expected 1 throw, got ${r.length}`);return {...r[0],...scoreThrow(r[0],0)}};
for(const hz of [60,100]) for(const s of [1,2,3]) for(const arm of [[.02,.06,.003],[-.02,.05,0],[0,0,0]]){
  const o={hz,s,arm}, tag=`${hz}Hz arm ${arm} #${s}`;
  for(const [n,air] of [[1,.45],[2,.6],[3,.7]]){
    test(`${n} end-over-end flips ${tag}`,()=>{const r=one([...toss([n*T/air,.2,.2],air),...caught()],o);assert.equal(r.flips,n);assert.equal(r.spins,0);assert.equal(r.kind,'back');assert.ok(r.caught);assert.ok(Math.abs(r.airtime-air)<.08,`air ${r.airtime}`)});
    test(`${n} front flips ${tag}`,()=>{const r=one([...toss([-n*T/air,.2,.2],air),...caught()],o);assert.equal(r.flips,n);assert.equal(r.kind,'front')});
    test(`${n} barrel rolls ${tag}`,()=>{for(const d of [1,-1]){const r=one([...toss([.2,d*n*T/air,.2],air),...caught()],o);assert.equal(r.flips,n);assert.equal(r.kind,'barrel')}});
    test(`${n} flat spins ${tag}`,()=>{const r=one([...toss([.2,.2,n*T/air],air),...caught()],o);assert.equal(r.spins,n);assert.equal(r.flips,0)});
  }
  test(`straight toss ${tag}`,()=>{const r=one([...toss([.3,.1,0],.5),...caught()],o);assert.equal(r.flips+r.spins,0);assert.ok(r.caught)});
  test(`firm 5g catch ${tag}`,()=>assert.ok(one([...toss([12,.2,0],.55),...caught(5)],o).caught));
  test(`floor is a drop ${tag}`,()=>assert.equal(one([...toss([12,.2,0],.6),...floor],o).caught,false));
  test(`bed is a drop ${tag}`,()=>assert.equal(one([...toss([12,.2,0],.6),...bed],o).reason,'still'));
  test(`no fake throws ${tag}`,()=>{
    const fakes={
      hold:[{dur:4,na:.3,ng:.08}],
      walk:[{dur:4,push:(u,t)=>4*Math.sin(12*t),na:.5}],
      shake:[{dur:4,push:(u,t)=>30*Math.sin(25*t),w:t=>[3*Math.sin(25*t),0,0]}],
      flick:[hold,{dur:.12,w:[12,0,0]},{dur:.12,w:[0,0,0]},hold,{dur:.12,w:[0,12,0]},{dur:.12,w:[0,0,0]},hold],
      wiggle:[{dur:4,w:t=>[0,12*Math.sin(15*t),0]}],
      armSwing:[hold,{dur:.3,w:[8,0,0],arm:[0,.7,0]},{dur:1,w:[8,0,0],arm:[0,.7,0]},hold]};
    for(const k in fakes)assert.equal(run(fakes[k],o).throws.length,0,k)});
}
test('two catches in a row are both seen',()=>assert.equal(run([...toss([12,.2,0],.55),...caught(),...toss([12,.2,0],.55),...caught()]).throws.length,2));
test('sensor gap mid-air cancels',()=>{const ev=[];const d=new ThrowDetector(e=>ev.push(e.type));
  const f=t=>({t,ax:0,ay:0,az:0,wx:0,wy:0,wz:0});for(let i=0;i<10;i++)d.push(f(i/60));d.push(f(2));assert.deepEqual(ev,['air','cancel'])});
test('twirling on a table is not a throw',()=>{for(const w of [6,12,20]){const ev=[];const d=new ThrowDetector(e=>ev.push(e.type));
  for(let i=0;i<120;i++){const on=i>20&&i<80;d.push({t:i/60,ax:0,ay:on?-w*w*.06:0,az:9.81,wx:0,wy:0,wz:on?w:0})}assert.ok(!ev.includes('throw'),'w='+w)}});
test('each turn is announced once',()=>{const n=run([...toss([6*Math.PI/.7,.2,.2],.7),...caught()]).ev.filter(e=>e.type==='turn').map(e=>e.n);assert.ok(n.length>=2&&n.length<=4,n.join());assert.deepEqual(n,n.map((_,i)=>i+1))});
test('scoring',()=>{
  const t=(kind,f,s,x={})=>({kind,flipDeg:f*360,spinDeg:s*360,airtime:.6,impact:40,caught:true,...x}), p=(...a)=>scoreThrow(t(...a),0).points;
  assert.equal(p('front',1,0),160); assert.equal(p('back',1,0),185); assert.equal(p('barrel',1,0),210); assert.equal(p('front',0,1),110);
  assert.equal(p('front',2,0),310); assert.equal(p('front',3,0),510);
  assert.equal(p('back',1,1),125+50+100+60);
  assert.equal(p('front',1,0,{impact:20}),210); assert.equal(p('front',0,0,{impact:20}),60);
  assert.equal(scoreThrow(t('front',1,0),1).points,320); assert.equal(scoreThrow(t('front',1,0),9).points,800);
  const d=scoreThrow(t('front',2,0,{caught:false,reason:'hard'}),4); assert.equal(d.points,0); assert.equal(d.streak,0);
  const m=scoreThrow(t('barrel',2,1),0); assert.equal(m.name,'Double Barrel Roll + Flat Spin');
  assert.equal(scoreThrow(t('front',6,0),0).name,'6x Front Flip'); assert.equal(scoreThrow(t('front',0,0),0).name,'Straight Toss');
});
