import {spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./worker.py',import.meta.url));
export function localNLI({modelDir,python='python3',timeoutMs=120000}){
 if(typeof modelDir!=='string'||!modelDir.startsWith('/'))throw Error('local absolute model path required');
 return pairs=>new Promise((resolve,reject)=>{
  if(!Array.isArray(pairs)||pairs.length<1||pairs.length>96||pairs.some(p=>!Array.isArray(p)||p.length!==2||p.some(t=>typeof t!=='string'||!t.trim()||t.length>4000))){reject(Error('invalid pairs'));return}
  const payload=JSON.stringify(pairs);if(Buffer.byteLength(payload)>4000000){reject(Error('NLI input limit'));return}
  const child=spawn(python,[script],{stdio:['pipe','pipe','ignore'],env:{PATH:process.env.PATH||'/usr/bin:/bin',LANG:'C.UTF-8',PLAGIA_NLI_MODEL_DIR:modelDir,HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',TOKENIZERS_PARALLELISM:'false'}});
  let out='',settled=false;const done=(err,value)=>{if(settled)return;settled=true;clearTimeout(timer);if(err){child.kill();reject(err)}else resolve(value)};
  const timer=setTimeout(()=>done(Error('NLI timeout')),timeoutMs);
  child.stdout.on('data',buf=>{out+=buf;if(out.length>1000000)done(Error('NLI output limit'))});
  child.on('error',()=>done(Error('NLI process unavailable')));child.stdin.on('error',()=>done(Error('NLI input unavailable')));
  child.on('close',code=>{if(code!==0)return done(Error('NLI failed'));try{done(null,JSON.parse(out))}catch{done(Error('invalid NLI response'))}});
  child.stdin.end(payload);
 });
}
