import { Component, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatTableDataSource } from '@angular/material/table';
import { MatPaginator } from '@angular/material/paginator';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';

@Component({
  selector: 'app-payment-list',
  templateUrl: './payment-list.component.html',
  styleUrls: ['./payment-list.component.scss'],
})
export class PaymentListComponent implements OnInit {
  displayedColumns: string[] = ['srNo', 'productPrice', 'totalAmount', 'action'];
  paymentReceiveList: FormGroup;
  action: string;
  local_data: any;
  invoiceList: any = [];
  paymentReciveList: any = [];
  paymentReceiveData: any = [];
  editIndex: number | null = null;
  isSubmitting: boolean = false;

  paymentListDataSource = new MatTableDataSource(this.paymentReciveList);
  @ViewChild(MatPaginator, { static: true }) paginator: MatPaginator = Object.create(null);

  constructor(
    private fb: FormBuilder,
    private firebaseCollectionService: FirebaseCollectionService,
    public dialogRef: MatDialogRef<PaymentListComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any
  ) {
    this.getPaymentReceiveList()    
    this.local_data = { ...data };
    this.action = this.local_data.action;
  }

  ngOnInit(): void {
    this.buildForm();
    this.paymentListDataSource.paginator = this.paginator;
  }

  getPaymentReceiveList() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'PaymentReceiveList').then((payment) => {
      this.paymentReceiveData = payment
      const datafind = this.paymentReceiveData?.find((id: any) => id.invoiceId === this.local_data.id)?.payments
      if (datafind) {
        datafind.forEach((element:any) => {
          const parsed = new Date(element.paymentDate);
          const payload = {
            paymentReceive: Number(element.paymentReceive) || 0,
            paymentDate: !isNaN(parsed.getTime()) ? parsed.toISOString() : element.paymentDate,
          };
          this.paymentReciveList.push(payload)
        });
        this.paymentListDataSource.data = [...this.paymentReciveList];
      }
    })
  }

  buildForm() {
    this.paymentReceiveList = this.fb.group({
      paymentReceive: ['', [Validators.required, Validators.min(0.01)]],
      paymentDate: [new Date(), Validators.required]
    });
  }

  addPaymentData() {
    if (this.paymentReceiveList.invalid) {
      this.paymentReceiveList.markAllAsTouched();
      return;
    }
    const paymentDateValue = this.paymentReceiveList.value.paymentDate;
    const parsedDate = new Date(paymentDateValue);
    const payload = {
      paymentReceive: Number(this.paymentReceiveList.value.paymentReceive) || 0,
      paymentDate: !isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : new Date().toISOString(),
    };

    if (this.editIndex !== null) {
      this.paymentReciveList[this.editIndex] = payload;
      this.editIndex = null;
    } else {
      this.paymentReciveList.push(payload);
    }

    this.paymentListDataSource.data = [...this.paymentReciveList];
    this.paymentReceiveList.patchValue({ paymentDate: paymentDateValue });
    this.paymentReceiveList.controls['paymentReceive'].reset();
  }

  editData(index: number) {
    const selectedData = this.paymentReciveList[index];
    this.paymentReceiveList.patchValue({
      paymentReceive: selectedData.paymentReceive,
      paymentDate: new Date(selectedData.paymentDate),
    });
    this.editIndex = index;
  }

  async submitPayment() {
    if (this.isSubmitting) return;
    this.isSubmitting = true;
    try {
      const payload = {
        invoiceId: this.local_data.id,
        finalAmount: this.data?.netAmount,
        payments: this.paymentListDataSource.data,
      };
      const existingRecord = this.paymentReceiveData?.find((id: any) => id.invoiceId === this.local_data.id);
      if (existingRecord?.id) {
        await this.firebaseCollectionService.updateDocument('CompanyList', existingRecord.id, payload, 'PaymentReceiveList');
      } else {
        await this.firebaseCollectionService.addDocument('CompanyList', payload, 'PaymentReceiveList');
      }
      this.dialogRef.close(true);
    } catch (err) {
      console.error('Error submitting payment:', err);
    } finally {
      this.isSubmitting = false;
    }
  }

  deleteData(index: number) {
    this.paymentReciveList.splice(index, 1);
    this.paymentListDataSource.data = [...this.paymentReciveList];
  }

  closeDialog(): void {
    this.dialogRef.close({ event: 'Cancel' });
  }

  pendingAmount(): string {
    const priorPaid = Number(this.data?.priorPaidAmount) || 0;
    const totalReceived = this.paymentReciveList.reduce((total: number, item: any) => total + (Number(item.paymentReceive) || 0), 0);
    const pendingAmount = Math.max(0, Number(this.data?.netAmount || 0) - priorPaid - totalReceived);
    return pendingAmount.toFixed(2);
  }

  formatPaymentDate(value: any): string {
    if (!value) return '-';
    const d = new Date(value);
    if (!isNaN(d.getTime())) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return `${dd}/${mm}/${yyyy}`;
    }
    return String(value);
  }

}
