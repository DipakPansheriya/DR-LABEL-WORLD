import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { Timestamp } from 'firebase/firestore';
import {
  AccountStatementResult,
  AccountStatementRow,
  PartyLedgerTransaction,
  PartyOpeningBalance,
} from '../models/ledger.model';
import { formatPdfCurrency, roundAmount } from '../pipe/amount.pipe';

@Injectable({
  providedIn: 'root',
})
export class LedgerService {
  constructor(private firestore: AngularFirestore) {}

  private getCompanyId(): string {
    return localStorage.getItem('uid') || '';
  }

  toJsDate(val: any): Date | null {
    if (!val) return null;
    if (val instanceof Timestamp) return val.toDate();
    if (typeof val.toDate === 'function') return val.toDate();
    if (val.seconds) return new Date(val.seconds * 1000);
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  }

  formatBalanceWithIndicator(signedAmount: number): string {
    const rounded = roundAmount(signedAmount);
    if (Math.abs(rounded) < 0.005) {
      return '0.00';
    }
    const absFormatted = formatPdfCurrency(Math.abs(rounded));
    return rounded > 0 ? `${absFormatted} DB` : `${absFormatted} CR`;
  }

  async syncInvoiceDebitEntry(invoiceId: string, invoiceData: any): Promise<void> {
    const companyId = this.getCompanyId();
    if (!companyId || !invoiceId || !invoiceData?.partyId) return;

    const docId = `SALE_${invoiceId}`;
    const docRef = this.firestore
      .collection('CompanyList')
      .doc(companyId)
      .collection('partyLedgerTransactions')
      .doc(docId);

    const now = new Date();
    const debitAmount = roundAmount(Number(invoiceData.grandTotal) || 0);
    const particulars = invoiceData.isGst ? 'Sales A/c. (GST)' : 'Sales A/c.';

    const payload: PartyLedgerTransaction = {
      firmId: invoiceData.firmId || '',
      partyId: invoiceData.partyId,
      transactionType: 'SALE',
      transactionDate: invoiceData.invoiceDate || now,
      referenceId: invoiceId,
      referenceNumber: (invoiceData.invoiceNo || '').toString(),
      particulars,
      chequeNumber: '',
      bankId: '',
      bankName: '',
      debitAmount,
      creditAmount: 0,
      updatedAt: now,
      isDeleted: false,
    };

    const existing = await docRef.get().toPromise();
    if (existing?.exists) {
      await docRef.update(payload);
    } else {
      await docRef.set({ ...payload, createdAt: now });
    }
  }

  async softDeleteInvoiceLedgerEntry(invoiceId: string): Promise<void> {
    const companyId = this.getCompanyId();
    if (!companyId || !invoiceId) return;
    const docRef = this.firestore
      .collection('CompanyList')
      .doc(companyId)
      .collection('partyLedgerTransactions')
      .doc(`SALE_${invoiceId}`);

    const snap = await docRef.get().toPromise();
    if (snap?.exists) {
      await docRef.update({ isDeleted: true, updatedAt: new Date() });
    }
  }

  async syncPaymentCreditEntry(paymentId: string, paymentData: any): Promise<void> {
    const companyId = this.getCompanyId();
    if (!companyId || !paymentId || !paymentData?.partyId) return;

    const docId = `BRCT_${paymentId}`;
    const docRef = this.firestore
      .collection('CompanyList')
      .doc(companyId)
      .collection('partyLedgerTransactions')
      .doc(docId);

    const now = new Date();
    const creditAmount = roundAmount(Number(paymentData.amount) || 0);

    const payload: PartyLedgerTransaction = {
      firmId: paymentData.firmId || '',
      partyId: paymentData.partyId,
      transactionType: 'BRCT',
      transactionDate: paymentData.paymentDate || now,
      referenceId: paymentId,
      referenceNumber: (paymentData.chequeNumber || '').toString().trim(),
      particulars: paymentData.bankName || 'Bank Receipt',
      chequeNumber: (paymentData.chequeNumber || '').toString().trim(),
      bankId: paymentData.bankId || '',
      bankName: paymentData.bankName || '',
      debitAmount: 0,
      creditAmount,
      updatedAt: now,
      isDeleted: false,
    };

    const existing = await docRef.get().toPromise();
    if (existing?.exists) {
      await docRef.update(payload);
    } else {
      await docRef.set({ ...payload, createdAt: now });
    }
  }

