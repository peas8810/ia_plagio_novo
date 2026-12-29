export type FinanceInput=Partial<Record<'paid_cents'|'document_approved_cents'|'paid_month_cents'|'document_approved_month_cents'|'pending_cents',number>>;
export function managementFinance(summary?:FinanceInput):{confirmed:number|null;approved:number|null;total:number|null;confirmedMonth:number|null;approvedMonth:number|null;month:number|null;pending:number|null;confirmedShare:number};
