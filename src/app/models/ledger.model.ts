export interface BankMaster {
  id?: string;
  bankName: string;
  isActive: boolean;
  createdAt?: any;
  updatedAt?: any;
  isDeleted?: boolean;
}

export interface PartyPayment {
  id?: string;
  firmId: string;
  partyId: string;
  partyName: string;
  paymentDate: any;
  chequeNumber?: string;
  bankId: string;
  bankName: string;
  amount: number;
  remarks?: string;
  createdAt?: any;
  updatedAt?: any;
  isDeleted?: boolean;
}

export interface PartyOpeningBalance {
  id?: string;
  firmId: string;
  partyId: string;
  openingBalanceAmount: number;
  openingBalanceType: 'DB' | 'CR';
  effectiveDate: any;
  createdAt?: any;
  updatedAt?: any;
  isDeleted?: boolean;
}

export type LedgerTransactionType = 'SALE' | 'BRCT';

export interface PartyLedgerTransaction {
  id?: string;
  firmId: string;
  partyId: string;
  transactionType: LedgerTransactionType;
  transactionDate: any;
  referenceId: string;
  referenceNumber: string;
  particulars: string;
  chequeNumber?: string;
  bankId?: string;
  bankName?: string;
  debitAmount: number;
  creditAmount: number;
  createdAt?: any;
  updatedAt?: any;
  isDeleted?: boolean;
}

export interface AccountStatementRow {
  date: Date;
  docOrChqNo: string;
  type: 'Sale' | 'BRct';
  particulars: string;
  creditAmount: number;
  debitAmount: number;
  runningBalanceSigned: number;
  runningBalanceFormatted: string;
}

export interface AccountStatementResult {
  firm: any;
  party: any;
  startDate: Date;
  endDate: Date;
  hasManualOpeningBalance: boolean;
  openingBalanceRecord: PartyOpeningBalance | null;
  openingBalanceSigned: number;
  openingBalanceFormatted: string;
  rows: AccountStatementRow[];
  totalCredit: number;
  totalDebit: number;
  closingBalanceSigned: number;
  closingBalanceFormatted: string;
}
