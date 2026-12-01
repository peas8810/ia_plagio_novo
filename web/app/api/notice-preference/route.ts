import {NextResponse} from 'next/server';
import {edge,edgeError} from '../../../lib/server-auth';
const headers={'Cache-Control':'no-store'};
export async function GET(req:Request){try{return NextResponse.json(await edge(req,'notice-preference'),{headers})}catch(e){const a=edgeError(e);return NextResponse.json({error:a.message},{status:a.status,headers})}}
export async function POST(req:Request){try{const d=await req.json();if(typeof d.enabled!=='boolean')return NextResponse.json({error:'Preferência inválida.'},{status:400,headers});return NextResponse.json(await edge(req,'notice-preference',{enabled:d.enabled}),{headers})}catch(e){const a=edgeError(e);return NextResponse.json({error:a.message},{status:a.status,headers})}}
