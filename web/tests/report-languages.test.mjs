import {test} from 'node:test';import assert from 'node:assert/strict';import ts from 'typescript';import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import {PDFDocument,PDFRawStream,PDFArray,decodePDFRawStream} from 'pdf-lib';import QRCode from 'qrcode';
const require=createRequire(import.meta.url),cache=new Map(),qrLinks=[];
function load(name){if(cache.has(name))return cache.get(name).exports;const module={exports:{}};cache.set(name,module);const source=readFileSync(new URL('../lib/'+name+'.ts',import.meta.url),'utf8');const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true},reportDiagnostics:true});assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);const localRequire=id=>id.startsWith('./')?load(id.slice(2)):id==='qrcode'?{...QRCode,create:(value,opts)=>{qrLinks.push(value);return QRCode.create(value,opts)}}:require(id);new Function('require','module','exports',compiled.outputText)(localRequire,module,module.exports);return module.exports}
const {reportPDF}=load('report-pdf'),{language}=load('language');
const code='00000000-0000-4000-8000-000000000001';
const fixture={id:'00000000-0000-4000-8000-000000000002',filename:'Original manuscript.docx',document_sha256:'a'.repeat(64),completed_at:'2026-11-30T00:00:00Z',methodology_version:'4.0',metrics:{stats:{words:100,sentences:4,lexicalDiversity:.5},sections:[{name:'Resumo',words:100}],comparison:{words:100,matched:11,literalMatched:8,nearAdditional:3,percent:11,sourcesCompared:1},bibliography:[{title:'Original source title',journal:'Journal',year:2025,provider:'Crossref',url:'https://doi.org/example',compared:true,doi:'example'}],providers:[{name:'Crossref',status:'ok'}]},evidence:[{title:'Original source title',doi:'example',matchedWords:11,examples:[{position:1,document:'original evidence',source:'original evidence',kind:'literal'}]}],verification:{code,issued_at:'2026-11-30T00:00:00Z'}};
function extract(doc){const out=[];for(const page of doc.getPages()){const contents=page.node.Contents();const refs=contents instanceof PDFArray?contents.asArray():[contents];for(const ref of refs){const stream=doc.context.lookup(ref);if(!(stream instanceof PDFRawStream))continue;const raw=Buffer.from(decodePDFRawStream(stream).decode()).toString('ascii');for(const m of raw.matchAll(/<([A-Fa-f0-9]+)>\s*Tj/g))out.push(Buffer.from(m[1],'hex').toString('latin1'))}}return out.join(' ')}
for(const [lang,title,verify] of [['pt','Relatório técnico de integridade textual','Validação de autenticidade'],['en','Technical report on textual integrity','Authenticity verification'],['es','Informe técnico de integridad textual','Validación de autenticidad']])test('PDF language '+lang+' keeps evidence and same verification code',async()=>{const bytes=await reportPDF(fixture,lang);const doc=await PDFDocument.load(bytes);assert.ok(doc.getPageCount()>=2);const content=extract(doc);assert.ok(content.includes(title),content.slice(0,400));assert.ok(content.includes(verify));assert.ok(content.includes('original evidence'));assert.ok(content.includes('Original source title'));assert.ok(content.includes(code));assert.ok(qrLinks.some(url=>url.endsWith('codigo='+code+'&lang='+lang)))});
test('unsupported report languages default to Portuguese',()=>{assert.equal(language('fr'),'pt');assert.equal(language(null),'pt');assert.equal(language('en'),'en');assert.equal(language('es'),'es')});

