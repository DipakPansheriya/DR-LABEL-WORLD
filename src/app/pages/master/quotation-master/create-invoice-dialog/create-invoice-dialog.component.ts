import { Component, Inject, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Timestamp } from 'firebase/firestore';
import { addDaysToDate } from 'src/app/models/payment-extension.model';
import { Quotation } from 'src/app/models/quotation.model';
import { roundAmount } from 'src/app/pipe/amount.pipe';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { isPrimaryFirm } from 'src/app/constants/pdf.constants';
import { InvoiceNumberService } from 'src/app/services/invoice-number.service';
import { LedgerService } from 'src/app/services/ledger.service';

export interface CreateInvoiceDialogData {
  quotation: Quotation;
  firmDetails: any;
  partyDetails: any;
  existingInvoice: any | null;
}

@Component({
  selector: 'app-create-invoice-dialog',
  templateUrl: './create-invoice-dialog.component.html',
  styleUrls: ['./create-invoice-dialog.component.scss'],
})
export class CreateInvoiceDialogComponent implements OnInit {
  form!: FormGroup;
  isSubmitting = false;
  errorMessage = '';
  existingInvoice: any | null = null;
  nextInvoiceNoPreview = '--';

  constructor(
    private fb: FormBuilder,
    private firebaseCollectionService: FirebaseCollectionService,
    private invoiceNumberService: InvoiceNumberService,
    private ledgerService: LedgerService,
    private snackBar: MatSnackBar,
    public dialogRef: MatDialogRef<CreateInvoiceDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: CreateInvoiceDialogData
  ) {
    this.existingInvoice = data?.existingInvoice || null;
  }

  ngOnInit(): void {
    this.form = this.fb.group({
      poNumber: [''],
      poDate: [null],
      importantNote: [this.data?.quotation?.importantNote || ''],
    });

    if (!this.existingInvoice && this.quotation?.partyId) {
      this.invoiceNumberService
        .previewNextInvoiceNoForParty(this.quotation.partyId)
        .then((num) => {
          this.nextInvoiceNoPreview = num;
        });
    }
  }

  get quotation(): Quotation {
    return this.data.quotation;
  }

