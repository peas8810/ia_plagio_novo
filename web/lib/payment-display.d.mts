export type PaymentLabelInput={status?:string|null;releasedAt?:string|null;receiptStatus?:string|null;consistent?:boolean|null;disposition?:string|null};
export function isDocumentApproved(status?:string|null,releasedAt?:string|null):boolean;
export function isOperationallyReleased(status?:string|null,releasedAt?:string|null):boolean;
export function paymentLabel(input?:PaymentLabelInput):string;
export function emissionLabel(input?:{issuedAt?:string|null;revokedAt?:string|null;status?:string|null;releasedAt?:string|null}):string;
