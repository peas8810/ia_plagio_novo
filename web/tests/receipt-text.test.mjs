import test from 'node:test';
import assert from 'node:assert/strict';
import {parseReceiptText} from '../database/edge/receipt-text.mjs';
const receipt='Comprovante PIX realizado com sucesso Valor pago R$ 20,00 Data da transação 14/12/2026 às 14:02:00 ID da transação E12345678202612141702ABCDEFGHIJK Recebedor EDITORA UJN CNPJ 53.275.018/0001-62 NU PAGAMENTOS - IP Pagador Pessoa';
test('native receipt extracts only explicit fields',()=>{const r=parseReceiptText(receipt);assert.equal(r.amount_cents,2000);assert.equal(r.recipient_cnpj,'53275018000162');assert.equal(r.paid_at,'2026-12-14T14:02:00-03:00');assert.equal(r.txid,null)});
test('rejects wrong CNPJ, scheduled payment, ambiguous amount and missing recipient section',()=>{for(const s of [receipt.replace('53.275.018/0001-62','18.236.120/0001-58'),receipt.replace('realizado com sucesso','agendado'),receipt.replace('Valor pago R$ 20,00','Valor pago R$ 20,00 Valor R$ 30,00'),receipt.replace('Recebedor','Pagador')])assert.equal(parseReceiptText(s),null)});