for(const lang of ['pt','en','es'])test('DeepScan v5 PDF '+lang+' includes all six ranges, source locations, web status and verification',async()=>{const f=structuredClone(fixture);f.methodology_version='5.0-deepscan';f.metrics.comparison.limited=true;f.metrics.bibliography.push({title:'Extracted web source',journal:'example.org',provider:'Tavily Web',url:'https://example.org/article',compared:true,textScope:'web_extracted',doi:'WEB:https://example.org/article'});f.metrics.bibliography.push({title:'Unavailable web source',journal:'example.org',provider:'Tavily Web',url:'https://example.org/missing',compared:false,textScope:'web_extracted',downloadStatus:'no_text'});f.evidence[0]={...f.evidence[0],commonWords:30,longestRun:24,grouping:'high',omittedRanges:1,nearLimited:true,ranges:Array.from({length:6},(_,i)=>({position:i*10+1,end:i*10+8,sourcePosition:i*10+101,sourceEnd:i*10+108,document:'deep evidence '+String(i+1),source:'source evidence '+String(i+1),kind:'literal',truncated:false}))};const pdf=await PDFDocument.load(await reportPDF(f,lang));const content=extract(pdf);assert.ok(content.includes('deep evidence 6'));assert.ok(content.includes('[151-158]'));assert.ok(content.includes('Unavailable web source'));assert.ok(content.includes(code));assert.ok(content.includes('5.0-deepscan'));assert.ok(qrLinks.some(url=>url.endsWith('codigo='+code+'&lang='+lang)));});

const {similarityScreen,writingRegularity}=load('report-screening');
test('screening bands, thresholds and abstention',()=>{
 const c={words:100,sourcesCompared:1};
 for(const [p,band] of [[0,'low'],[9.99,'low'],[10,'moderate'],[24.99,'moderate'],[25,'high'],[49.99,'high'],[50,'very_high'],[99.99,'very_high'],[100,'total']]){const s=similarityScreen({...c,percent:p},'pt');assert.equal(s.band,band);assert.equal(s.showPercent,p>=10)}
 for(const p of [null,NaN,Infinity,-1,101])assert.equal(similarityScreen({...c,percent:p},'pt').band,'unknown');
 assert.equal(similarityScreen({...c,percent:0,sourcesCompared:0},'pt').band,'unknown');
 assert.equal(similarityScreen({...c,percent:0,words:0},'pt').band,'unknown');
});
test('IEIA regularity is strictly descriptive and abstains if sample or metrics missing',()=>{
 const wp={version:'0.1-experimental',words:300,sentences:15,features:{sentenceCV:20}};
 assert.equal(writingRegularity(wp,'pt').band,'high');
 wp.features.sentenceCV=20.01;assert.equal(writingRegularity(wp,'pt').band,'moderate');
 wp.features.sentenceCV=40;assert.equal(writingRegularity(wp,'pt').band,'moderate');
 wp.features.sentenceCV=40.01;assert.equal(writingRegularity(wp,'pt').band,'low');
 for(const f of [null,{sentenceCV:NaN},{sentenceCV:-1}])assert.equal(writingRegularity({...wp,features:f},'pt'),null);
 assert.equal(writingRegularity({...wp,words:299},'pt'),null);
});
for(const [lang,low,moderate,high] of [['pt','Baixos indícios de plágio','Indícios moderados de plágio','Alta regularidade de extensão das frases'],['en','Low indications of plagiarism','Moderate indications of plagiarism','High sentence-length regularity'],['es','Bajos indicios de plagio','Indicios moderados de plagio','Alta regularidad de extensión de las frases']])test('PDF screening and IEIA scale '+lang,async()=>{
 const f=structuredClone(fixture);f.metrics.comparison.percent=0;f.metrics.comparison.matched=0;f.metrics.comparison.literalMatched=0;f.metrics.comparison.nearAdditional=0;f.evidence=[];f.metrics.writingProfile={version:'0.1-experimental',words:300,sentences:15,reason:'not_calibrated',features:{sentenceCV:10,sentenceMean:20,repeatedFivegrams:0,blocks:3}};
 let content=extract(await PDFDocument.load(await reportPDF(f,lang)));
 assert.ok(content.includes(low));assert.ok(content.includes(high));assert.ok(!content.includes('0.00% - '+low)&&!content.includes('0,00% - '+low));
 f.metrics.comparison.percent=15;f.metrics.comparison.matched=15;content=extract(await PDFDocument.load(await reportPDF(f,lang)));
 assert.ok(content.includes(moderate));assert.ok(/15[.,]00% - /.test(content));
});

