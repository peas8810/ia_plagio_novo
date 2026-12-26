// A receipt is triage evidence, never proof of bank settlement.
// Suggest only one unambiguous reference for the selected order.
export function suggestedBankReference(order) {
  const ids = new Set();
  for (const receipt of order.payment_receipts ?? []) {
    if (receipt.validation?.automatic_disposition === 'already_allocated_payment') continue;
    const extracted = receipt.extracted;
    if (extracted?.amount_cents !== order.amount_cents) continue;
    const id = typeof extracted.transaction_id === 'string' ? extracted.transaction_id.trim() : '';
    if (/^E[0-9]{8}[0-9]{8}[A-Za-z0-9]{15}$/.test(id)) ids.add(id);
  }
  return ids.size === 1 ? [...ids][0] : '';
}
