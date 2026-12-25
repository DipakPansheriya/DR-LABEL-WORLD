import { Component, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableDataSource } from '@angular/material/table';
import { Timestamp } from 'firebase/firestore';
import { sortFirms } from 'src/app/constants/pdf.constants';
import { BankMaster, PartyPayment } from 'src/app/models/ledger.model';
import { roundAmount } from 'src/app/pipe/amount.pipe';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { LedgerService } from 'src/app/services/ledger.service';

@Component({
  selector: 'app-party-payment',
  templateUrl: './party-payment.component.html',
})
export class PartyPaymentComponent implements OnInit {
  displayedColumns: string[] = [
    'srNo',
    'paymentDate',
    'partyName',
    'chequeNumber',
    'bankName',
    'amount',
    'action',
  ];
  dataSource = new MatTableDataSource<PartyPayment>([]);
  paymentList: PartyPayment[] = [];
  partyList: any[] = [];
  firmList: any[] = [];
  bankList: BankMaster[] = [];

  selectedPartyFilter = '';
  searchText = '';

  @ViewChild(MatPaginator, { static: true }) paginator!: MatPaginator;

  constructor(
    private dialog: MatDialog,
    private firebaseCollectionService: FirebaseCollectionService,
    private ledgerService: LedgerService,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    this.loadReferenceData();
    this.loadPayments();
  }

  loadReferenceData(): void {
    this.firebaseCollectionService
      .getDocuments('CompanyList', 'FirmList')
      .then((firms) => {
        this.firmList = sortFirms(firms || []);
      });
    this.firebaseCollectionService
      .getDocuments('CompanyList', 'PartyList')
      .then((parties) => {
        this.partyList = parties || [];
      });
    this.firebaseCollectionService
      .getDocuments('CompanyList', 'BankList')
      .then((banks) => {
        this.bankList = (banks || []) as BankMaster[];
      });
  }

  loadPayments(): void {
    this.firebaseCollectionService
      .getDocuments('CompanyList', 'PartyPaymentList')
      .then((payments) => {
        this.paymentList = ((payments || []) as PartyPayment[]).sort((a, b) => {
          const tA = this.ledgerService.toJsDate(a.paymentDate)?.getTime() || 0;
          const tB = this.ledgerService.toJsDate(b.paymentDate)?.getTime() || 0;
          return tB - tA;
        });
        this.applyFilters();
      })
      .catch((err) => console.error('Error loading payments:', err));
  }

  applyFilters(): void {
    let list = [...this.paymentList];
    if (this.selectedPartyFilter) {
      list = list.filter((p) => p.partyId === this.selectedPartyFilter);
    }
    this.dataSource = new MatTableDataSource<PartyPayment>(list);
    this.dataSource.paginator = this.paginator;
    if (this.searchText) {
      this.dataSource.filter = this.searchText;
    }
  }