  get quotationDate(): Date | null {
    const val = this.quotation?.quotationDate;
    if (!val) return null;
    if (val instanceof Timestamp) return val.toDate();
    if (typeof val.toDate === 'function') return val.toDate();
    if (val.seconds) return new Date(val.seconds * 1000);
    const parsed = new Date(val);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  openExistingInvoice(): void {
    this.dialogRef.close({
      action: 'openExisting',
      invoice: this.existingInvoice,
    });
  }

  async createInvoice(): Promise<void> {
    if (this.isSubmitting || this.existingInvoice) {
      return;
    }

    const q = this.quotation;
    if (!q || !Array.isArray(q.products) || q.products.length === 0) {
      this.errorMessage = 'Cannot create invoice: Quotation has no products.';
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    try {
      const invoices =
        (await this.firebaseCollectionService.getDocuments(
          'CompanyList',
          'InvoiceList'
        )) || [];

      const duplicate = invoices.find(
        (inv: any) =>
          inv?.isDeleted !== true &&
          ((q.id && inv?.quotationId === q.id) ||
            (q.quotationNo && inv?.quotationNo === q.quotationNo))
      );

      if (duplicate) {
        this.existingInvoice = duplicate;
        this.isSubmitting = false;
        this.errorMessage = `Invoice ${duplicate.invoiceNo} has already been created from this quotation.`;
        return;
      }

      const selectedFirmId = q.firmId || this.data?.firmDetails?.id || '';
      const isPrimary = Boolean(this.data?.firmDetails?.isPrimary) || !q.firmId;
      const invoiceDate = new Date();
      const paymentConditionDays = Math.max(
        0,
        Number(this.data?.partyDetails?.paymentConditionDays) || 0
      );
      const originalDueDate = addDaysToDate(invoiceDate, paymentConditionDays);

      const mappedProducts = q.products.map((p) => ({
        productId: p.productId || '',
        productShockId: p.productId || '',
        productName: p.productName || '',
        hsnSac: p.hsnSac || '',
        productQuantity: Number(p.quantity) || 0,
        productPrice: Number(p.sellingRate) || 0,
      }));

      const subTotal = roundAmount(
        mappedProducts.reduce(
          (sum, p) => sum + p.productQuantity * p.productPrice,
          0
        )
      );

      const isGst = Boolean(q.isGst);
      const invoiceType = isGst ? 'GST' : 'Without GST';
      const firm = this.data?.firmDetails;
      const gstTaxType: 'CGST_SGST' | 'IGST' =
        q.gstTaxType === 'IGST' || (q.igstPercentage || 0) > 0
          ? 'IGST'
          : 'CGST_SGST';
      const cgstPercentage =
        isGst && gstTaxType === 'CGST_SGST'
          ? Number(q.cgstPercentage ?? this.data?.partyDetails?.cgstPercentage) || 0
          : 0;
      const sgstPercentage =
        isGst && gstTaxType === 'CGST_SGST'
          ? Number(q.sgstPercentage ?? this.data?.partyDetails?.sgstPercentage) || 0
          : 0;
      const igstPercentage =
        isGst && gstTaxType === 'IGST'
          ? Number(q.igstPercentage ?? this.data?.partyDetails?.igstPercentage) || 0
          : 0;

      const gstProductTotal = isGst ? subTotal : 0;
      const cgstAmount =
        isGst && gstTaxType === 'CGST_SGST'
          ? roundAmount(gstProductTotal * (cgstPercentage / 100))
          : 0;
      const sgstAmount =
        isGst && gstTaxType === 'CGST_SGST'
          ? roundAmount(gstProductTotal * (sgstPercentage / 100))
          : 0;
      const igstAmount =
        isGst && gstTaxType === 'IGST'
          ? roundAmount(gstProductTotal * (igstPercentage / 100))
          : 0;
      const gstGrandTotal = isGst
        ? roundAmount(gstProductTotal + cgstAmount + sgstAmount + igstAmount)
        : 0;

      const nonGstProductTotal = isGst ? 0 : subTotal;
      const grandTotal = isGst ? gstGrandTotal : nonGstProductTotal;

      const party = this.data?.partyDetails;
      const partyName = party
        ? `${party.firstName || ''} ${party.lastName || ''}`.trim()
        : q.partyName || 'N/A';

      const formVal = this.form.value;

      const payload: any = {
        invoiceNo: '',
        invoiceDate,
        paymentConditionDays,
        originalDueDate,
        currentDueDate: originalDueDate,
        totalAdditionalDays: 0,
        paymentExtensions: [],
        paymentStatus: 'Pending',
        startDate: invoiceDate,
        endDate: invoiceDate,
        partyId: q.partyId || '',
        partyName,
        invoiceType,

        quotationId: q.id || '',
        quotationNo: q.quotationNo || '',

        gstChalanIds: [],
        gstChalanNos: [],
        gstProducts: isGst ? mappedProducts : [],
        gstProductTotal,
        gstTaxType,
        cgstPercentage,
        sgstPercentage,
        igstPercentage,
        cgstAmount,
        sgstAmount,
        igstAmount,
        gstGrandTotal,

        nonGstChalanIds: [],
        nonGstChalanNos: [],
        nonGstProducts: isGst ? [] : mappedProducts,
        nonGstProductTotal,

        grandTotal,
        firmId: q.firmId || firm?.id || '',

        isGst,
        chalanIds: [],
        chalanNos: [],
        products: mappedProducts,
        productTotal: subTotal,
        importantNote: (formVal.importantNote || '').trim(),
        poNumber: (formVal.poNumber || '').trim(),
        poDate: formVal.poDate || null,
      };

      const { invoiceId, invoiceNo, payload: savedPayload } =
        await this.invoiceNumberService.createInvoiceWithPartySequence(
          q.partyId || '',
          (generatedNo: string) => ({
            ...payload,
            invoiceNo: generatedNo,
          })
        );
      await this.ledgerService.syncInvoiceDebitEntry(invoiceId, savedPayload);

      this.snackBar.open(
        `Invoice ${invoiceNo} created successfully from ${q.quotationNo}!`,
        'Close',
        { duration: 4000 }
      );

      this.dialogRef.close({
        action: 'created',
        invoiceNo,
        invoice: savedPayload,
      });
    } catch (err: any) {
      console.error('Error creating invoice from quotation:', err);
      this.errorMessage =
        err?.message || 'Failed to create invoice. Please try again.';
    } finally {
      this.isSubmitting = false;
    }
  }

  cancel(): void {
    this.dialogRef.close({ action: 'cancel' });
  }
}
