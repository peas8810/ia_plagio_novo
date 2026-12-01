import {NextResponse} from 'next/server';
import {edge,edgeError} from '../../../lib/server-auth';
export async function GET(req:Request){try{const raw=new URL(req.url).searchParams.get('offset')||'0';if(!/^\d{1,7}$/.test(raw))return NextResponse.json({error:'Página inválida.'},{status:400});return NextResponse.json(await edge(req,'registry-list',{offset:Number(raw)}),{headers:{'Cache-Control':'no-store'}})}catch(e){const a=edgeError(e);return NextResponse.json({error:a.message},{status:a.status,headers:{'Cache-Control':'no-store'}})}}
