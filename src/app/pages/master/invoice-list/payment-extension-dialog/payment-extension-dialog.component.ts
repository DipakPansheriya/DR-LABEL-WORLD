import { Component, Inject, OnInit, Optional } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import {
  PaymentExtensionRecord,
  addDaysToDate,
  toJsDate,
} from 'src/app/models/payment-extension.model';

@Component({
  selector: 'app-payment-extension-dialog',
  templateUrl: './payment-extension-dialog.component.html',
  styleUrls: ['./payment-extension-dialog.component.scss'],
})
export class PaymentExtensionDialogComponent implements OnInit {
  extensionForm!: FormGroup;
  invoice: any;
  party: any;

  docNo: string = '';
  partyName: string = '';
  paymentConditionDays: number = 0;
  originalDueDate!: Date;
  currentDueDate!: Date;
  extensionHistory: PaymentExtensionRecord[] = [];

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<PaymentExtensionDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any
  ) {
    this.invoice = data?.invoice || {};
    this.party = data?.party || null;
  }

  ngOnInit(): void {
    this.docNo = this.invoice?.invoiceNo || this.invoice?.billNo || '';
    this.partyName =
      this.invoice?.partyName ||
      this.invoice?.purchasePartyName ||
      this.party?.partyName ||
      this.party?.firstName ||
      'N/A';

    this.paymentConditionDays =
      Number(
        this.invoice?.paymentConditionDays ??
          this.party?.paymentConditionDays ??
          0
      ) || 0;

    const baseDate =
      toJsDate(this.invoice?.invoiceDate || this.invoice?.billDate) ||
      new Date();
    this.originalDueDate =
      toJsDate(this.invoice?.originalDueDate) ||
      addDaysToDate(baseDate, this.paymentConditionDays);
    this.currentDueDate =
      toJsDate(this.invoice?.currentDueDate) || this.originalDueDate;

    this.extensionHistory = Array.isArray(this.invoice?.paymentExtensions)
      ? [...this.invoice.paymentExtensions]
      : [];

    this.extensionForm = this.fb.group({
      additionalDays: [
        null,
        [Validators.required, Validators.min(1), Validators.pattern('^[0-9]+$')],
      ],
      note: [''],
    });
  }

  get additionalDaysValue(): number {
    const val = parseInt(this.extensionForm?.get('additionalDays')?.value, 10);
    return isNaN(val) || val < 1 ? 0 : val;
  }

  get previewRevisedDueDate(): Date | null {
    if (this.additionalDaysValue < 1) return null;
    return addDaysToDate(this.currentDueDate, this.additionalDaysValue);
  }

  toDate(val: any): Date | null {
    return toJsDate(val);
  }

  submitExtension(): void {
    if (this.extensionForm.invalid || this.additionalDaysValue < 1) {
      this.extensionForm.markAllAsTouched();
      return;
    }

    const additionalDays = this.additionalDaysValue;
    const revisedDueDate = addDaysToDate(this.currentDueDate, additionalDays);
    const totalAdditionalDays =
      (Number(this.invoice?.totalAdditionalDays) || 0) + additionalDays;

    const newExtension: PaymentExtensionRecord = {
      invoiceId: this.invoice?.id || '',
      originalDueDate: this.originalDueDate,
      previousDueDate: this.currentDueDate,
      revisedDueDate,
      additionalDays,
      extensionDate: new Date(),
      createdBy:
        localStorage.getItem('userEmail') ||
        localStorage.getItem('uid') ||
        'User',
      note: (this.extensionForm.get('note')?.value || '').trim(),
    };

    this.dialogRef.close({
      paymentConditionDays: this.paymentConditionDays,
      originalDueDate: this.originalDueDate,
      currentDueDate: revisedDueDate,
      totalAdditionalDays,
      paymentExtensions: [...this.extensionHistory, newExtension],
    });
  }

  closeDialog(): void {
    this.dialogRef.close(null);
  }
}
