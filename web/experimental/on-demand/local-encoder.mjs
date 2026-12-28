// Node-only adapter. No shell invocation or network. Not imported by production routes.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./private-encoder.py',import.meta.url));
export function localEncoder({modelDir,python='python3',timeoutMs=120000}){
 if(typeof modelDir!=='string'||!modelDir.startsWith('/'))throw Error('local absolute model path required');
 return texts=>new Promise((resolve,reject)=>{
  const child=spawn(python,[script],{stdio:['pipe','pipe','ignore'],env:{...process.env,PLAGIA_MODEL_DIR:modelDir,HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1'}});
  let out='',settled=false;const done=(err,value)=>{if(settled)return;settled=true;clearTimeout(timer);if(err){child.kill();reject(err)}else resolve(value)};
  const timer=setTimeout(()=>done(Error('encoder timeout')),timeoutMs);
  child.stdout.on('data',buf=>{out+=buf;if(out.length>32000000)done(Error('encoder response limit'))});
  child.on('error',()=>done(Error('encoder process unavailable')));
  child.stdin.on('error',()=>done(Error('encoder input unavailable')));
  child.on('close',code=>{if(code!==0)return done(Error('encoder failed'));try{done(null,JSON.parse(out))}catch{done(Error('invalid encoder response'))}});
  child.stdin.end(JSON.stringify(texts));
 });
}