  applySearch(val: string): void {
    this.searchText = val.trim().toLowerCase();
    this.dataSource.filter = this.searchText;
    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  formatDate(val: any): Date | null {
    return this.ledgerService.toJsDate(val);
  }

  openPaymentDialog(action: 'Add' | 'Edit', payment?: PartyPayment): void {
    const dialogRef = this.dialog.open(PartyPaymentDialogComponent, {
      data: {
        action,
        payment: payment || null,
        firmList: this.firmList,
        partyList: this.partyList,
        bankList: this.bankList,
      },
      width: '560px',
      maxWidth: '95vw',
      disableClose: true,
    });

    dialogRef.afterClosed().subscribe(async (res) => {
      if (!res) return;
      const now = new Date();
      try {
        if (res.event === 'Add') {
          const payload: PartyPayment = {
            ...res.data,
            createdAt: now,
            updatedAt: now,
          };
          const paymentId = await this.firebaseCollectionService.addDocument(
            'CompanyList',
            payload,
            'PartyPaymentList'
          );
          await this.ledgerService.syncPaymentCreditEntry(paymentId, payload);
          this.snackBar.open('Party payment saved & credited to ledger!', 'Close', {
            duration: 3500,
          });
          this.loadPayments();
        } else if (res.event === 'Edit' && payment?.id) {
          const payload = {
            ...res.data,
            updatedAt: now,
          };
          await this.firebaseCollectionService.updateDocument(
            'CompanyList',
            payment.id,
            payload,
            'PartyPaymentList'
          );
          await this.ledgerService.syncPaymentCreditEntry(payment.id, payload);
          this.snackBar.open('Party payment & ledger updated!', 'Close', {
            duration: 3500,
          });
          this.loadPayments();
        }
      } catch (err: any) {
        this.snackBar.open(
          err?.message || 'Failed to save payment.',
          'Close',
          { duration: 4000 }
        );
      }
    });
  }

  async deletePayment(payment: PartyPayment): Promise<void> {
    if (!payment.id) return;
    if (
      !confirm(
        `Are you sure you want to delete this payment of ₹${payment.amount} from ${payment.partyName}?`
      )
    ) {
      return;
    }
    try {
      await this.firebaseCollectionService.deleteDocument(
        'CompanyList',
        payment.id,
        'PartyPaymentList'
      );
      await this.ledgerService.softDeletePaymentLedgerEntry(payment.id);
      this.loadPayments();
    } catch (err) {
      console.error('Error deleting payment:', err);
    }
  }
}

@Component({
  selector: 'app-party-payment-dialog',
  template: `
    <h2 mat-dialog-title class="p-b-12 b-b-1">
      <strong>{{ action === 'Add' ? 'Add Party Payment' : 'Edit Party Payment' }}</strong>
    </h2>
    <mat-dialog-content class="p-t-16">
      <form [formGroup]="paymentForm">
        <div class="row">
          <div class="col-12" *ngIf="firmList.length > 1">
            <mat-form-field appearance="outline" class="w-100 m-b-10">
              <mat-label>Select Firm</mat-label>
              <mat-select formControlName="firmId">
                <mat-option [value]="f.id" *ngFor="let f of firmList">
                  {{ f.header }}
                </mat-option>
              </mat-select>
            </mat-form-field>
          </div>

          <div class="col-12">
            <mat-form-field appearance="outline" class="w-100 m-b-10">
              <mat-label>Party *</mat-label>
              <mat-select formControlName="partyId" [disableOptionCentering]="true" placeholder="Select Party">
                <div class="p-x-12 p-y-8">
                  <mat-form-field appearance="outline" class="w-100 hide-hint">
                    <input
                      matInput
                      placeholder="Search Party..."
                      [(ngModel)]="partySearch"
                      (ngModelChange)="filterParties()"
                      (click)="$event.stopPropagation()"
                      [ngModelOptions]="{ standalone: true }"
                    />
                  </mat-form-field>
                </div>
                <mat-option [value]="p.id" *ngFor="let p of filteredParties">
                  {{ p.firstName }} {{ p.lastName || '' }}
                </mat-option>
              </mat-select>
              <mat-error *ngIf="paymentForm.get('partyId')?.hasError('required')">
                Party is required
              </mat-error>
            </mat-form-field>
          </div>

          <div class="col-md-6 col-sm-12">
            <mat-form-field appearance="outline" class="w-100 m-b-10">
              <mat-label>Payment Date *</mat-label>
              <input matInput [matDatepicker]="payPicker" formControlName="paymentDate" />
              <mat-datepicker-toggle matIconSuffix [for]="payPicker"></mat-datepicker-toggle>
              <mat-datepicker #payPicker></mat-datepicker>
              <mat-error *ngIf="paymentForm.get('paymentDate')?.hasError('required')">
                Date is required
              </mat-error>
            </mat-form-field>
          </div>

          <div class="col-md-6 col-sm-12">
            <mat-form-field appearance="outline" class="w-100 m-b-10">
              <mat-label>Chq. No. (Optional)</mat-label>
              <input matInput formControlName="chequeNumber" placeholder="Enter Cheque / Ref No." />
            </mat-form-field>
          </div>

          <div class="col-md-6 col-sm-12">
            <mat-form-field appearance="outline" class="w-100 m-b-10">
              <mat-label>Select Bank *</mat-label>
              <mat-select formControlName="bankId" placeholder="Select Active Bank">
                <mat-option *ngIf="availableBanks.length === 0" disabled>
                  No active banks found (Add in Bank Master)
                </mat-option>
                <mat-option [value]="b.id" *ngFor="let b of availableBanks">
                  {{ b.bankName }}
                </mat-option>
              </mat-select>
              <mat-error *ngIf="paymentForm.get('bankId')?.hasError('required')">
                Bank is required
              </mat-error>
            </mat-form-field>
          </div>

          <div class="col-md-6 col-sm-12">
            <mat-form-field appearance="outline" class="w-100 m-b-10">
              <mat-label>Amount (₹) *</mat-label>
              <input type="number" matInput formControlName="amount" placeholder="Enter amount" min="0.01" step="0.01" />
              <mat-error *ngIf="paymentForm.get('amount')?.hasError('required') || paymentForm.get('amount')?.hasError('min')">
                Amount must be greater than 0
              </mat-error>
            </mat-form-field>
          </div>
        </div>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end" class="p-16">
      <button mat-stroked-button type="button" [disabled]="isSaving" (click)="dialogRef.close()">
        Cancel
      </button>
      <button
        mat-flat-button
        color="primary"
        type="button"
        [disabled]="paymentForm.invalid || isSaving"
        (click)="save()"
      >
        {{ action === 'Add' ? 'Save Payment' : 'Update Payment' }}
      </button>
    </mat-dialog-actions>
  `,
})
export class PartyPaymentDialogComponent implements OnInit {
  paymentForm!: FormGroup;
  action: 'Add' | 'Edit';
  firmList: any[] = [];
  partyList: any[] = [];
  filteredParties: any[] = [];
  availableBanks: BankMaster[] = [];
  partySearch = '';
  isSaving = false;

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<PartyPaymentDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any,
    private ledgerService: LedgerService
  ) {
    this.action = data?.action || 'Add';
    this.firmList = data?.firmList || [];
    this.partyList = data?.partyList || [];
    this.filteredParties = [...this.partyList];

    const allBanks: BankMaster[] = data?.bankList || [];
    const activeBanks = allBanks.filter((b) => b.isActive === true);
    const editPayment: PartyPayment | null = data?.payment || null;
    if (
      this.action === 'Edit' &&
      editPayment?.bankId &&
      !activeBanks.some((b) => b.id === editPayment.bankId)
    ) {
      this.availableBanks = [
        ...activeBanks,
        { id: editPayment.bankId, bankName: editPayment.bankName, isActive: false },
      ];
    } else {
      this.availableBanks = activeBanks;
    }
  }

