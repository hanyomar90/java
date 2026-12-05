import { Product, Role } from './models';

export const PRODUCT_LABEL: Record<string, string> = {
  LC: 'Import letter of credit',
  LG: 'Letter of guarantee',
  IDC: 'Import documentary collection',
  OUTWARD_TRANSFER: 'Outward transfer',
  INWARD_TRANSFER: 'Inward transfer',
  FX: 'FX deal',
};

export const PRODUCT_SHORT: Record<string, string> = {
  LC: 'LC', LG: 'LG', IDC: 'IDC', OUTWARD_TRANSFER: 'Transfer out', INWARD_TRANSFER: 'Transfer in', FX: 'FX',
};

export const ROLE_LABEL: Record<Role, string> = {
  BRANCH_MAKER: 'Branch maker',
  BRANCH_CHECKER: 'Branch checker',
  OPS_MAKER: 'Central ops maker',
  OPS_CHECKER: 'Central ops checker',
  CM_MAKER: 'Capital market maker',
  CM_CHECKER: 'Capital market checker',
  FEES_MAKER: 'Fees maker',
  FEES_CHECKER: 'Fees checker',
};

export const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Draft',
  BLOCKED: 'Blocked',
  PENDING_BRANCH_CHECKER: 'Waiting for branch checker',
  PENDING_OPS_MAKER: 'Waiting for central ops review',
  PENDING_FX: 'Waiting for FX deal',
  PENDING_OPS_CHECKER: 'Waiting for authorization',
  RETURNED: 'Returned to maker',
  CANCELLED: 'Rejected',
  SUBMITTED: 'Sent, awaiting network',
  ACCEPTED: 'Completed',
  REJECTED: 'Rejected by network',
  INVESTIGATION: 'Under investigation',
  COMPLETED: 'Completed',
  EXCEPTION: 'Exception',
  CREDITED: 'Credited',
  RETURNED_TO_SENDER: 'Returned to sender',
  REQUESTED: 'To be priced',
  PRICED: 'Priced, to approve',
  BOOKED: 'Booked',
  ACTIVE: 'Active',
  PENDING_APPROVAL: 'Pending approval',
  INACTIVE: 'Superseded',
};

/** Colour family for a status chip. */
export function statusTone(s: string): string {
  switch (s) {
    case 'ACCEPTED': case 'COMPLETED': case 'CREDITED': case 'BOOKED': case 'ACTIVE': return 'good';
    case 'BLOCKED': case 'CANCELLED': case 'REJECTED': case 'RETURNED_TO_SENDER': return 'bad';
    case 'RETURNED': case 'EXCEPTION': case 'INVESTIGATION': case 'PRICED': case 'PENDING_APPROVAL': return 'warn';
    case 'DRAFT': case 'INACTIVE': return 'muted';
    default: return 'info';
  }
}

export const ACTION_LABEL: Record<string, string> = {
  CREATE: 'Created draft', SUBMIT: 'Submitted', APPROVE: 'Approved', RETURN: 'Returned', REJECT: 'Rejected',
  RELEASE: 'Authorized and sent', SCREEN: 'Re-screened', NETWORK: 'Network status', FX_PRICED: 'FX deal priced', FX_BOOKED: 'FX deal booked',
  FX_REJECTED: 'FX deal rejected', SYSTEM: 'System',
};

export const DECISION_LABEL: Record<string, string> = {
  RELEASE: 'Release funds to the customer',
  RETURN: 'Return funds to the sender (pacs.004)',
  CONFIRM_ACCEPTED: 'Network confirmed: accepted',
  CONFIRM_REJECTED: 'Network confirmed: rejected (reverse the debit)',
};

export const PRODUCTS_FOR_CAPTURE: { code: Product; title: string; blurb: string }[] = [
  { code: 'LC', title: 'Import LC', blurb: 'Issue a letter of credit. Sent by SWIFT MT700.' },
  { code: 'LG', title: 'Letter of guarantee', blurb: 'Issue a bid, performance or payment guarantee. SWIFT MT760.' },
  { code: 'IDC', title: 'Import collection', blurb: 'Register documents and pay (D/P) or accept (D/A).' },
  { code: 'OUTWARD_TRANSFER', title: 'Outward transfer', blurb: 'Pay a beneficiary abroad by PAPSS or SWIFT.' },
  { code: 'FX', title: 'FX deal', blurb: 'Convert between two of the customer’s accounts.' },
];

/** Readable labels for coded values in product terms. */
export const VALUE_LABEL: Record<string, Record<string, string>> = {
  purposeCode: { GDDS: 'Goods (trade)', SERV: 'Services', SUPP: 'Supplier payment', EDUC: 'Education', MDCS: 'Medical', FAMI: 'Family support' },
  charges: { SHA: 'SHA · shared', OUR: 'OUR · customer pays all', BEN: 'BEN · beneficiary pays' },
  tenor: { SIGHT: 'At sight', USANCE: 'Usance (deferred)' },
  terms: { DP: 'D/P · documents against payment', DA: 'D/A · documents against acceptance' },
  guaranteeType: { BID: 'Bid bond', PERFORMANCE: 'Performance', ADVANCE_PAYMENT: 'Advance payment', FINANCIAL: 'Financial / payment' },
  opsDecision: { RELEASE: 'Release to customer', RETURN: 'Return to sender' },
};
