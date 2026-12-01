import {NextResponse} from 'next/server';
import {edge,edgeError} from '../../../lib/server-auth';
export async function POST(req:Request){try{const d=await req.json();const r=await edge(req,'wa-checkout-code',{id:d.reportId});return NextResponse.json(r,{headers:{'Cache-Control':'no-store'}})}catch(e){const a=edgeError(e);return NextResponse.json({error:a.message},{status:a.status})}}
