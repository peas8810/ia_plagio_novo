// The backend returns mutually exclusive amounts: confirmed bank receipts and documentary approvals.
const amount=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const add=(a,b)=>a===null||b===null?null:a+b;
export function managementFinance(summary={}){
 const confirmed=amount(summary.paid_cents),approved=amount(summary.document_approved_cents),confirmedMonth=amount(summary.paid_month_cents),approvedMonth=amount(summary.document_approved_month_cents);
 const total=add(confirmed,approved),month=add(confirmedMonth,approvedMonth);
 return {confirmed,approved,total,confirmedMonth,approvedMonth,month,pending:amount(summary.pending_cents),confirmedShare:total===null||total===0?0:100*confirmed/total};
}
