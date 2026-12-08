import {NextResponse} from 'next/server';
// Free-only policy: no external metered AI calls, even if old environment flags remain.
export async function POST(){return NextResponse.json({error:'Análise por IA externa suspensa. Os indicadores locais continuam disponíveis.'},{status:503,headers:{'Cache-Control':'no-store'}})}
