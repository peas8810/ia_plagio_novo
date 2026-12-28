// Offline by default. Supply exact approved terms with --query to enable network discovery.
import fs from 'node:fs';
import {parseArgs} from 'node:util';
import {analyzeOnDemand,proposeSearchTerms} from './pipeline.mjs';
import {localNLI} from './nli/local-nli.mjs';
import {localEncoder} from './local-encoder.mjs';
import {retrieveOpenBody} from './open-body.mjs';
import {createDiscoveryEngine} from '../../lib/discovery-engine.mjs';
const {values}=parseArgs({options:{file:{type:'string'},query:{type:'string'},'model-dir':{type:'string'},'nli-model-dir':{type:'string'},python:{type:'string'},'suggest-only':{type:'boolean'}},strict:true});
if(!values.file||fs.statSync(values.file).size>400000)throw Error('bounded UTF-8 text file required');
const text=fs.readFileSync(values.file,'utf8');
if(values['suggest-only'])console.log(proposeSearchTerms(text));
else{
 const embedBatch=values['model-dir']?localEncoder({modelDir:values['model-dir'],python:values.python||'python3'}):undefined;
 const nliBatch=values['nli-model-dir']?localNLI({modelDir:values['nli-model-dir'],python:values.python||'python3'}):undefined;
 const r=await analyzeOnDemand({text,approvedQuery:values.query,externalConsent:typeof values.query==='string'},{discover:createDiscoveryEngine(),hydrateWork:retrieveOpenBody,embedBatch,nliBatch,encoderName:'intfloat/multilingual-e5-small ONNX INT8'});
 // No manuscript or candidate body dump; matched evidence is still sensitive. Keep stdout private.
 console.log(JSON.stringify(r,null,2));
}
