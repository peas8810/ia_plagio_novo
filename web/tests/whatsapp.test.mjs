import {test} from 'node:test';import assert from 'node:assert/strict';import ts from 'typescript';import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../lib/whatsapp.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const m={exports:{}};new Function('module','exports',compiled)(m,m.exports);const {normalizeWhatsApp}=m.exports;
test('Brazilian international WhatsApp normalization',()=>assert.equal(normalizeWhatsApp('+55 (31) 99999-9999'),'+5531999999999'));
test('international numbers preserved',()=>{assert.equal(normalizeWhatsApp('+1 202 555 0123'),'+12025550123');assert.equal(normalizeWhatsApp('+34 612 345 678'),'+34612345678')});
test('missing, local, malformed and too-long contacts rejected',()=>{for(const s of ['',null,12345,'31999999999','+0123456789','+12','+1234567890123456','+55 abc 99999','+55+31999999999'])assert.equal(normalizeWhatsApp(s),null)});