test('reference mean includes verified zeroes but excludes unavailable sources, and stays distinct from overall coverage',()=>{
 const {referenceScreening}=load('report-screening');
 const sourceResults=[{title:'One',doi:'one',status:'compared',percent:0,matchedWords:0},{title:'Two',doi:'two',status:'compared',percent:20,matchedWords:20},{title:'Three',doi:'three',status:'insufficient_text',percent:0}];
 const c={words:100,percent:20,sourcesCompared:2,sourceResults};
 const b=[{title:'One',doi:'one',compared:true},{title:'Two',doi:'two',compared:true},{title:'Three',doi:'three',compared:false},{title:'Four',doi:'four',compared:false}];
 const r=referenceScreening(c,b,[]);assert.equal(r.compared,2);assert.equal(r.unavailable,2);assert.equal(r.average,10);assert.equal(r.rows[2].percent,null);assert.equal(r.rows[3].percent,null);
 assert.equal(referenceScreening({...c,sourcesCompared:3},b,[]).average,null);
 assert.equal(referenceScreening({words:100,sourcesCompared:2},b,[{title:'Two',doi:'two',matchedWords:20}]).average,null);
});
test('PDF demo shows each reference, mean, coverage and no official verification',async()=>{
 const f=structuredClone(fixture);f.metrics.comparison.sourcesCompared=2;f.metrics.comparison.percent=20;f.metrics.comparison.sourceResults=[{title:'First reference',doi:'first',status:'compared',percent:0},{title:'Second reference',doi:'second',status:'compared',percent:20},{title:'Insufficient text',status:'insufficient_text',percent:null}];f.metrics.bibliography=[];f.evidence=[];const prior=qrLinks.length;
 const content=extract(await PDFDocument.load(await reportPDF(f,'pt',{demonstration:true})));
 for(const x of ['First reference','Second reference','Insufficient text','Média final das referências: 10,00%','Cobertura global sem duplicidade: 20,00%','DEMONSTRATIVO - SEM VALIDADE DOCUMENTAL','Código de validação: não emitido'])assert.ok(content.includes(x),x);
 assert.equal(qrLinks.length,prior);
});

test('approved receipt automatically generates and archives the production reference PDF without human action',async()=>{
 const {createPdfExports}=await import('../database/edge/pdf-export.mjs');
 const f=structuredClone(fixture);f.metrics.comparison.sourcesCompared=2;f.metrics.comparison.percent=20;f.metrics.comparison.matched=20;f.metrics.comparison.sourceResults=[{title:'First reference',status:'compared',percent:0,matchedWords:0},{title:'Second reference',status:'compared',percent:20,matchedWords:20}];f.metrics.bibliography=[];f.evidence=[];
 let approved=false,stored=null,uploads=0,rendered=0;const objects=new Map();
 const db=async(path,method,body)=>{
  if(path.startsWith('reports?'))return [f];
  if(path.includes('receipt_access'))return approved;
  if(path.includes('issue_verification'))return f.verification;
  if(path.startsWith('report_exports?')){if(method==='POST'){stored=body;return [stored]}return stored?[stored]:[]}
  throw Error(path);
 };
 const exports=createPdfExports({db,storage:{get:async p=>objects.get(p),put:async(p,b)=>{uploads++;objects.set(p,b)}},render:async(r,lang)=>{rendered++;return reportPDF(r,lang)},sleep:async()=>{}});
 assert.equal(await exports.ensure(f.id,'test-user'),null);assert.equal(rendered,0);
 approved=true;const bytes=await exports.ensure(f.id,'test-user');assert.ok(bytes);const content=extract(await PDFDocument.load(bytes));
 for(const label of ['First reference','Second reference','Média final das referências: 10,00%','Cobertura global sem duplicidade: 20,00%',code])assert.ok(content.includes(label),label);
 assert.ok(!content.includes('DEMONSTRATIVO - SEM VALIDADE DOCUMENTAL'));
 assert.ok(stored.pdf_sha256);assert.equal(stored.pdf_sha256.length,64);assert.equal(uploads,1);
 assert.deepEqual(await exports.ensure(f.id,'test-user'),bytes);assert.equal(uploads,1);assert.equal(rendered,1);
});
