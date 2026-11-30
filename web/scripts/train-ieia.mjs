// Offline only: node scripts/train-ieia.mjs /private/corpus.jsonl /private/output-new-directory
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,join,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {writingProfile} from '../lib/writing-profile.mjs';
import {fitBaseline,scoreBaseline,vector} from './ieia-baseline.mjs';
const source=process.argv[2],dest=process.argv[3];assert.ok(source&&dest,'provide corpus and new output directory');
const root=fileURLToPath(new URL('../../',import.meta.url));const out=resolve(dest),input=resolve(source);const outside=p=>relative(root,p).startsWith('..')&&!relative(root,p).startsWith('../'+'.');assert.ok(out!==root&&outside(out)&&outside(input),'keep data and results outside the public repository');assert.ok(!existsSync(out),'output must not exist');
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync(input,'utf8'),ids=new Set(),groups=new Map(),hashes=new Set();
const rows=raw.split(/\r?\n/).filter(Boolean).map((line,i)=>{const r=JSON.parse(line);assert.ok(typeof r.id==='string'&&r.id.trim()&&!ids.has(r.id),'invalid/duplicate ID at '+i);ids.add(r.id);assert.ok(['pt','en','es'].includes(r.language)&&['human','ai','hybrid'].includes(r.label)&&['train','calibration','test'].includes(r.split),'invalid category at '+i);assert.ok(r.domain==='scientific'&&r.rightsVerified===true&&typeof r.license==='string'&&r.license.trim()&&typeof r.provenance==='string'&&r.provenance.trim(),'scientific domain and verified rights/provenance required at '+i);assert.ok(typeof r.group==='string'&&r.group.trim()&&typeof r.text==='string'&&r.text.length<=100000&&r.text.trim(),'invalid text/group at '+i);if(groups.has(r.group))assert.equal(groups.get(r.group),r.split,'document family leakage');groups.set(r.group,r.split);const hash=sha(r.text.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim());assert.ok(!hashes.has(hash),'duplicate normalized text');hashes.add(hash);return {id:r.id,group:r.group,language:r.language,label:r.label,split:r.split,provenance:r.provenance,license:r.license,x:vector(writingProfile(r.text))}});
const models={},predictions=[],coverage={};
for(const lang of ['pt','en','es']){const local=rows.filter(r=>r.language===lang);const train=local.filter(r=>r.split==='train'&&r.x);const h=train.filter(r=>r.label==='human').length,a=train.filter(r=>r.label==='ai').length;coverage[lang]={total:local.length,eligible:local.filter(r=>r.x).length,trainHuman:h,trainAI:a};if(h>=100&&a>=100)models[lang]=fitBaseline(train);for(const r of local){const {x,license,...meta}=r;predictions.push({...meta,score:models[lang]?scoreBaseline(models[lang],x):null})}}
mkdirSync(out,{mode:0o700});const write=(name,value)=>writeFileSync(join(out,name),value,{mode:0o600,flag:'wx'});
write('predictions.jsonl',predictions.map(r=>JSON.stringify(r)).join('\n')+'\n');
write('research-models.json',JSON.stringify({experimental:true,deployable:false,sourceSha256:sha(raw),profileVersion:'0.1-experimental',coverage,models},null,2));
const validation=execFileSync(process.execPath,[fileURLToPath(new URL('./validate-ieia.mjs',import.meta.url)),join(out,'predictions.jsonl')],{encoding:'utf8'});write('evaluation.json',validation);console.log(JSON.stringify({coverage,evaluation:JSON.parse(validation),productionEnabled:false},null,2));
