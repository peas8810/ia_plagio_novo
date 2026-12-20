import {NextRequest,NextResponse} from 'next/server';
import {oauthAuthorization,oauthExchange,oauthConfig,oauthStatus} from '../../../lib/server-auth';
import {isOAuthProvider} from '../../../lib/oauth-providers.mjs';
// Preserve the original cookie name so an in-flight Google login can still complete.
const cookie='plagia_google_pkce';
const options={httpOnly:true,secure:true,sameSite:'lax' as const,path:'/plagio/api/oauth',maxAge:600};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
export async function GET(){try{return reply({providers:await oauthStatus()})}catch{return reply({error:'Login social temporariamente indisponível.'},503)}}
export async function POST(req:NextRequest){
  try{
    const {dest}=oauthConfig();
    if(req.headers.get('origin')!==dest.origin)return reply({error:'Origem inválida.'},403);
    const d=await req.json();
    if(!d||typeof d!=='object')return reply({error:'Operação inválida.'},400);
    if(d.action==='start'){
      const provider=d.provider===undefined?'google':d.provider;
      if(!isOAuthProvider(provider))return reply({error:'Provedor de login inválido.'},400);
      const bytes=crypto.getRandomValues(new Uint8Array(32));
      const verifier=btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
      const url=await oauthAuthorization(provider,verifier);
      const res=reply({url});res.cookies.set(cookie,verifier,options);return res;
    }
    if(d.action==='exchange'){
      const verifier=req.cookies.get(cookie)?.value;
      let res;
      if(typeof d.code!=='string'||!d.code||d.code.length>2048||!verifier||!/^[A-Za-z0-9_-]{43}$/.test(verifier)){
        res=reply({error:'Sessão de login expirada. Entre novamente.'},400);
      }else{
        try{res=reply(await oauthExchange(d.code,verifier))}
        catch(e){res=reply({error:e instanceof Error&&e.message==='EMAIL_NOT_CONFIRMED'?'O provedor precisa fornecer um e-mail verificado.':'Não foi possível concluir o login social. Entre novamente.'},400)}
      }
      res.cookies.set(cookie,'',{...options,maxAge:0});return res;
    }
    return reply({error:'Operação inválida.'},400);
  }catch(e){return reply({error:e instanceof Error&&e.message==='PROVIDER_NOT_ENABLED'?'Este provedor de login ainda não está habilitado.':'Login social temporariamente indisponível.'},503)}
}
