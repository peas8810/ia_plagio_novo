import ts from 'typescript';
import {readFile,writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {compare} from '../lib/similarity.mjs';
import {analyzeText} from '../lib/stats.mjs';
import {sections} from '../lib/sections.mjs';
import {researchQuery} from '../lib/research-query.mjs';
const temporary=[];
async function load(name){const original=await readFile(resolve('lib',name+'.ts'),'utf8');const source=original.replace("import 'server-only';",'');const file=resolve('lib','.release-check-'+name+'-'+process.pid+'.mjs');await writeFile(file,ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText);temporary.push(file);return import(pathToFileURL(file).href)}
try{
 const {searchWorks}=await load('discover');
 const {reportPDF}=await load('report-pdf');
 const query=researchQuery('Microplastics pollution aquatic toxicology. Microplastics exposure in aquatic organisms. Toxicology and pollution.');
 const result=await searchWorks(query);
 const sources=result.works.filter(w=>w.abstract.trim()).map(w=>({title:w.title,text:w.abstract,doi:w.doi,url:w.url}));
 console.log('SCIENCE_SMOKE providers '+JSON.stringify(result.providers)+' publications '+result.works.length+' abstracts '+sources.length);
 assert.ok(sources.length>0,'No abstracts returned by scientific providers');
 const manuscript=sources[0].text.slice(0,1500);
 const match=compare(manuscript,sources);
 assert.ok(match.matched>=8&&match.percent>0,'Known matching source did not match');
 console.log('SCIENCE_SMOKE literal comparison PASS');
 const pdf=await reportPDF({id:'00000000-0000-4000-8000-000000000001',filename:'Teste de homologação fictício.txt',document_sha256:'a'.repeat(64),completed_at:'2026-11-30T00:00:00Z',methodology_version:'3.4',metrics:{stats:analyzeText(manuscript),sections:sections(manuscript),comparison:match,bibliography:result.works.map(({abstract,...w})=>({...w,compared:!!abstract.trim()})),providers:result.providers,query},evidence:match.evidence});
 const parsed=await PDFDocument.load(pdf);assert.ok(parsed.getPageCount()>0&&pdf.length>1000);console.log('PDF_SMOKE PASS pages '+parsed.getPageCount()+' bytes '+pdf.length);
 if(process.argv.includes('--ai')){const {semantic,agents}=await load('ai-analysis');const s=await semantic('Synthetic research text about aquatic microplastics and toxicology. This is a fictional test and not a real manuscript.',[{title:'Synthetic source',text:'Aquatic microplastics research and toxicology.'}]);assert.equal(s.sources.length,1);const a=await agents({test:true,stats:{words:15},semantic:s,literal:{percent:0,sources:1}});const valid=a.agents.filter(x=>x.opinion&&x.opinion!=='Indisponível').length;console.log('AI_SMOKE agents '+valid+'/5 semantic PASS');assert.equal(valid,5,'One or more AI agents unavailable')}
}catch(e){console.error('RELEASE_SMOKE FAILED',e instanceof Error?e.message:'Unknown');process.exitCode=1}finally{await Promise.all(temporary.map(p=>unlink(p).catch(()=>{})))}
