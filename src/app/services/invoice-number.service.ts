import { Injectable, NgZone } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';

export interface PartyInvoiceSequenceDoc {
  partyId: string;
  lastNumber: number;
  updatedAt: any;
}

@Injectable({
  providedIn: 'root',
})
export class InvoiceNumberService {
  constructor(
    private firestore: AngularFirestore,
    private ngZone: NgZone
  ) {}

  private getCompanyId(): string {
    return localStorage.getItem('uid') || '';
  }

  private extractNumericInvoiceNo(invoiceNo?: string): number {
    const raw = (invoiceNo || '').toString().trim();
    if (!raw) return 0;
    if (/^\d+$/.test(raw)) {
      return parseInt(raw, 10);
    }
    const match = raw.match(/(\d+)$/);
    return match ? parseInt(match[1], 10) : 0;
  }

  private async getMaxExistingInvoiceNumberForParty(
    companyId: string,
    partyId: string
  ): Promise<number> {
    if (!partyId) return 0;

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
      if ((data?.partyId || '').trim() === partyId.trim()) {
        const num = this.extractNumericInvoiceNo(data?.invoiceNo);
        if (num > maxNum) {
          maxNum = num;
        }
      }
    });
    return maxNum;
  }

  async previewNextInvoiceNoForParty(partyId: string): Promise<string> {
    const companyId = this.getCompanyId();
    const cleanPartyId = (partyId || '').trim();
    if (!companyId || !cleanPartyId) return '--';

    try {
      const [seqSnap, partySnap, existingMax] = await Promise.all([
        this.firestore
          .collection('CompanyList')
          .doc(companyId)
          .collection('PartyInvoiceSequences')
          .doc(cleanPartyId)
          .get()
          .toPromise(),
        this.firestore
          .collection('CompanyList')
          .doc(companyId)
          .collection('PartyList')
          .doc(cleanPartyId)
          .get()
          .toPromise(),
        this.getMaxExistingInvoiceNumberForParty(companyId, cleanPartyId),
      ]);

      if (seqSnap?.exists) {
        const lastNum = Number((seqSnap.data() as PartyInvoiceSequenceDoc)?.lastNumber) || 0;
        return String(Math.max(lastNum, existingMax) + 1);
      }

      const startingNo = Number(partySnap?.data()?.['startingInvoiceNumber']) || 0;
      if (existingMax > 0) {
        return String(Math.max(existingMax + 1, startingNo || 1));
      }
      return String(startingNo > 0 ? startingNo : 1);
    } catch (err) {
      console.warn('Could not preview next party invoice number:', err);
      return '--';
    }
  }

  /**
   * Atomically reserves the next Party-wise Invoice Number and saves the Invoice
   * inside a single Firestore transaction so simultaneous creations never collide
   * and failed saves never consume a sequence number.
   */
  async createInvoiceWithPartySequence(
    partyId: string,
    buildPayload: (invoiceNo: string) => any
  ): Promise<{ invoiceId: string; invoiceNo: string; payload: any }> {
    const companyId = this.getCompanyId();
    if (!companyId) {
      throw new Error('Company session not found. Please log in again.');
    }

    const cleanPartyId = (partyId || '').trim();
    if (!cleanPartyId) {
      throw new Error('Party is required to generate an Invoice Number.');
    }

    const existingMax = await this.getMaxExistingInvoiceNumberForParty(
      companyId,
      cleanPartyId
    );

    const db = this.firestore.firestore;
    const companyRef = db.collection('CompanyList').doc(companyId);
    const seqRef = companyRef.collection('PartyInvoiceSequences').doc(cleanPartyId);
    const partyRef = companyRef.collection('PartyList').doc(cleanPartyId);
    const newInvoiceRef = companyRef.collection('InvoiceList').doc();

    const result = await db.runTransaction(async (transaction) => {
      const [seqSnap, partySnap] = await Promise.all([
        transaction.get(seqRef),
        transaction.get(partyRef),
      ]);

      let nextNumber: number;
      if (seqSnap.exists) {
        const lastNum =
          Number((seqSnap.data() as PartyInvoiceSequenceDoc)?.lastNumber) || 0;
        nextNumber = Math.max(lastNum, existingMax) + 1;
      } else {
        const startingNo =
          Number((partySnap.data() as any)?.startingInvoiceNumber) || 0;
        if (existingMax > 0) {
          nextNumber = Math.max(existingMax + 1, startingNo || 1);
        } else {
          nextNumber = startingNo > 0 ? startingNo : 1;
        }
      }

      const invoiceNo = String(nextNumber);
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
          partyId: cleanPartyId,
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

    return this.ngZone.run(() => result);
  }
}
