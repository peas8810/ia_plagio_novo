export type Point={u:number;v:number};
export function clamp01(x:number):number;
export function project(u:number,v:number,h?:number):{x:number;y:number};
export function unproject(x:number,y:number):Point;
export function spectrumHeight(u:number,v:number,point:Point|null,time:number):number;
export function nearestSample(point:Point,samples:Point[]):number;
