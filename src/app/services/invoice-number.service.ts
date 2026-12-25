import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';

export interface InvoiceSequenceDoc {
  firmId: string;
  prefix: string;
  lastNumber: number;
  updatedAt: any;
}

@Injectable({
  providedIn: 'root',
})
export class InvoiceNumberService {
  constructor(private firestore: AngularFirestore) {}

  private getCompanyId(): string {
    return localStorage.getItem('uid') || '';
  }

  private extractInvoiceNumericPart(invoiceNo?: string): number {
    const match = (invoiceNo || '').match(/INV-(\d+)/i);
    return match ? parseInt(match[1], 10) : 0;
  }

  formatInvoiceNo(num: number): string {
    return `INV-${num.toString().padStart(4, '0')}`;
  }

  private async getMaxExistingInvoiceNumberForFirm(
    companyId: string,
    firmId: string
  ): Promise<number> {
    const snap = await this.firestore
      .collection('CompanyList')
      .doc(companyId)
      .collection('InvoiceList')
      .get()
      .toPromise();

    let maxNum = 0;
    snap?.forEach((doc: any) => {
      const data = doc.data();
      if (data?.isDeleted === true) return;
      const docFirmId = data?.firmId || '';
      // Match only invoices belonging to this specific firm
      if (docFirmId === firmId) {
        const num = this.extractInvoiceNumericPart(data?.invoiceNo);
        if (num > maxNum) {
          maxNum = num;
        }
      }
    });
    return maxNum;
  }

  /**
   * Atomically generates the next firm-wise Invoice Number and saves the Invoice
   * inside a single Firestore transaction so simultaneous requests never collide
   * and failed saves never consume a sequence number.
   */
  async createInvoiceWithSequence(
    firmId: string,
    buildPayload: (invoiceNo: string) => any
  ): Promise<{ invoiceId: string; invoiceNo: string; payload: any }> {
    const companyId = this.getCompanyId();
    if (!companyId) {
      throw new Error('Company session not found. Please log in again.');
    }

    const firmKey = (firmId || '').trim() || 'DEFAULT';
    const existingMax = await this.getMaxExistingInvoiceNumberForFirm(
      companyId,
      firmId || ''
    );

    const db = this.firestore.firestore;
    const companyRef = db.collection('CompanyList').doc(companyId);
    const seqRef = companyRef.collection('InvoiceSequences').doc(firmKey);
    const newInvoiceRef = companyRef.collection('InvoiceList').doc();

    const result = await db.runTransaction(async (transaction) => {
      const seqSnap = await transaction.get(seqRef);
      const currentLast = seqSnap.exists
        ? Number((seqSnap.data() as InvoiceSequenceDoc)?.lastNumber) || 0
        : 0;

      const baseNumber = Math.max(currentLast, existingMax);
      const nextNumber = baseNumber + 1;
      const invoiceNo = this.formatInvoiceNo(nextNumber);
      const now = new Date();

      const rawPayload = buildPayload(invoiceNo);
      const payload = {
        ...rawPayload,
        invoiceNo,
        isDeleted: false,
      };

      transaction.set(
        seqRef,
        {
          firmId: firmId || '',
          prefix: 'INV-',
          lastNumber: nextNumber,
          updatedAt: now,
        },
        { merge: true }
      );

      transaction.set(newInvoiceRef, payload);

      return {
        invoiceId: newInvoiceRef.id,
        invoiceNo,
        payload,
      };
    });

    return result;
  }
}
