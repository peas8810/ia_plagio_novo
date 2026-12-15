import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeReceipt,receiptIssues,reconcileReceipts,validE2E} from '../database/edge/receipt-calibration.mjs';
const b={amount_cents:2000,recipient_cnpj:'53.275.018/0001-62',recipient_name:'Editora UJN',recipient_bank:'NU PAGAMENTOS S.A.',transaction_id:'E1234567820261215193753ABC1234',txid:'abcdefghijklmnopqrstuvwx',paid_at:'2026-12-15T16:38:49-03:00',payment_status:'completed'};
// Synthetic E2E: exactly 32 chars, valid UTC timestamp, no real transaction data.
b.transaction_id='E'+'12345678'+'202612151637'+'ABCDEFGHIJK';b.paid_at='2026-12-15T13:38:49-03:00';
test('complete consistent reading needs no second pass',()=>assert.deepEqual(receiptIssues(b,{amount_cents:2000,txid:b.txid}),[]));
test('only formatting changes; absent marker becomes null, never invent digits',()=>{assert.equal(normalizeReceipt({...b,txid:'null'}).txid,null);assert.equal(normalizeReceipt({...b,transaction_id:b.transaction_id.slice(0,20)+'\n '+b.transaction_id.slice(20)}).transaction_id,b.transaction_id);assert.equal(validE2E(b.transaction_id.slice(0,-1)),false)});
test('malformed E2E can be replaced with valid independent transcription',()=>{const result=reconcileReceipts({...b,transaction_id:b.transaction_id.slice(0,-1)},b);assert.equal(result.receipt.transaction_id,b.transaction_id);assert.deepEqual(result.conflicts,[])});
test('different valid identifiers, amounts, dates and statuses are conflicts',()=>{for(const [field,value] of [['transaction_id',b.transaction_id.slice(0,-1)+'Z'],['txid','other123'],['amount_cents',3000],['payment_status','scheduled'],['paid_at','2026-12-15T13:45:49-03:00']])assert.ok(reconcileReceipts(b,{...b,[field]:value}).conflicts.includes(field),field)});
test('order mismatch and malformed UTC date trigger re-read',()=>{assert.ok(receiptIssues(b,{txid:'other123'}).includes('txid'));assert.ok(receiptIssues({...b,paid_at:'2026-12-15T15:38:49-03:00'}).includes('e2e_time'))});
