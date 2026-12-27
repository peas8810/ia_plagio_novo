// Operational labels must never imply bank confirmation from receipt approval.
export function isDocumentApproved(status, releasedAt){
 return status==='review'&&Boolean(releasedAt);
}
export function isOperationallyReleased(status,releasedAt){
 return status==='paid'||isDocumentApproved(status,releasedAt);
}
export function paymentLabel({status, releasedAt, receiptStatus, consistent, disposition}={}){
 if(status==='paid')return 'Pagamento confirmado';
 if(status==='cancelled')return 'Cancelado';
 if(status==='refunded')return 'Reembolsado';
 if(isDocumentApproved(status,releasedAt))return 'Comprovante aprovado';
 if(disposition==='already_allocated_payment')return 'Comprovante já utilizado';
 if(receiptStatus==='processing')return 'Validando comprovante';
 if(receiptStatus==='unreadable'||consistent===false||disposition==='different_order')return 'Comprovante inconsistente';
 if(status==='review'||receiptStatus==='read')return 'Comprovante recebido';
 if(status==='pending')return 'Aguardando pagamento';
 return 'Sem pedido';
}
export function emissionLabel({issuedAt,revokedAt,status,releasedAt}={}){
 if(revokedAt)return 'Revogado';
 if(issuedAt)return 'Relatório emitido';
 if(isOperationallyReleased(status,releasedAt))return 'Gerando PDF automaticamente';
 return 'Não emitido';
}
