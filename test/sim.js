// Rigid-body phone: sensor off-centre, torque-free tumbling in the air, 60 Hz readings.
import { ThrowDetector } from '../detector.js';
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const add=(...v)=>v.reduce((p,q)=>p.map((x,i)=>x+q[i])), mul=(a,k)=>a.map(x=>x*k);
const I=[21968,5248,27088], R=[0.02,0.06,0.003];
let seed=1; const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647*2-1};
export function simulate(phases,{hz=60,arm=R,s=1}={}){
  seed=s; let t=0,w=[0,0,0],up=[0,0.5,0.866],next=0; const out=[];
  for(const p of phases){ const n=Math.round(p.dur*1000), w0=w; 
    for(let i=0;i<n;i++){ const u=(i+1)/n, old=w; let al, f;
      if(p.air){ al=[(I[1]-I[2])*w[1]*w[2]/I[0],(I[2]-I[0])*w[2]*w[0]/I[1],(I[0]-I[1])*w[0]*w[1]/I[2]];
        w=add(w,mul(al,.001)); f=[0,0,0]; }
      else { w=typeof p.w==='function'?p.w(i/1000):w0.map((x,j)=>x+((p.w??[0,0,0])[j]-x)*u);
        al=mul(add(w,mul(old,-1)),1000); if(i===0)al=[0,0,0];
        f=mul(up,9.81+(typeof p.push==='function'?p.push(u,i/1000):p.push??0)); }
      up=add(up,mul(cross(w,up),-.001)); up=mul(up,1/Math.hypot(...up));
      if(t>=next){ next+=1/hz; const r=p.arm??arm;
        const a=add(f,cross(w,cross(w,r)),cross(al,r)), na=p.na??.05, ng=p.ng??.03;
        out.push({t,ax:a[0]+rnd()*na,ay:a[1]+rnd()*na,az:a[2]+rnd()*na,wx:w[0]+rnd()*ng,wy:w[1]+rnd()*ng,wz:w[2]+rnd()*ng}); }
      t+=.001; } }
  return out; }
export const hold={dur:.5,na:.3,ng:.08};
export const toss=(w,air)=>[hold,{dur:.18,w,push:u=>25*Math.sin(Math.PI*u)},{dur:air,air:true}];
export const caught=(g=3)=>[{dur:.1,w:[0,0,0],push:u=>(g-1)*9.81*Math.sin(Math.PI*u)},{dur:1,na:.3,ng:.08}];
export const floor=[{dur:.05,w:[0,0,0],push:110},{dur:1.2,na:.03,ng:.004}];
export const bed=[{dur:.2,w:[0,0,0],push:20},{dur:1,na:.03,ng:.004}];
export function run(phases,o){const ev=[];const d=new ThrowDetector(e=>ev.push(e));simulate(phases,o).forEach(s=>d.push(s));return {ev,throws:ev.filter(e=>e.type==='throw')};}
