'use client';
import {useEffect,useRef,type PointerEvent,type FocusEvent} from 'react';
import {project,unproject,spectrumHeight,nearestSample,type Point} from '../lib/semantic-spectrum.mjs';
type Sample=Point&{label:string};
type Cell={u:number;v:number;w:number;d:number;order:number;h:number};
const cols=25,rows=21;
const geometry=Array.from({length:cols*rows},(_,i)=>{const u=Math.floor(i/rows)/cols,v=(i%rows)/rows;return {u,v,w:.9/cols,d:.9/rows,order:v*111-u*48,h:2}}).sort((a,b)=>a.order-b.order);
const palette=[[0,[22,54,78]],[.18,[23,93,141]],[.43,[36,174,213]],[.65,[105,224,215]],[.82,[238,220,122]],[1,[255,142,66]]] as const;
const shades=[.56,.78,1.08];
const colors=Array.from({length:113},(_,h)=>{const value=Math.min(1,h/112);let i=0;while(i<palette.length-2&&value>palette[i+1][0])i++;const [a,ca]=palette[i],[b,cb]=palette[i+1],q=Math.max(0,Math.min(1,(value-a)/(b-a)));return shades.map(shade=>'rgb('+ca.map((c,j)=>Math.round(Math.min(255,(c+(cb[j]-c)*q)*shade))).join(',')+')')});
function polygon(ctx:CanvasRenderingContext2D,points:{x:number;y:number}[],fill:string,stroke?:string){
 ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke()}
}
function paint(ctx:CanvasRenderingContext2D,cells:Cell[],point:Point|null,t:number,elapsed:number,reduced:boolean){
 ctx.clearRect(0,0,500,300);
 const glow=ctx.createRadialGradient(260,205,0,260,205,220);glow.addColorStop(0,'#65cfff20');glow.addColorStop(1,'#65cfff00');ctx.fillStyle=glow;ctx.fillRect(0,0,500,300);
 polygon(ctx,[project(0,0),project(1,0),project(1,1),project(0,1)],'#102d49','#4c7695');
 polygon(ctx,[project(0,1),project(1,1),project(1,1,-8),project(0,1,-8)],'#091e35','#21425c');
 polygon(ctx,[project(1,0),project(1,1),project(1,1,-8),project(1,0,-8)],'#102e49','#21425c');
 let moving=false,tipHeight=2,closest=Infinity;
 for(const c of cells){
  const centerU=c.u+c.w/2,centerV=c.v+c.d/2,target=spectrumHeight(centerU,centerV,point,reduced?0:t);
  c.h=reduced?target:c.h+(target-c.h)*(1-Math.exp(-elapsed/90));if(Math.abs(target-c.h)<.12)c.h=target;else moving=true;
  const h=c.h,p=[project(c.u,c.v,h),project(c.u+c.w,c.v,h),project(c.u+c.w,c.v+c.d,h),project(c.u,c.v+c.d,h)];
  const b=project(c.u+c.w,c.v),f=project(c.u+c.w,c.v+c.d),g=project(c.u,c.v+c.d),color=colors[Math.min(112,Math.max(0,Math.round(h)))];
  polygon(ctx,[p[1],p[2],f,b],color[0]);polygon(ctx,[p[3],p[2],f,g],color[1]);polygon(ctx,p,color[2]);
  if(point){const dist=(centerU-point.u)**2+(centerV-point.v)**2;if(dist<closest){closest=dist;tipHeight=h}}
 }
 if(point&&tipHeight>8){
  const base=project(point.u,point.v),tip=project(point.u,point.v,tipHeight);
  const beam=ctx.createLinearGradient(tip.x,tip.y,tip.x,12);beam.addColorStop(0,'#84e8ff05');beam.addColorStop(1,'#ffd29a75');
  ctx.beginPath();ctx.moveTo(tip.x-3,tip.y);ctx.lineTo(tip.x-16,12);ctx.lineTo(tip.x+16,12);ctx.lineTo(tip.x+3,tip.y);ctx.closePath();ctx.fillStyle=beam;ctx.fill();
  ctx.beginPath();ctx.moveTo(tip.x,tip.y);ctx.lineTo(tip.x,12);ctx.strokeStyle='#ffe0a7';ctx.lineWidth=1.2;ctx.setLineDash([4,5]);ctx.stroke();ctx.setLineDash([]);
  ctx.beginPath();ctx.ellipse(base.x,base.y,10,4,0,0,Math.PI*2);ctx.strokeStyle='#ffd29a';ctx.stroke();
 }
 return moving;
}
export default function SemanticSpectrum({samples,active,onSelect}:{samples:Sample[];active:number;onSelect:(index:number)=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),point=useRef<Point|null>(null),wake=useRef<()=>void>(()=>{}),inside=useRef(false),selected=useRef(active);
 useEffect(()=>{selected.current=active},[active]);
 useEffect(()=>{
  const el=canvas.current,ctx=el?.getContext('2d');if(!el||!ctx)return;
  const scale=Math.min(2,Math.max(1,window.devicePixelRatio||1));el.width=500*scale;el.height=300*scale;ctx.setTransform(scale,0,0,scale,0,0);
  const cells=geometry.map(c=>({...c})),media=window.matchMedia('(prefers-reduced-motion: reduce)');let id=0,last=0;
  const frame=(time:number)=>{id=0;if(media.matches||!point.current||!last||time-last>=30){const dt=last?Math.min(time-last,100):33;last=time;const moving=paint(ctx,cells,point.current,time,dt,media.matches);if(!media.matches&&(point.current||moving)){id=requestAnimationFrame(frame)}else last=0;}else{id=requestAnimationFrame(frame)}};
  wake.current=()=>{if(!id){last=0;id=requestAnimationFrame(frame)}};paint(ctx,cells,null,0,33,true);
  const change=()=>wake.current();media.addEventListener('change',change);
  return ()=>{if(id)cancelAnimationFrame(id);media.removeEventListener('change',change);wake.current=()=>{}};
 },[]);
 const activate=(p:Point,index?:number)=>{point.current=p;const next=index??nearestSample(p,samples);if(next!==selected.current){selected.current=next;onSelect(next)}wake.current()};
 const clear=()=>{point.current=null;wake.current()};
 const move=(e:PointerEvent<HTMLDivElement>)=>{if(e.pointerType==='touch'&&!e.buttons)return;inside.current=true;const rect=e.currentTarget.getBoundingClientRect();if(!rect.width||!rect.height)return;
  const target=(e.target as Element).closest<HTMLButtonElement>('[data-spectrum-index]'),i=target?Number(target.dataset.spectrumIndex):-1;
  if(i>=0&&samples[i])activate(samples[i],i);else activate(unproject((e.clientX-rect.left)*500/rect.width,(e.clientY-rect.top)*300/rect.height));
 };
 const focus=(e:FocusEvent<HTMLButtonElement>,i:number)=>{if(e.currentTarget.matches(':focus-visible'))activate(samples[i],i)};
 return <div className="terrain-plot spectrum-plot" onPointerEnter={move} onPointerMove={move} onPointerDown={move} onPointerLeave={()=>{inside.current=false;clear()}} onPointerCancel={()=>{inside.current=false;clear()}} onPointerUp={e=>{if(e.pointerType==='touch'){inside.current=false;clear()}}}>
  <canvas ref={canvas} className="spectrum-canvas" width={500} height={300} aria-hidden="true"/>
  {samples.map((s,i)=>{const p=project(s.u,s.v,2);return <button type="button" key={i} data-spectrum-index={i} className={'terrain-target'+(active===i?' is-active':'')} style={{left:p.x/5+'%',top:p.y/3+'%'}} aria-label={s.label} aria-pressed={active===i} onFocus={e=>focus(e,i)} onBlur={()=>{if(!inside.current)clear()}} onClick={()=>{onSelect(i);selected.current=i;if(inside.current)activate(s,i)}}><span>{String(i+1).padStart(2,'0')}</span></button>})}
 </div>
}