  ngOnInit(): void {
    const p: PartyPayment | null = this.data?.payment || null;
    const defaultDate = p?.paymentDate
      ? this.ledgerService.toJsDate(p.paymentDate) || new Date()
      : new Date();

    this.paymentForm = this.fb.group({
      firmId: [p?.firmId || this.firmList[0]?.id || ''],
      partyId: [p?.partyId || '', Validators.required],
      paymentDate: [defaultDate, Validators.required],
      chequeNumber: [p?.chequeNumber || ''],
      bankId: [p?.bankId || '', Validators.required],
      amount: [p?.amount || null, [Validators.required, Validators.min(0.01)]],
    });
  }

  filterParties(): void {
    const term = this.partySearch.toLowerCase();
    this.filteredParties = this.partyList.filter((p) =>
      `${p.firstName || ''} ${p.lastName || ''}`.toLowerCase().includes(term)
    );
  }

  save(): void {
    if (this.paymentForm.invalid || this.isSaving) {
      this.paymentForm.markAllAsTouched();
      return;
    }
    this.isSaving = true;
    const v = this.paymentForm.value;
    const party = this.partyList.find((p) => p.id === v.partyId);
    const partyName = party
      ? `${party.firstName || ''} ${party.lastName || ''}`.trim()
      : '';
    const bank = this.availableBanks.find((b) => b.id === v.bankId);

    this.dialogRef.close({
      event: this.action,
      data: {
        firmId: v.firmId || this.firmList[0]?.id || '',
        partyId: v.partyId,
        partyName,
        paymentDate: v.paymentDate,
        chequeNumber: (v.chequeNumber || '').trim(),
        bankId: v.bankId,
        bankName: bank?.bankName || this.data?.payment?.bankName || '',
        amount: roundAmount(Number(v.amount) || 0),
      },
    });
  }
}
