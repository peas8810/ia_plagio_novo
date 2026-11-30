import {NextResponse} from 'next/server';
export async function GET(req:Request){
 const code=new URL(req.url).searchParams.get('codigo')||'';
 const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code))return reply({valid:false},400);
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_ANON_KEY;if(!url||!key)return reply({error:'Serviço temporariamente indisponível.'},503);
 try{const r=await fetch(url+'/rest/v1/rpc/plagia_verify_report',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_code:code}),cache:'no-store',signal:AbortSignal.timeout(10000)});if(!r.ok)return reply({error:'Consulta indisponível.'},503);return reply(await r.json())}catch{return reply({error:'Consulta indisponível.'},503)}
}