  async softDeletePaymentLedgerEntry(paymentId: string): Promise<void> {
    const companyId = this.getCompanyId();
    if (!companyId || !paymentId) return;
    const docRef = this.firestore
      .collection('CompanyList')
      .doc(companyId)
      .collection('partyLedgerTransactions')
      .doc(`BRCT_${paymentId}`);

    const snap = await docRef.get().toPromise();
    if (snap?.exists) {
      await docRef.update({ isDeleted: true, updatedAt: new Date() });
    }
  }

  async saveOpeningBalance(ob: PartyOpeningBalance): Promise<void> {
    const companyId = this.getCompanyId();
    if (!companyId || !ob.partyId) return;
    const firmKey = ob.firmId || 'DEFAULT';
    const docId = `OB_${firmKey}_${ob.partyId}`;
    const docRef = this.firestore
      .collection('CompanyList')
      .doc(companyId)
      .collection('PartyOpeningBalanceList')
      .doc(docId);

    const now = new Date();
    const payload: PartyOpeningBalance = {
      firmId: ob.firmId || '',
      partyId: ob.partyId,
      openingBalanceAmount: roundAmount(Math.max(0, Number(ob.openingBalanceAmount) || 0)),
      openingBalanceType: ob.openingBalanceType === 'CR' ? 'CR' : 'DB',
      effectiveDate: ob.effectiveDate || now,
      updatedAt: now,
      isDeleted: false,
    };

    const snap = await docRef.get().toPromise();
    if (snap?.exists) {
      await docRef.update(payload);
    } else {
      await docRef.set({ ...payload, createdAt: now });
    }
  }

