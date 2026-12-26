import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestedBankReference} from '../lib/bank-reference.mjs';
const id='E0000000020261226181331878213219';
const other='E0000000020261226181331878213220';
const receipt=(transaction_id,amount_cents=2000,automatic_disposition)=>({extracted:{transaction_id,amount_cents},validation:{automatic_disposition}});
const order=(...payment_receipts)=>({amount_cents:2000,payment_receipts});
test('prefills a valid unique reference from triage',()=>assert.equal(suggestedBankReference(order(receipt(id))),id));
test('allows multiple receipts with the same reference',()=>assert.equal(suggestedBankReference(order(receipt(id),receipt(id))),id));
test('does not guess when multiple references differ',()=>assert.equal(suggestedBankReference(order(receipt(id),receipt(other))),''));
test('rejects wrong amount, missing or malformed reference and allocated payment',()=>{
  assert.equal(suggestedBankReference(order(receipt(id,1000))),'');
  assert.equal(suggestedBankReference(order(receipt(null))),'');
  assert.equal(suggestedBankReference(order(receipt('invalid'))),'');
  assert.equal(suggestedBankReference(order(receipt(id,2000,'already_allocated_payment'))),'');
});
