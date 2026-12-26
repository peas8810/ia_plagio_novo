export function suggestedBankReference(order: {
  amount_cents: number;
  payment_receipts?: {
    validation?: {automatic_disposition?: string};
    extracted?: {amount_cents?: number | null; transaction_id?: string | null};
  }[];
}): string;
