// Isometric surface model; animation values are illustrative and not measured embeddings.
export const clamp01=x=>Math.max(0,Math.min(1,x));
export function project(u,v,h=0){return {x:44+328*u+112*v,y:169-48*u+111*v-h}}
export function unproject(x,y){const dx=x-44,dy=y-169,det=328*111+112*48;return {u:clamp01((111*dx-112*dy)/det),v:clamp01((48*dx+328*dy)/det)}}
export function spectrumHeight(u,v,point,time){
 if(!point)return 2;
 const d=Math.hypot(u-point.u,v-point.v),phase=time*0.0042;
 // Low waves move the floor as a whole; the cursor adds a tall, narrow spectrum.
 const floor=7+7*(.5+.5*Math.sin(u*23+v*17-phase*1.6));
 const ripple=13*Math.exp(-d*3.8)*(.5+.5*Math.cos(d*31-phase*2.2));
 const local=85*Math.exp(-d*d/.018)*(.55+.45*(.5+.5*Math.sin(u*79+v*61-phase*2.5)));
 return Math.min(110,2+floor+ripple+local);
}
export function nearestSample(point,samples){let best=0,d=Infinity;samples.forEach((s,i)=>{const n=(s.u-point.u)**2+(s.v-point.v)**2;if(n<d){best=i;d=n}});return best}