  buildAccountStatement(params: {
    firm: any;
    party: any;
    startDate: Date;
    endDate: Date;
    ledgerTransactions: PartyLedgerTransaction[];
    historicalInvoices?: any[];
    openingBalanceRecord: PartyOpeningBalance | null;
  }): AccountStatementResult {
    const firmId = params.firm?.id || '';
    const partyId = params.party?.id || '';

    const startBoundary = new Date(params.startDate);
    startBoundary.setHours(0, 0, 0, 0);
    const endBoundary = new Date(params.endDate);
    endBoundary.setHours(23, 59, 59, 999);

    // Filter active ledger transactions for the selected Firm & Party
    const activeLedger = (params.ledgerTransactions || []).filter(
      (tx) =>
        tx?.isDeleted !== true &&
        tx?.partyId === partyId &&
        (!firmId || !tx?.firmId || tx.firmId === firmId)
    );

    // Backward-compatible inclusion of historical invoices not yet in partyLedgerTransactions
    const syncedInvoiceIds = new Set(
      activeLedger
        .filter((tx) => tx.transactionType === 'SALE' && tx.referenceId)
        .map((tx) => tx.referenceId)
    );

    const fallbackInvoiceTxs: PartyLedgerTransaction[] = (params.historicalInvoices || [])
      .filter(
        (inv) =>
          inv?.isDeleted !== true &&
          inv?.partyId === partyId &&
          (!firmId || !inv?.firmId || inv.firmId === firmId) &&
          inv?.id &&
          !syncedInvoiceIds.has(inv.id)
      )
      .map((inv) => ({
        id: `SALE_${inv.id}`,
        firmId: inv.firmId || firmId,
        partyId: inv.partyId,
        transactionType: 'SALE',
        transactionDate: inv.invoiceDate,
        referenceId: inv.id,
        referenceNumber: (inv.invoiceNo || '').toString(),
        particulars: inv.isGst ? 'Sales A/c. (GST)' : 'Sales A/c.',
        debitAmount: roundAmount(Number(inv.grandTotal) || 0),
        creditAmount: 0,
        createdAt: inv.createdAt || inv.invoiceDate,
      }));

    const combined = [...activeLedger, ...fallbackInvoiceTxs]
      .map((tx) => ({
        ...tx,
        _jsDate: this.toJsDate(tx.transactionDate) || new Date(0),
      }))
      .sort((a, b) => {
        const dateDiff = a._jsDate.getTime() - b._jsDate.getTime();
        if (dateDiff !== 0) return dateDiff;
        if (a.transactionType !== b.transactionType) {
          return a.transactionType === 'SALE' ? -1 : 1;
        }
        return (a.referenceNumber || '').localeCompare(b.referenceNumber || '');
      });

    // Manual opening balance (if configured)
    let baseOpeningSigned = 0;
    let obEffectiveTime = 0;
    const ob = params.openingBalanceRecord;
    if (ob && ob.isDeleted !== true) {
      const obAmt = roundAmount(Number(ob.openingBalanceAmount) || 0);
      const signed = ob.openingBalanceType === 'CR' ? -obAmt : obAmt;
      const effDate = this.toJsDate(ob.effectiveDate);
      if (effDate) {
        effDate.setHours(0, 0, 0, 0);
        obEffectiveTime = effDate.getTime();
      }
      if (!effDate || effDate.getTime() <= startBoundary.getTime()) {
        baseOpeningSigned = signed;
      }
    }

    // Add all transactions strictly before startDate (and >= effectiveDate if set)
    let priorDelta = 0;
    const periodTxs: typeof combined = [];

    for (const tx of combined) {
      const t = tx._jsDate.getTime();
      if (t < startBoundary.getTime()) {
        if (!obEffectiveTime || t >= obEffectiveTime) {
          priorDelta = roundAmount(
            priorDelta +
              (Number(tx.debitAmount) || 0) -
              (Number(tx.creditAmount) || 0)
          );
        }
      } else if (t <= endBoundary.getTime()) {
        periodTxs.push(tx);
      }
    }

    const openingBalanceSigned = roundAmount(baseOpeningSigned + priorDelta);
    let running = openingBalanceSigned;
    let totalCredit = 0;
    let totalDebit = 0;

    const rows: AccountStatementRow[] = periodTxs.map((tx) => {
      const debit = roundAmount(Number(tx.debitAmount) || 0);
      const credit = roundAmount(Number(tx.creditAmount) || 0);
      totalDebit = roundAmount(totalDebit + debit);
      totalCredit = roundAmount(totalCredit + credit);
      running = roundAmount(running + debit - credit);

      return {
        date: tx._jsDate,
        docOrChqNo:
          tx.transactionType === 'SALE'
            ? tx.referenceNumber || '-'
            : tx.chequeNumber || tx.referenceNumber || '-',
        type: tx.transactionType === 'SALE' ? 'Sale' : 'BRct',
        particulars:
          tx.transactionType === 'SALE'
            ? tx.particulars || 'Sales A/c.'
            : tx.bankName || tx.particulars || 'Bank Receipt',
        creditAmount: credit,
        debitAmount: debit,
        runningBalanceSigned: running,
        runningBalanceFormatted: this.formatBalanceWithIndicator(running),
      };
    });

    const closingBalanceSigned = roundAmount(
      openingBalanceSigned + totalDebit - totalCredit
    );

    return {
      firm: params.firm,
      party: params.party,
      startDate: startBoundary,
      endDate: endBoundary,
      hasManualOpeningBalance: Boolean(ob && ob.isDeleted !== true),
      openingBalanceRecord: ob,
      openingBalanceSigned,
      openingBalanceFormatted: this.formatBalanceWithIndicator(openingBalanceSigned),
      rows,
      totalCredit,
      totalDebit,
      closingBalanceSigned,
      closingBalanceFormatted: this.formatBalanceWithIndicator(closingBalanceSigned),
    };
  }
}
