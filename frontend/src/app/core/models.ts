export type Role =
  | 'BRANCH_MAKER' | 'BRANCH_CHECKER' | 'OPS_MAKER' | 'OPS_CHECKER'
  | 'CM_MAKER' | 'CM_CHECKER' | 'FEES_MAKER' | 'FEES_CHECKER';

export type Product = 'LC' | 'LG' | 'IDC' | 'OUTWARD_TRANSFER' | 'INWARD_TRANSFER' | 'FX';
export type Route = 'PAPSS' | 'SWIFT' | 'NONE';

export interface User { username: string; displayName: string; branchCode: string | null; roles: Role[]; }

export interface RequestSummary {
  id: number; reference: string; product: Product; eventType: string; direction: string; status: string;
  branchCode: string; customerName: string; counterpartyName: string; counterpartyBankName: string;
  amount: number; currency: string; route: Route; messageType: string; createdBy: string; createdAt: string; updatedAt: string;
}

export interface AllowedAction { action: string; label: string; needsComment: boolean; decisions: string[]; }

export interface ActionView { id: number; actor: string; actorRole: string; actionCode: string; fromStatus: string; toStatus: string; comment: string; createdAt: string; }
export interface MessageView { id: number; rail: string; messageType: string; direction: string; payload: string; status: string; createdAt: string; }
export interface DocumentView { id: number; fileName: string; contentType: string; sizeBytes: number; uploadedBy: string; uploadedAt: string; }
export interface PostingView { operation: string; accountNo: string; amount: number; currency: string; coreRef: string; createdAt: string; }

export interface Deal {
  id: number; reference: string; requestId: number; requestReference: string; product: Product; branchCode: string;
  customerName: string; sellCurrency: string; buyCurrency: string; buyAmount: number; indicativeRate: number;
  interbankRate: number | null; marginBps: number | null; customerRate: number | null; sellAmount: number | null;
  status: string; requestedAt: string; pricedBy: string | null; pricedAt: string | null; validUntil: string | null;
  decidedBy: string | null; decidedAt: string | null; comment: string | null; expired: boolean;
}

export interface RequestDetail {
  request: RequestSummary;
  fields: Record<string, any> & { details: Record<string, any> };
  actions: ActionView[]; messages: MessageView[]; documents: DocumentView[]; postings: PostingView[]; deals: Deal[];
  allowedActions: AllowedAction[]; blockedReason: string | null; canEdit: boolean;
}

export interface Preview {
  route: Route; routeReason: string; messageType: string | null; feeAmount: number; feeCurrency: string; feeBasis: string;
  accountCurrency: string | null; fxRequired: boolean; fxSource: string | null; indicativeRate: number | null;
  estimatedDebit: number | null; estimatedHold: number | null; bankName: string | null; bankAllowed: boolean | null;
  papssParticipant: boolean | null; availableBalance: number | null; warnings: string[];
}

export interface Account { accountNo: string; customerName: string; cif: string; branchCode: string; currency: string; balance: number; heldAmount: number; accountStatus: string; }
export interface Bank { bic: string; bankName: string; country: string; region: string; papssParticipant: boolean; allowed: boolean; }

export interface FeeRow {
  id: number; product: Product; route: Route; feeCurrency: string; fixedAmount: number; percentage: number;
  minAmount: number; maxAmount: number; status: string; replacesId: number | null; changeReason: string | null;
  proposedBy: string | null; proposedAt: string | null; decidedBy: string | null; decidedAt: string | null; decisionComment: string | null;
}
